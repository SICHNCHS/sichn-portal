const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

// Detect serverless environment (Vercel, Netlify, AWS Lambda)
const isServerless = Boolean(
  process.env.VERCEL ||
  process.env.NETLIFY ||
  process.env.AWS_LAMBDA_FUNCTION_NAME ||
  process.env.LAMBDA_TASK_ROOT
);

const BASE_DIR = isServerless ? path.join(os.tmpdir(), 'sichn') : __dirname;
const DATA_DIR = path.join(BASE_DIR, 'data');
const UPLOADS_DIR = path.join(BASE_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// In serverless, if the bundled template database exists in __dirname/data, copy it to /tmp so seed data is preserved!
const SEED_DB_SRC = path.join(__dirname, 'data', 'sichn_internship.db');
const DB_PATH = path.join(DATA_DIR, 'sichn_internship.db');

if (isServerless && fs.existsSync(SEED_DB_SRC) && !fs.existsSync(DB_PATH)) {
  try {
    fs.copyFileSync(SEED_DB_SRC, DB_PATH);
  } catch (e) {
    console.warn('[DB] Could not copy seed DB to /tmp, will initialize fresh:', e.message);
  }
}

const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and foreign keys for high performance and integrity
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tracking_id TEXT UNIQUE NOT NULL,
    access_token TEXT NOT NULL,
    
    -- Section 1: Personal Information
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

    -- Section 2: Academic Information
    qualification TEXT NOT NULL,
    degree_name TEXT NOT NULL,
    institute_name TEXT NOT NULL,
    institute_city TEXT NOT NULL,
    year_admission INTEGER NOT NULL,
    year_completion INTEGER NOT NULL,
    marks_cgpa TEXT NOT NULL,
    is_enrolled TEXT NOT NULL,
    current_year TEXT,

    -- Section 3: Internship Details
    category TEXT NOT NULL,
    preferred_department TEXT NOT NULL,
    preferred_location TEXT NOT NULL,
    preferred_duration TEXT NOT NULL,
    preferred_start_date TEXT NOT NULL,
    has_previous_internship TEXT NOT NULL,
    previous_internship_details TEXT,
    why_join TEXT NOT NULL,

    -- Section 4: Document Storage (filenames in uploads/)
    doc_cnic TEXT,
    doc_resume TEXT,
    doc_photo TEXT,
    doc_enrollment TEXT,
    doc_transcript TEXT,
    doc_experience TEXT,

    -- Section 5: Declaration
    declaration_agreed INTEGER NOT NULL DEFAULT 1,
    digital_signature TEXT NOT NULL,
    submitted_at TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,

    -- Section 6 & 7: PGME Review & Management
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
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    admin_name TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS application_timeline (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    details TEXT,
    ip_address TEXT,
    created_at TEXT NOT NULL
  );
`);

// Password helper functions using PBKDF2
function hashPassword(password, salt = null) {
  if (!salt) {
    salt = crypto.randomBytes(16).toString('hex');
  }
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return { hash, salt };
}

function verifyPassword(password, storedHash, salt) {
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(storedHash, 'hex'));
}

// Secret for signing admin session tokens
const JWT_SECRET = crypto.randomBytes(32).toString('hex');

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
  if (signature !== expectedSig) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

// Initialize default admin if not exists
function initSeedAdmins() {
  const count = db.prepare('SELECT COUNT(*) as cnt FROM admins').get().cnt;
  if (count === 0) {
    const { hash, salt } = hashPassword('SichnAdmin2026!');
    db.prepare(`
      INSERT INTO admins (username, email, password_hash, salt, full_name, role, department, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'pgme.admin',
      'pgme.admin@sichn.gov.pk',
      hash,
      salt,
      'Director PGME - SICHN',
      'super_admin',
      'Postgraduate Medical Education',
      new Date().toISOString()
    );
    console.log('[DB] Default PGME Administrator initialized: pgme.admin@sichn.gov.pk / SichnAdmin2026!');
  }
}

// Generate unique tracking ID: SICHN-2026-XXXXX
function generateTrackingId() {
  const year = new Date().getFullYear();
  let unique = false;
  let trackingId = '';
  while (!unique) {
    const randomNum = Math.floor(10000 + Math.random() * 90000);
    trackingId = `SICHN-${year}-${randomNum}`;
    const existing = db.prepare('SELECT id FROM applications WHERE tracking_id = ?').get(trackingId);
    if (!existing) unique = true;
  }
  return trackingId;
}

// Seed realistic demo applications if table is empty
function initSeedApplications() {
  const count = db.prepare('SELECT COUNT(*) as cnt FROM applications').get().cnt;
  if (count === 0) {
    const demoCandidates = [
      {
        tracking_id: 'SICHN-2026-10492',
        full_name: 'Dr. Ayesha Fatima Siddiqui',
        father_name: 'Muhammad Tariq Siddiqui',
        cnic: '42101-5829143-2',
        dob: '2000-04-12',
        gender: 'Female',
        mobile: '0300-2489102',
        email: 'ayesha.f.siddiqui@gmail.com',
        permanent_address: 'House B-44, Block 7, Gulshan-e-Iqbal, Karachi',
        current_address: 'House B-44, Block 7, Gulshan-e-Iqbal, Karachi',
        emergency_contact: '0333-2194812',
        emergency_relation: 'Father',
        qualification: "Bachelor's Degree",
        degree_name: 'MBBS',
        institute_name: 'Dow Medical College (DUHS)',
        institute_city: 'Karachi',
        year_admission: 2019,
        year_completion: 2024,
        marks_cgpa: '3.82 CGPA / 81%',
        is_enrolled: 'No',
        current_year: 'Graduate / House Officer',
        category: 'Medical Students',
        preferred_department: 'Neonatal Intensive Care Unit (NICU)',
        preferred_location: 'SICHN Karachi (Main Campus - Korangi)',
        preferred_duration: '3 Months',
        preferred_start_date: '2026-03-01',
        has_previous_internship: 'Yes',
        previous_internship_details: 'Civil Hospital Karachi - 1 Month Pediatric Emergency Ward observer ship.',
        why_join: 'I aspire to specialize in Pediatric Neonatology. SICHN is Pakistan leading institute in newborn care and cutting-edge neonatal intensive therapy. Working alongside SICHN distinguished faculty will allow me to master high-frequency oscillation, bedside neonatal ultrasound, and advance my clinical skills in reducing neonatal mortality in Sindh.',
        status: 'Shortlisted',
        score_academic: 28,
        score_experience: 18,
        score_sop: 20,
        score_total: 66,
        reviewer_remarks: 'Excellent academic standing at DUHS with high marks. High motivation for Neonatology. Shortlisted for Round 1 Interview.',
        interview_date: '2026-03-05 10:30 AM',
        interview_venue: 'PGME Committee Room, 2nd Floor, SICHN Karachi'
      },
      {
        tracking_id: 'SICHN-2026-20831',
        full_name: 'Bilal Ahmed Qureshi',
        father_name: 'Rasheed Ahmed Qureshi',
        cnic: '41303-9182734-1',
        dob: '2001-08-22',
        gender: 'Male',
        mobile: '0312-3984123',
        email: 'bilal.qureshi.nursing@gmail.com',
        permanent_address: 'Al-Madina Colony, Qasimabad, Hyderabad',
        current_address: 'Hostel No. 3, LUMHS Jamshoro',
        emergency_contact: '0301-3829104',
        emergency_relation: 'Brother',
        qualification: "Bachelor's Degree",
        degree_name: 'BS Nursing (Generic)',
        institute_name: 'Liaquat University of Medical & Health Sciences (LUMHS)',
        institute_city: 'Jamshoro / Hyderabad',
        year_admission: 2021,
        year_completion: 2025,
        marks_cgpa: '3.65 CGPA',
        is_enrolled: 'Yes',
        current_year: 'Final Year (Semester 8)',
        category: 'Nursing Students',
        preferred_department: 'Pediatric Intensive Care Unit (PICU)',
        preferred_location: 'SICHN Hyderabad Telemedicine Hub',
        preferred_duration: '2 Months',
        preferred_start_date: '2026-03-15',
        has_previous_internship: 'No',
        previous_internship_details: '',
        why_join: 'Pediatric critical care nursing requires specialized protocols, rapid triage, and compassionate communication with families. SICHN provides the premier pediatric ICU setup in Sindh. I want to build advanced skills in pediatric hemodynamics and ventilation management.',
        status: 'Under Review',
        score_academic: 24,
        score_experience: 14,
        score_sop: 17,
        score_total: 55,
        reviewer_remarks: 'Verified enrollment at LUMHS. Awaiting HoD clearance letter.',
        interview_date: '',
        interview_venue: ''
      },
      {
        tracking_id: 'SICHN-2026-38419',
        full_name: 'Zainab Bano Soomro',
        father_name: 'Altaf Hussain Soomro',
        cnic: '45504-2039485-6',
        dob: '2002-01-15',
        gender: 'Female',
        mobile: '0334-9281726',
        email: 'zainab.soomro@aku.edu',
        permanent_address: 'Station Road, Sukkur',
        current_address: 'Girls Hostel, Aga Khan University, Karachi',
        emergency_contact: '0321-9876543',
        emergency_relation: 'Father',
        qualification: 'MPhil / MS',
        degree_name: 'MS Epidemiology & Biostatistics',
        institute_name: 'Aga Khan University (AKU)',
        institute_city: 'Karachi',
        year_admission: 2024,
        year_completion: 2026,
        marks_cgpa: '3.91 CGPA',
        is_enrolled: 'Yes',
        current_year: '2nd Year',
        category: 'Research Interns',
        preferred_department: 'Clinical Epidemiology & Child Health Registry',
        preferred_location: 'SICHN Sukkur',
        preferred_duration: '6 Months',
        preferred_start_date: '2026-04-01',
        has_previous_internship: 'Yes',
        previous_internship_details: 'WHO Maternal & Child Health Survey - Data Analyst Intern (3 Months).',
        why_join: 'I am conducting research on regional newborn sepsis and hypothermia patterns in Upper Sindh. SICHN Sukkur center is uniquely positioned to offer real-world epidemiological insights that can transform pediatric health policies across rural Sindh.',
        status: 'Accepted / Offered',
        score_academic: 30,
        score_experience: 20,
        score_sop: 20,
        score_total: 70,
        reviewer_remarks: 'Outstanding profile. MS candidate with WHO survey experience. Perfect fit for Sukkur Clinical Research Unit.',
        interview_date: '2026-02-20',
        interview_venue: 'Virtual Selection Panel via Zoom'
      },
      {
        tracking_id: 'SICHN-2026-49120',
        full_name: 'Hamza Farooq Memon',
        father_name: 'Farooq Ahmed Memon',
        cnic: '42201-7654321-5',
        dob: '2001-11-05',
        gender: 'Male',
        mobile: '0345-1239874',
        email: 'hamza.f.memon@gmail.com',
        permanent_address: 'Flat 402, Al-Razi Heights, Clifton, Karachi',
        current_address: 'Flat 402, Al-Razi Heights, Clifton, Karachi',
        emergency_contact: '0300-9871234',
        emergency_relation: 'Father',
        qualification: "Bachelor's Degree",
        degree_name: 'BS Health Informatics / IT',
        institute_name: 'Karachi University (KU)',
        institute_city: 'Karachi',
        year_admission: 2021,
        year_completion: 2025,
        marks_cgpa: '3.50 CGPA',
        is_enrolled: 'Yes',
        current_year: 'Final Year',
        category: 'Administrative Interns',
        preferred_department: 'Hospital Information Management & Telemedicine',
        preferred_location: 'SICHN Karachi (Main Campus - Korangi)',
        preferred_duration: '3 Months',
        preferred_start_date: '2026-03-01',
        has_previous_internship: 'No',
        previous_internship_details: '',
        why_join: 'SICHN has pioneered tele-NICU and digital pediatric health records across Sindh. As a health informatics student, I want to contribute to interoperable electronic health records and rural telehealth outreach.',
        status: 'Pending Review',
        score_academic: 0,
        score_experience: 0,
        score_sop: 0,
        score_total: 0,
        reviewer_remarks: '',
        interview_date: '',
        interview_venue: ''
      }
    ];

    const insertStmt = db.prepare(`
      INSERT INTO applications (
        tracking_id, access_token, full_name, father_name, cnic, dob, gender, mobile, email,
        permanent_address, current_address, emergency_contact, emergency_relation,
        qualification, degree_name, institute_name, institute_city, year_admission, year_completion,
        marks_cgpa, is_enrolled, current_year, category, preferred_department, preferred_location,
        preferred_duration, preferred_start_date, has_previous_internship, previous_internship_details,
        why_join, declaration_agreed, digital_signature, submitted_at, ip_address, user_agent,
        status, score_academic, score_experience, score_sop, score_total, reviewer_remarks,
        interview_date, interview_venue, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?
      )
    `);

    for (const c of demoCandidates) {
      const now = new Date().toISOString();
      const res = insertStmt.run(
        c.tracking_id,
        crypto.randomBytes(16).toString('hex'),
        c.full_name,
        c.father_name,
        c.cnic,
        c.dob,
        c.gender,
        c.mobile,
        c.email,
        c.permanent_address,
        c.current_address,
        c.emergency_contact,
        c.emergency_relation,
        c.qualification,
        c.degree_name,
        c.institute_name,
        c.institute_city,
        c.year_admission,
        c.year_completion,
        c.marks_cgpa,
        c.is_enrolled,
        c.current_year,
        c.category,
        c.preferred_department,
        c.preferred_location,
        c.preferred_duration,
        c.preferred_start_date,
        c.has_previous_internship,
        c.previous_internship_details,
        c.why_join,
        1,
        c.full_name,
        now,
        '127.0.0.1',
        'Mozilla/5.0 Demo Seed',
        c.status,
        c.score_academic,
        c.score_experience,
        c.score_sop,
        c.score_total,
        c.reviewer_remarks,
        c.interview_date,
        c.interview_venue,
        now
      );

      const appId = res.lastInsertRowid;
      // Add timeline entry
      db.prepare(`
        INSERT INTO application_timeline (application_id, status, title, description, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(appId, 'Application Submitted', 'Application Received Successfully', 'Application submitted via SICHN Online Internship Portal', now);

      if (c.status !== 'Pending Review') {
        db.prepare(`
          INSERT INTO application_timeline (application_id, status, title, description, created_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(appId, c.status, `Status changed to ${c.status}`, c.reviewer_remarks || 'Updated by PGME Reviewer', now);
      }
    }

    console.log('[DB] Seed demo applications inserted successfully.');
  }
}

initSeedAdmins();
initSeedApplications();

module.exports = {
  db,
  UPLOADS_DIR,
  DATA_DIR,
  hashPassword,
  verifyPassword,
  generateToken,
  verifyToken,
  generateTrackingId,

  // Application queries
  createApplication(data) {
    const tracking_id = generateTrackingId();
    const access_token = crypto.randomBytes(16).toString('hex');
    const now = new Date().toISOString();

    const stmt = db.prepare(`
      INSERT INTO applications (
        tracking_id, access_token, full_name, father_name, cnic, dob, gender, mobile, email,
        permanent_address, current_address, emergency_contact, emergency_relation,
        qualification, degree_name, institute_name, institute_city, year_admission, year_completion,
        marks_cgpa, is_enrolled, current_year, category, preferred_department, preferred_location,
        preferred_duration, preferred_start_date, has_previous_internship, previous_internship_details,
        why_join, doc_cnic, doc_resume, doc_photo, doc_enrollment, doc_transcript, doc_experience,
        declaration_agreed, digital_signature, submitted_at, ip_address, user_agent, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?
      )
    `);

    const result = stmt.run(
      tracking_id,
      access_token,
      data.full_name,
      data.father_name,
      data.cnic,
      data.dob,
      data.gender,
      data.mobile,
      data.email,
      data.permanent_address,
      data.current_address,
      data.emergency_contact,
      data.emergency_relation || 'Parent/Guardian',
      data.qualification,
      data.degree_name,
      data.institute_name,
      data.institute_city,
      Number(data.year_admission) || 2024,
      Number(data.year_completion) || 2026,
      data.marks_cgpa,
      data.is_enrolled,
      data.current_year || '',
      data.category,
      data.preferred_department,
      data.preferred_location,
      data.preferred_duration,
      data.preferred_start_date,
      data.has_previous_internship,
      data.previous_internship_details || '',
      data.why_join,
      data.doc_cnic || null,
      data.doc_resume || null,
      data.doc_photo || null,
      data.doc_enrollment || null,
      data.doc_transcript || null,
      data.doc_experience || null,
      data.declaration_agreed ? 1 : 0,
      data.digital_signature,
      now,
      data.ip_address || '',
      data.user_agent || '',
      now
    );

    const appId = result.lastInsertRowid;

    // Insert Initial Timeline record
    db.prepare(`
      INSERT INTO application_timeline (application_id, status, title, description, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      appId,
      'Pending Review',
      'Application Received',
      'Your application has been logged into the SICHN PGME Internship Registry.',
      now
    );

    return {
      id: appId,
      tracking_id,
      access_token
    };
  },

  getApplicationByTracking(trackingId, cnicOrMobile = null) {
    let sql = 'SELECT * FROM applications WHERE tracking_id = ?';
    const params = [trackingId.trim()];
    if (cnicOrMobile) {
      const clean = cnicOrMobile.replace(/[^0-9]/g, '');
      sql += " AND (REPLACE(cnic, '-', '') = ? OR REPLACE(mobile, '-', '') = ? OR LOWER(email) = ?)";
      params.push(clean, clean, cnicOrMobile.trim().toLowerCase());
    }
    return db.prepare(sql).get(...params);
  },

  getApplicationById(id) {
    return db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
  },

  listApplications({ search, status, category, department, location, limit = 50, offset = 0 } = {}) {
    let sql = 'SELECT * FROM applications WHERE 1=1';
    const params = [];

    if (search) {
      const s = `%${search.trim()}%`;
      sql += ' AND (tracking_id LIKE ? OR full_name LIKE ? OR cnic LIKE ? OR email LIKE ? OR institute_name LIKE ?)';
      params.push(s, s, s, s, s);
    }
    if (status && status !== 'All') {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (category && category !== 'All') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (department && department !== 'All') {
      sql += ' AND preferred_department = ?';
      params.push(department);
    }
    if (location && location !== 'All') {
      sql += ' AND preferred_location = ?';
      params.push(location);
    }

    sql += ' ORDER BY id DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    return db.prepare(sql).all(...params);
  },

  countApplications({ search, status, category, department, location } = {}) {
    let sql = 'SELECT COUNT(*) as count FROM applications WHERE 1=1';
    const params = [];

    if (search) {
      const s = `%${search.trim()}%`;
      sql += ' AND (tracking_id LIKE ? OR full_name LIKE ? OR cnic LIKE ? OR email LIKE ? OR institute_name LIKE ?)';
      params.push(s, s, s, s, s);
    }
    if (status && status !== 'All') {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (category && category !== 'All') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (department && department !== 'All') {
      sql += ' AND preferred_department = ?';
      params.push(department);
    }
    if (location && location !== 'All') {
      sql += ' AND preferred_location = ?';
      params.push(location);
    }

    return db.prepare(sql).get(...params).count;
  },

  updateStatus(id, { status, reviewer_remarks, interview_date, interview_venue, admin_name }) {
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE applications 
      SET status = ?, reviewer_remarks = ?, interview_date = ?, interview_venue = ?, updated_at = ?
      WHERE id = ?
    `).run(status, reviewer_remarks || null, interview_date || null, interview_venue || null, now, id);

    db.prepare(`
      INSERT INTO application_timeline (application_id, status, title, description, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, status, `Status changed to ${status}`, reviewer_remarks || `Updated by ${admin_name || 'PGME Office'}`, now);

    return true;
  },

  updateScore(id, { score_academic, score_experience, score_sop, total, admin_name }) {
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE applications
      SET score_academic = ?, score_experience = ?, score_sop = ?, score_total = ?, updated_at = ?
      WHERE id = ?
    `).run(score_academic, score_experience, score_sop, total, now, id);

    db.prepare(`
      INSERT INTO application_notes (application_id, admin_name, note, created_at)
      VALUES (?, ?, ?, ?)
    `).run(id, admin_name, `Scored application: Academic ${score_academic}/30, Experience ${score_experience}/20, SOP ${score_sop}/20. Total: ${total}/70`, now);

    return true;
  },

  addNote(id, admin_name, note) {
    const now = new Date().toISOString();
    return db.prepare(`
      INSERT INTO application_notes (application_id, admin_name, note, created_at)
      VALUES (?, ?, ?, ?)
    `).run(id, admin_name, note, now);
  },

  getNotes(id) {
    return db.prepare('SELECT * FROM application_notes WHERE application_id = ? ORDER BY id DESC').all(id);
  },

  getTimeline(id) {
    return db.prepare('SELECT * FROM application_timeline WHERE application_id = ? ORDER BY id ASC').all(id);
  },

  getStats() {
    const total = db.prepare('SELECT COUNT(*) as count FROM applications').get().count;
    const pending = db.prepare("SELECT COUNT(*) as count FROM applications WHERE status = 'Pending Review'").get().count;
    const underReview = db.prepare("SELECT COUNT(*) as count FROM applications WHERE status = 'Under Review'").get().count;
    const shortlisted = db.prepare("SELECT COUNT(*) as count FROM applications WHERE status = 'Shortlisted'").get().count;
    const accepted = db.prepare("SELECT COUNT(*) as count FROM applications WHERE status LIKE '%Accept%' OR status LIKE '%Offer%'").get().count;
    const rejected = db.prepare("SELECT COUNT(*) as count FROM applications WHERE status = 'Rejected'").get().count;

    const byCategory = db.prepare('SELECT category, COUNT(*) as count FROM applications GROUP BY category ORDER BY count DESC').all();
    const byDepartment = db.prepare('SELECT preferred_department, COUNT(*) as count FROM applications GROUP BY preferred_department ORDER BY count DESC LIMIT 8').all();
    const byLocation = db.prepare('SELECT preferred_location, COUNT(*) as count FROM applications GROUP BY preferred_location ORDER BY count DESC').all();

    return {
      total,
      pending,
      underReview,
      shortlisted,
      accepted,
      rejected,
      byCategory,
      byDepartment,
      byLocation
    };
  },

  findAdminByEmailOrUsername(identifier) {
    return db.prepare('SELECT * FROM admins WHERE username = ? OR email = ?').get(identifier, identifier);
  }
};
