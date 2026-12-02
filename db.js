const { Pool } = require('pg');
const crypto = require('node:crypto');

const DATABASE_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;

if (!DATABASE_URL) {
  throw new Error(
    '[DB] DATABASE_URL is missing. Add it in Vercel → Project → Settings → Environment Variables.\n' +
    'Example (Neon): postgresql://user:pass@ep-xxx.neon.tech/neondb?sslmode=require'
  );
}

// JWT secret MUST be stable across serverless instances.
// If JWT_SECRET env var isn't explicitly set, derive a deterministic 256-bit HMAC secret
// from DATABASE_URL so all Vercel serverless containers share the exact same signing key.
const JWT_SECRET = process.env.JWT_SECRET ||
  crypto.createHmac('sha256', 'SICHN-PGME-PORTAL-SESSION-V1').update(DATABASE_URL).digest('hex');

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1')
    ? false
    : { rejectUnauthorized: false },
  max: 3,                       // keep small: serverless instances
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

pool.on('error', (err) => {
  console.error('[PG Pool Error]', err.message);
});

// ---------------------------------------------------------------------------
// Lazy schema + seed initialization
// ---------------------------------------------------------------------------
let initPromise = null;

async function runInit() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admins (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      department TEXT NOT NULL DEFAULT 'PGME',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id SERIAL PRIMARY KEY,
      tracking_id TEXT UNIQUE NOT NULL,
      access_token TEXT NOT NULL,

      full_name TEXT NOT NULL,
      father_name TEXT NOT NULL,
      cnic TEXT NOT NULL,
      dob TEXT NOT NULL,
      gender TEXT NOT NULL,
      mobile TEXT NOT NULL,
      email TEXT NOT NULL,
      permanent_address TEXT NOT NULL,
      current_address TEXT NOT NULL,
      emergency_contact TEXT NOT NULL,
      emergency_relation TEXT NOT NULL DEFAULT 'Parent/Guardian',

      qualification TEXT NOT NULL,
      degree_name TEXT NOT NULL,
      institute_name TEXT NOT NULL,
      institute_city TEXT NOT NULL,
      year_admission INTEGER NOT NULL,
      year_completion INTEGER NOT NULL,
      marks_cgpa TEXT NOT NULL,
      is_enrolled TEXT NOT NULL,
      current_year TEXT,

      category TEXT NOT NULL,
      preferred_department TEXT NOT NULL,
      preferred_location TEXT NOT NULL,
      preferred_duration TEXT NOT NULL,
      preferred_start_date TEXT NOT NULL,
      has_previous_internship TEXT NOT NULL,
      previous_internship_details TEXT,
      why_join TEXT NOT NULL,

      doc_cnic TEXT,
      doc_resume TEXT,
      doc_photo TEXT,
      doc_enrollment TEXT,
      doc_transcript TEXT,
      doc_experience TEXT,

      declaration_agreed INTEGER NOT NULL DEFAULT 1,
      digital_signature TEXT NOT NULL,
      submitted_at TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,

      status TEXT NOT NULL DEFAULT 'Pending Review',
      score_academic INTEGER DEFAULT 0,
      score_experience INTEGER DEFAULT 0,
      score_sop INTEGER DEFAULT 0,
      score_total INTEGER DEFAULT 0,
      assigned_department TEXT,
      assigned_supervisor TEXT,
      interview_date TEXT,
      interview_venue TEXT,
      reviewer_remarks TEXT,
      decision_date TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_apps_tracking ON applications(tracking_id);
    CREATE INDEX IF NOT EXISTS idx_apps_cnic ON applications(cnic);
    CREATE INDEX IF NOT EXISTS idx_apps_status ON applications(status);
    CREATE INDEX IF NOT EXISTS idx_apps_category ON applications(category);
    CREATE INDEX IF NOT EXISTS idx_apps_dept ON applications(preferred_department);
    CREATE INDEX IF NOT EXISTS idx_apps_created ON applications(submitted_at);

    CREATE TABLE IF NOT EXISTS application_notes (
      id SERIAL PRIMARY KEY,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      admin_name TEXT NOT NULL,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS application_timeline (
      id SERIAL PRIMARY KEY,
      application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id SERIAL PRIMARY KEY,
      action TEXT NOT NULL,
      details TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tracking_sequences (
      year INTEGER PRIMARY KEY,
      last_seq INTEGER NOT NULL DEFAULT 0
    );
  `);

  await seedDefaultAdmin();
  await seedDemoApplications();
  console.log('[DB] PostgreSQL schema ready.');
}

function ensureInitialized() {
  if (!initPromise) {
    initPromise = runInit().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

// ---------------------------------------------------------------------------
// Password helpers
// ---------------------------------------------------------------------------
function hashPassword(password, salt = null) {
  if (!salt) salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return { hash, salt };
}

function verifyPassword(password, storedHash, salt) {
  if (!password || !storedHash || !salt) return false;
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(storedHash, 'hex'));
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Token helpers
// ---------------------------------------------------------------------------
function generateToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 24 * 60 * 60 * 1000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${data}`).digest('base64url');
  return `${header}.${data}.${signature}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, data, signature] = parts;
  const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${data}`).digest('base64url');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Seeding
// ---------------------------------------------------------------------------
async function seedDefaultAdmin() {
  const res = await pool.query('SELECT COUNT(*)::int AS cnt FROM admins');
  if (res.rows[0].cnt > 0) return;

  const { hash, salt } = hashPassword('SichnAdmin2026!');
  await pool.query(
    `INSERT INTO admins (username, email, password_hash, salt, full_name, role, department, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT DO NOTHING`,
    [
      'pgme.admin',
      'pgme.admin@sichn.gov.pk',
      hash,
      salt,
      'Director PGME - SICHN',
      'super_admin',
      'Postgraduate Medical Education',
      new Date().toISOString()
    ]
  );
  console.log('[DB] Default PGME Administrator created: pgme.admin@sichn.gov.pk / SichnAdmin2026!');
}

async function seedDemoApplications() {
  if (process.env.SEED_DEMO_DATA === 'false') return;
  const res = await pool.query('SELECT COUNT(*)::int AS cnt FROM applications');
  if (res.rows[0].cnt > 0) return;

  const demoCandidates = [
    {
      tracking_id: 'SICHN-2026-000001',
      full_name: 'Dr. Ayesha Fatima Siddiqui',
      father_name: 'Muhammad Tariq Siddiqui',
      cnic: '42101-5829143-2', dob: '2000-04-12', gender: 'Female',
      mobile: '0300-2489102', email: 'ayesha.f.siddiqui@gmail.com',
      permanent_address: 'House B-44, Block 7, Gulshan-e-Iqbal, Karachi',
      current_address: 'House B-44, Block 7, Gulshan-e-Iqbal, Karachi',
      emergency_contact: '0333-2194812', emergency_relation: 'Father',
      qualification: "Bachelor's Degree", degree_name: 'MBBS',
      institute_name: 'Dow Medical College (DUHS)', institute_city: 'Karachi',
      year_admission: 2019, year_completion: 2024,
      marks_cgpa: '3.82 CGPA / 81%', is_enrolled: 'No', current_year: 'Graduate / House Officer',
      category: 'Medical Students',
      preferred_department: 'Neonatal Intensive Care Unit (NICU)',
      preferred_location: 'SICHN Karachi (Main Campus - Korangi)',
      preferred_duration: '3 Months', preferred_start_date: '2026-03-01',
      has_previous_internship: 'Yes',
      previous_internship_details: 'Civil Hospital Karachi - 1 Month Pediatric Emergency Ward observership.',
      why_join: 'I aspire to specialize in Pediatric Neonatology. SICHN is Pakistan leading institute in newborn care and cutting-edge neonatal intensive therapy.',
      status: 'Shortlisted', score_academic: 28, score_experience: 18, score_sop: 20, score_total: 66,
      reviewer_remarks: 'Excellent academic standing at DUHS with high marks.',
      interview_date: '2026-03-05 10:30 AM',
      interview_venue: 'PGME Committee Room, 2nd Floor, SICHN Karachi'
    },
    {
      tracking_id: 'SICHN-2026-000002',
      full_name: 'Bilal Ahmed Qureshi',
      father_name: 'Rasheed Ahmed Qureshi',
      cnic: '41303-9182734-1', dob: '2001-08-22', gender: 'Male',
      mobile: '0312-3984123', email: 'bilal.qureshi.nursing@gmail.com',
      permanent_address: 'Al-Madina Colony, Qasimabad, Hyderabad',
      current_address: 'Hostel No. 3, LUMHS Jamshoro',
      emergency_contact: '0301-3829104', emergency_relation: 'Brother',
      qualification: "Bachelor's Degree", degree_name: 'BS Nursing (Generic)',
      institute_name: 'Liaquat University of Medical & Health Sciences (LUMHS)',
      institute_city: 'Jamshoro / Hyderabad',
      year_admission: 2021, year_completion: 2025,
      marks_cgpa: '3.65 CGPA', is_enrolled: 'Yes', current_year: 'Final Year (Semester 8)',
      category: 'Nursing Students',
      preferred_department: 'Pediatric Intensive Care Unit (PICU)',
      preferred_location: 'SICHN Hyderabad Telemedicine Hub',
      preferred_duration: '2 Months', preferred_start_date: '2026-03-15',
      has_previous_internship: 'No', previous_internship_details: '',
      why_join: 'Pediatric critical care nursing requires specialized protocols, rapid triage, and compassionate communication with families.',
      status: 'Under Review', score_academic: 24, score_experience: 14, score_sop: 17, score_total: 55,
      reviewer_remarks: 'Verified enrollment at LUMHS. Awaiting HoD clearance letter.',
      interview_date: '', interview_venue: ''
    },
    {
      tracking_id: 'SICHN-2026-000003',
      full_name: 'Zainab Bano Soomro',
      father_name: 'Altaf Hussain Soomro',
      cnic: '45504-2039485-6', dob: '2002-01-15', gender: 'Female',
      mobile: '0334-9281726', email: 'zainab.soomro@aku.edu',
      permanent_address: 'Station Road, Sukkur',
      current_address: 'Girls Hostel, Aga Khan University, Karachi',
      emergency_contact: '0321-9876543', emergency_relation: 'Father',
      qualification: 'MPhil / MS', degree_name: 'MS Epidemiology & Biostatistics',
      institute_name: 'Aga Khan University (AKU)', institute_city: 'Karachi',
      year_admission: 2024, year_completion: 2026,
      marks_cgpa: '3.91 CGPA', is_enrolled: 'Yes', current_year: '2nd Year',
      category: 'Research Interns',
      preferred_department: 'Clinical Epidemiology & Child Health Registry',
      preferred_location: 'SICHN Sukkur',
      preferred_duration: '6 Months', preferred_start_date: '2026-04-01',
      has_previous_internship: 'Yes',
      previous_internship_details: 'WHO Maternal & Child Health Survey - Data Analyst Intern (3 Months).',
      why_join: 'I am conducting research on regional newborn sepsis and hypothermia patterns in Upper Sindh.',
      status: 'Accepted / Offered', score_academic: 30, score_experience: 20, score_sop: 20, score_total: 70,
      reviewer_remarks: 'Outstanding profile. MS candidate with WHO survey experience.',
      interview_date: '2026-02-20', interview_venue: 'Virtual Selection Panel via Zoom'
    },
    {
      tracking_id: 'SICHN-2026-000004',
      full_name: 'Hamza Farooq Memon',
      father_name: 'Farooq Ahmed Memon',
      cnic: '42201-7654321-5', dob: '2001-11-05', gender: 'Male',
      mobile: '0345-1239874', email: 'hamza.f.memon@gmail.com',
      permanent_address: 'Flat 402, Al-Razi Heights, Clifton, Karachi',
      current_address: 'Flat 402, Al-Razi Heights, Clifton, Karachi',
      emergency_contact: '0300-9871234', emergency_relation: 'Father',
      qualification: "Bachelor's Degree", degree_name: 'BS Health Informatics / IT',
      institute_name: 'Karachi University (KU)', institute_city: 'Karachi',
      year_admission: 2021, year_completion: 2025,
      marks_cgpa: '3.50 CGPA', is_enrolled: 'Yes', current_year: 'Final Year',
      category: 'Administrative Interns',
      preferred_department: 'Hospital Information Management & Telemedicine',
      preferred_location: 'SICHN Karachi (Main Campus - Korangi)',
      preferred_duration: '3 Months', preferred_start_date: '2026-03-01',
      has_previous_internship: 'No', previous_internship_details: '',
      why_join: 'SICHN has pioneered tele-NICU and digital pediatric health records across Sindh.',
      status: 'Pending Review', score_academic: 0, score_experience: 0, score_sop: 0, score_total: 0,
      reviewer_remarks: '', interview_date: '', interview_venue: ''
    }
  ];

  for (const c of demoCandidates) {
    const now = new Date().toISOString();
    const ins = await pool.query(
      `INSERT INTO applications (
        tracking_id, access_token, full_name, father_name, cnic, dob, gender, mobile, email,
        permanent_address, current_address, emergency_contact, emergency_relation,
        qualification, degree_name, institute_name, institute_city, year_admission, year_completion,
        marks_cgpa, is_enrolled, current_year, category, preferred_department, preferred_location,
        preferred_duration, preferred_start_date, has_previous_internship, previous_internship_details,
        why_join, declaration_agreed, digital_signature, submitted_at, ip_address, user_agent,
        status, score_academic, score_experience, score_sop, score_total, reviewer_remarks,
        interview_date, interview_venue, updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,
        $10,$11,$12,$13,
        $14,$15,$16,$17,$18,$19,
        $20,$21,$22,$23,$24,$25,
        $26,$27,$28,$29,
        $30,$31,$32,$33,$34,$35,
        $36,$37,$38,$39,$40,$41,
        $42,$43,$44
      ) RETURNING id`,
      [
        c.tracking_id, crypto.randomBytes(16).toString('hex'),
        c.full_name, c.father_name, c.cnic, c.dob, c.gender, c.mobile, c.email,
        c.permanent_address, c.current_address, c.emergency_contact, c.emergency_relation,
        c.qualification, c.degree_name, c.institute_name, c.institute_city,
        c.year_admission, c.year_completion, c.marks_cgpa, c.is_enrolled, c.current_year,
        c.category, c.preferred_department, c.preferred_location, c.preferred_duration,
        c.preferred_start_date, c.has_previous_internship, c.previous_internship_details,
        c.why_join, 1, c.full_name, now, '127.0.0.1', 'Mozilla/5.0 Demo Seed',
        c.status, c.score_academic, c.score_experience, c.score_sop, c.score_total,
        c.reviewer_remarks, c.interview_date, c.interview_venue, now
      ]
    );

    const appId = ins.rows[0].id;

    await pool.query(
      `INSERT INTO application_timeline (application_id, status, title, description, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [appId, 'Application Submitted', 'Application Received Successfully',
        'Application submitted via SICHN Online Internship Portal', now]
    );

    if (c.status !== 'Pending Review') {
      await pool.query(
        `INSERT INTO application_timeline (application_id, status, title, description, created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [appId, c.status, `Status changed to ${c.status}`,
          c.reviewer_remarks || 'Updated by PGME Reviewer', now]
      );
    }
  }
  console.log('[DB] Demo applications seeded.');
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------
function formatTrackingId(year, seq) {
  return `SICHN-${year}-${String(seq).padStart(6, '0')}`;
}

// Generates serial yearly tracking ID: SICHN-YYYY-000001, SICHN-YYYY-000002, ...
// Uses an atomic PostgreSQL sequence table so concurrent submissions stay strictly serial.
async function generateTrackingId(targetYear = new Date().getFullYear()) {
  const year = Number(targetYear) || new Date().getFullYear();
  const serialRegex = `^SICHN-${year}-[0-9]{6,}$`;

  const res = await pool.query(
    `INSERT INTO tracking_sequences (year, last_seq)
     VALUES (
       $1,
       COALESCE(
         (SELECT MAX(CAST(SUBSTRING(tracking_id FROM '[0-9]+$') AS INTEGER))
          FROM applications WHERE tracking_id ~ $2),
         0
       ) + 1
     )
     ON CONFLICT (year) DO UPDATE
       SET last_seq = GREATEST(
         tracking_sequences.last_seq + 1,
         COALESCE(
           (SELECT MAX(CAST(SUBSTRING(tracking_id FROM '[0-9]+$') AS INTEGER))
            FROM applications WHERE tracking_id ~ $2),
           0
         ) + 1
       )
     RETURNING last_seq`,
    [year, serialRegex]
  );

  const seq = res.rows[0].last_seq;
  return formatTrackingId(year, seq);
}

// Columns to expose in list view (excludes potentially huge base64 doc payloads)
const LIST_COLUMNS = `
  id, tracking_id, full_name, father_name, cnic, dob, gender, mobile, email,
  qualification, degree_name, institute_name, institute_city,
  category, preferred_department, preferred_location, preferred_duration,
  preferred_start_date, status, score_academic, score_experience, score_sop,
  score_total, interview_date, submitted_at, updated_at
`;

// ---------------------------------------------------------------------------
// CRUD / query layer
// ---------------------------------------------------------------------------
async function createApplication(data) {
  const access_token = crypto.randomBytes(16).toString('hex');
  const now = new Date().toISOString();

  let tracking_id;
  let ins;
  for (let attempt = 0; attempt < 5; attempt++) {
    tracking_id = await generateTrackingId();
    try {
      ins = await pool.query(
        `INSERT INTO applications (
          tracking_id, access_token, full_name, father_name, cnic, dob, gender, mobile, email,
          permanent_address, current_address, emergency_contact, emergency_relation,
          qualification, degree_name, institute_name, institute_city, year_admission, year_completion,
          marks_cgpa, is_enrolled, current_year, category, preferred_department, preferred_location,
          preferred_duration, preferred_start_date, has_previous_internship, previous_internship_details,
          why_join, doc_cnic, doc_resume, doc_photo, doc_enrollment, doc_transcript, doc_experience,
          declaration_agreed, digital_signature, submitted_at, ip_address, user_agent, updated_at
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,
          $10,$11,$12,$13,
          $14,$15,$16,$17,$18,$19,
          $20,$21,$22,$23,$24,$25,
          $26,$27,$28,$29,
          $30,$31,$32,$33,$34,$35,$36,
          $37,$38,$39,$40,$41,$42
        ) RETURNING id`,
        [
          tracking_id, access_token,
          data.full_name, data.father_name, data.cnic, data.dob, data.gender, data.mobile, data.email,
          data.permanent_address, data.current_address, data.emergency_contact,
          data.emergency_relation || 'Parent/Guardian',
          data.qualification, data.degree_name, data.institute_name, data.institute_city,
          Number(data.year_admission) || 2024, Number(data.year_completion) || 2026,
          data.marks_cgpa, data.is_enrolled, data.current_year || '',
          data.category, data.preferred_department, data.preferred_location,
          data.preferred_duration, data.preferred_start_date,
          data.has_previous_internship, data.previous_internship_details || '',
          data.why_join,
          data.doc_cnic || null, data.doc_resume || null, data.doc_photo || null,
          data.doc_enrollment || null, data.doc_transcript || null, data.doc_experience || null,
          data.declaration_agreed ? 1 : 0, data.digital_signature,
          now, data.ip_address || '', data.user_agent || '', now
        ]
      );
      break;
    } catch (err) {
      // Retry only if tracking_id collided (23505 on tracking_id)
      if (err.code === '23505' && String(err.detail || err.constraint || '').includes('tracking') && attempt < 4) {
        continue;
      }
      throw err;
    }
  }

  const appId = ins.rows[0].id;

  await pool.query(
    `INSERT INTO application_timeline (application_id, status, title, description, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [appId, 'Pending Review', 'Application Received',
      'Your application has been logged into the SICHN PGME Internship Registry.', now]
  );

  return { id: appId, tracking_id, access_token };
}

async function getApplicationByTracking(trackingId, cnicOrMobile = null) {
  let sql = 'SELECT * FROM applications WHERE UPPER(tracking_id) = UPPER($1)';
  const params = [trackingId.trim()];
  if (cnicOrMobile) {
    const clean = cnicOrMobile.replace(/[^0-9]/g, '');
    sql += " AND (REPLACE(cnic, '-', '') = $2 OR REPLACE(mobile, '-', '') = $2 OR LOWER(email) = $3)";
    params.push(clean, cnicOrMobile.trim().toLowerCase());
  }
  const res = await pool.query(sql, params);
  return res.rows[0];
}

async function getApplicationById(id) {
  const res = await pool.query('SELECT * FROM applications WHERE id = $1', [id]);
  return res.rows[0];
}

// Lightweight dossier query: avoids sending multi-MB base64 payloads inside JSON metadata
async function getApplicationDossierById(id) {
  const res = await pool.query(
    `SELECT
      id, tracking_id, access_token, full_name, father_name, cnic, dob, gender, mobile, email,
      permanent_address, current_address, emergency_contact, emergency_relation,
      qualification, degree_name, institute_name, institute_city, year_admission, year_completion,
      marks_cgpa, is_enrolled, current_year, category, preferred_department, preferred_location,
      preferred_duration, preferred_start_date, has_previous_internship, previous_internship_details,
      why_join,
      CASE WHEN doc_cnic IS NOT NULL AND doc_cnic <> '' THEN 'attached' ELSE NULL END AS doc_cnic,
      CASE WHEN doc_resume IS NOT NULL AND doc_resume <> '' THEN 'attached' ELSE NULL END AS doc_resume,
      CASE WHEN doc_photo IS NOT NULL AND doc_photo <> '' THEN 'attached' ELSE NULL END AS doc_photo,
      CASE WHEN doc_enrollment IS NOT NULL AND doc_enrollment <> '' THEN 'attached' ELSE NULL END AS doc_enrollment,
      CASE WHEN doc_transcript IS NOT NULL AND doc_transcript <> '' THEN 'attached' ELSE NULL END AS doc_transcript,
      CASE WHEN doc_experience IS NOT NULL AND doc_experience <> '' THEN 'attached' ELSE NULL END AS doc_experience,
      declaration_agreed, digital_signature, submitted_at, ip_address, user_agent,
      status, score_academic, score_experience, score_sop, score_total,
      assigned_department, assigned_supervisor, interview_date, interview_venue,
      reviewer_remarks, decision_date, updated_at
    FROM applications WHERE id = $1`,
    [id]
  );
  return res.rows[0];
}

async function listApplications({ search, status, category, department, location, limit = 50, offset = 0 } = {}) {
  let sql = `SELECT ${LIST_COLUMNS} FROM applications WHERE 1=1`;
  const params = [];
  let p = 1;

  if (search) {
    sql += ` AND (tracking_id ILIKE $${p} OR full_name ILIKE $${p} OR cnic ILIKE $${p} OR email ILIKE $${p} OR institute_name ILIKE $${p})`;
    params.push(`%${search.trim()}%`); p++;
  }
  if (status && status !== 'All')          { sql += ` AND status = $${p++}`;              params.push(status); }
  if (category && category !== 'All')      { sql += ` AND category = $${p++}`;            params.push(category); }
  if (department && department !== 'All')  { sql += ` AND preferred_department = $${p++}`;params.push(department); }
  if (location && location !== 'All')      { sql += ` AND preferred_location = $${p++}`;  params.push(location); }

  sql += ` ORDER BY id DESC LIMIT $${p++} OFFSET $${p++}`;
  params.push(limit, offset);

  const res = await pool.query(sql, params);
  return res.rows;
}

async function countApplications({ search, status, category, department, location } = {}) {
  let sql = 'SELECT COUNT(*)::int AS count FROM applications WHERE 1=1';
  const params = [];
  let p = 1;

  if (search) {
    sql += ` AND (tracking_id ILIKE $${p} OR full_name ILIKE $${p} OR cnic ILIKE $${p} OR email ILIKE $${p} OR institute_name ILIKE $${p})`;
    params.push(`%${search.trim()}%`); p++;
  }
  if (status && status !== 'All')          { sql += ` AND status = $${p++}`;              params.push(status); }
  if (category && category !== 'All')      { sql += ` AND category = $${p++}`;            params.push(category); }
  if (department && department !== 'All')  { sql += ` AND preferred_department = $${p++}`;params.push(department); }
  if (location && location !== 'All')      { sql += ` AND preferred_location = $${p++}`;  params.push(location); }

  const res = await pool.query(sql, params);
  return res.rows[0].count;
}

async function updateStatus(id, { status, reviewer_remarks, interview_date, interview_venue, admin_name }) {
  const now = new Date().toISOString();
  await pool.query(
    `UPDATE applications
     SET status = $1, reviewer_remarks = $2, interview_date = $3, interview_venue = $4, updated_at = $5
     WHERE id = $6`,
    [status, reviewer_remarks || null, interview_date || null, interview_venue || null, now, id]
  );
  await pool.query(
    `INSERT INTO application_timeline (application_id, status, title, description, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, status, `Status changed to ${status}`,
      reviewer_remarks || `Updated by ${admin_name || 'PGME Office'}`, now]
  );
  return true;
}

async function updateScore(id, { score_academic, score_experience, score_sop, total, admin_name }) {
  const now = new Date().toISOString();
  await pool.query(
    `UPDATE applications
     SET score_academic = $1, score_experience = $2, score_sop = $3, score_total = $4, updated_at = $5
     WHERE id = $6`,
    [score_academic, score_experience, score_sop, total, now, id]
  );
  await pool.query(
    `INSERT INTO application_notes (application_id, admin_name, note, created_at)
     VALUES ($1, $2, $3, $4)`,
    [id, admin_name,
      `Scored application: Academic ${score_academic}/30, Experience ${score_experience}/20, SOP ${score_sop}/20. Total: ${total}/70`, now]
  );
  return true;
}

async function addNote(id, admin_name, note) {
  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO application_notes (application_id, admin_name, note, created_at)
     VALUES ($1, $2, $3, $4)`,
    [id, admin_name, note, now]
  );
}

async function getNotes(id) {
  const res = await pool.query(
    'SELECT * FROM application_notes WHERE application_id = $1 ORDER BY id DESC', [id]
  );
  return res.rows;
}

async function getTimeline(id) {
  const res = await pool.query(
    'SELECT * FROM application_timeline WHERE application_id = $1 ORDER BY id ASC', [id]
  );
  return res.rows;
}

async function getStats() {
  const [totalRes, pendingRes, underReviewRes, shortRes, accRes, rejRes, catRes, deptRes, locRes] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS c FROM applications'),
    pool.query("SELECT COUNT(*)::int AS c FROM applications WHERE status = 'Pending Review'"),
    pool.query("SELECT COUNT(*)::int AS c FROM applications WHERE status = 'Under Review'"),
    pool.query("SELECT COUNT(*)::int AS c FROM applications WHERE status = 'Shortlisted'"),
    pool.query("SELECT COUNT(*)::int AS c FROM applications WHERE status LIKE '%Accept%' OR status LIKE '%Offer%'"),
    pool.query("SELECT COUNT(*)::int AS c FROM applications WHERE status = 'Rejected'"),
    pool.query('SELECT category, COUNT(*)::int AS count FROM applications GROUP BY category ORDER BY count DESC'),
    pool.query('SELECT preferred_department AS department, COUNT(*)::int AS count FROM applications GROUP BY preferred_department ORDER BY count DESC LIMIT 8'),
    pool.query('SELECT preferred_location AS location, COUNT(*)::int AS count FROM applications GROUP BY preferred_location ORDER BY count DESC')
  ]);

  return {
    total: totalRes.rows[0].c,
    pending: pendingRes.rows[0].c,
    underReview: underReviewRes.rows[0].c,
    shortlisted: shortRes.rows[0].c,
    accepted: accRes.rows[0].c,
    rejected: rejRes.rows[0].c,
    byCategory: catRes.rows,
    byDepartment: deptRes.rows,
    byLocation: locRes.rows
  };
}

async function findAdminByEmailOrUsername(identifier) {
  const res = await pool.query(
    'SELECT * FROM admins WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($1)',
    [identifier]
  );
  return res.rows[0];
}

module.exports = {
  pool,
  ensureInitialized,
  hashPassword,
  verifyPassword,
  generateToken,
  verifyToken,
  formatTrackingId,
  generateTrackingId,
  createApplication,
  getApplicationByTracking,
  getApplicationById,
  getApplicationDossierById,
  listApplications,
  countApplications,
  updateStatus,
  updateScore,
  addNote,
  getNotes,
  getTimeline,
  getStats,
  findAdminByEmailOrUsername
};