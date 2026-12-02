const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const crypto = require('node:crypto');
const db = require('./db.js');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf'
};

// ---------------------------------------------------------------------------
// PORTAL_CONFIG (unchanged from your original)
// ---------------------------------------------------------------------------
const PORTAL_CONFIG = {
  institute_name: 'Sindh Institute of Child Health & Neonatology (SICHN)',
  department: 'Postgraduate Medical Education (PGME) Department',
  academic_session: 'Winter/Spring Internship 2026',
  categories: [
    'Medical Students', 'Nursing Students', 'Allied Health Sciences',
    'Research Interns', 'Administrative Interns',
    'Biomedical Engineering & IT', 'Other'
  ],
  departments_by_category: {
    'Medical Students': [
      'Neonatal Intensive Care Unit (NICU)', 'Pediatric Intensive Care Unit (PICU)',
      'Pediatric Emergency Medicine (PEM)', 'General Pediatric Medicine',
      'Pediatric Cardiology & Echocardiography', 'Pediatric Surgery',
      'Pediatric Nephrology & Dialysis', 'Neonatal Transport & Resuscitation',
      'Infection Control & Antimicrobial Stewardship'
    ],
    'Nursing Students': [
      'Neonatal ICU Nursing Care', 'Pediatric ICU & High Dependency Unit (HDU)',
      'Pediatric Emergency Triage & Resuscitation', 'General Pediatric Ward Nursing',
      'Operation Theater & Surgical Nursing', 'Infection Prevention & Quality Control'
    ],
    'Allied Health Sciences': [
      'Clinical Pathology & Hematology Lab', 'Microbiology & Molecular Diagnostics',
      'Diagnostic Pediatric Radiology (X-Ray, Ultrasound, CT)',
      'Clinical Pharmacy & Pharmacovigilance', 'Doctor of Physical Therapy (Pediatric Rehab)',
      'Respiratory Therapy & Mechanical Ventilation', 'Operation Theater & Anesthesia Technology'
    ],
    'Research Interns': [
      'Clinical Epidemiology & Neonatal Registry',
      'Child Health Public Health Surveillance',
      'Neonatal Sepsis & Clinical Trials', 'Health Data Analytics & Biostatistics'
    ],
    'Administrative Interns': [
      'Hospital Administration & Operations', 'Healthcare Quality & Patient Safety',
      'Hospital Information Management (HIMS / IT)', 'Human Resources & Talent Management',
      'Public Relations & Patient Welfare', 'Finance, Billing & Procurement'
    ],
    'Biomedical Engineering & IT': [
      'Biomedical Equipment Maintenance & Calibration',
      'Telemedicine & Remote NICU Monitoring',
      'Software Engineering & Hospital Systems (EHR)',
      'Network Infrastructure & Cyber Security'
    ],
    'Other': ['Clinical Nutrition & Dietetics', 'Medical Social Work', 'Other Special Request']
  },
  locations: [
    { id: 'karachi_main', name: 'SICHN Karachi (Main Campus - Korangi)', address: 'Plot 39/1, Sector 23, Korangi Industrial Area, Karachi' },
    { id: 'sukkur', name: 'SICHN Sukkur Campus', address: 'Near Civil Hospital, Sukkur' },
    // { id: 'larkana', name: 'SICHN Larkana Pediatric Center', address: 'VIP Road, Larkana' },
    // { id: 'hyderabad_tele', name: 'SICHN Hyderabad Telemedicine & Outreach Hub', address: 'Qasimabad, Hyderabad' }
  ],
  durations: ['1 Month', '2 Months', '3 Months', '6 Months', 'Elective / Customized'],
  qualifications: ['Matriculation', 'Intermediate', 'Diploma', "Bachelor's Degree", "Master's Degree", 'MPhil / MS', 'PhD', 'Other'],
  popular_universities: [
    'Dow University of Health Sciences (DUHS), Karachi',
    'Jinnah Sindh Medical University (JSMU), Karachi',
    'Aga Khan University (AKU), Karachi',
    'Liaquat University of Medical & Health Sciences (LUMHS), Jamshoro',
    'Shaheed Mohtarma Benazir Bhutto Medical University (SMBBMU), Larkana',
    'Peoples University of Medical & Health Sciences (PUMHSW), Nawabshah',
    'University of Karachi (UoK), Karachi',
    'NED University of Engineering & Technology, Karachi',
    'Ziauddin University, Karachi', 'Hamdard University, Karachi',
    'Baqai Medical University, Karachi', 'Sindh Institute of Medical Sciences (SIUT), Karachi',
    'Isra University, Hyderabad', 'King Edward Medical University (KEMU), Lahore',
    'Rawalpindi Medical University (RMU), Rawalpindi',
    'Other / Out of Province / International'
  ]
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Pragma': 'no-cache',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body !== undefined && req.body !== null) {
      if (typeof req.body === 'object') return resolve(req.body);
      if (typeof req.body === 'string') {
        try { return resolve(req.body.trim() ? JSON.parse(req.body) : {}); }
        catch (e) { return reject(new Error('Invalid JSON: ' + e.message)); }
      }
    }
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 25 * 1024 * 1024) reject(new Error('Payload too large. Maximum 25MB allowed.'));
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch (err) { reject(new Error('Invalid JSON: ' + err.message)); }
    });
    req.on('error', err => reject(err));
  });
}

function getAuthAdmin(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return db.verifyToken(authHeader.substring(7).trim());
}

// Convert uploaded base64 file into a data URL (stored directly in DB).
// Works on serverless - no filesystem writes.
function saveBase64File(subfolder, fileObj) {
  if (!fileObj || !fileObj.data) return null;
  try {
    let dataStr = fileObj.data;
    let mime = 'application/pdf';
    if (dataStr.includes(';base64,')) {
      const [meta, data] = dataStr.split(';base64,');
      if (meta.includes('image/png')) mime = 'image/png';
      else if (meta.includes('image/jpeg') || meta.includes('image/jpg')) mime = 'image/jpeg';
      dataStr = data;
    } else if (fileObj.name) {
      const ext = path.extname(fileObj.name).toLowerCase();
      if (ext === '.png') mime = 'image/png';
      else if (ext === '.jpg' || ext === '.jpeg') mime = 'image/jpeg';
    }
    const buffer = Buffer.from(dataStr, 'base64');
    if (buffer.length > 10 * 1024 * 1024) {
      console.warn('[Upload] File exceeds 10MB, skipping:', subfolder);
      return null;
    }
    return `data:${mime};base64,${dataStr}`;
  } catch (err) {
    console.error('[Upload Save Error]', err);
    return null;
  }
}

function serveStaticFile(res, filePath) {
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

// Serve a document from a data URL or remote URL
function serveDocument(res, dataUrl) {
  if (!dataUrl) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Document not found');
  }
  if (dataUrl.startsWith('data:')) {
    const match = dataUrl.match(/^data:([^;]+);base64,(.*)$/s);
    if (!match) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      return res.end('Invalid data URL');
    }
    const [, mime, b64] = match;
    const buffer = Buffer.from(b64, 'base64');
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': buffer.length,
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff'
    });
    return res.end(buffer);
  }
  if (/^https?:\/\//i.test(dataUrl)) {
    res.writeHead(302, { Location: dataUrl });
    return res.end();
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Document not found');
}

// ---------------------------------------------------------------------------
// Main request handler
// ---------------------------------------------------------------------------
const appHandler = async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400'
    });
    return res.end();
  }

  // Ensure DB schema + seeds exist (idempotent, runs once per instance)
  try {
    await db.ensureInitialized();
  } catch (e) {
    console.error('[DB Init Error]', e);
    return sendJson(res, 500, { success: false, error: 'Database initialization failed: ' + e.message });
  }

  const parsedUrl = url.parse(req.url, true);
  let pathname = parsedUrl.pathname || '/';

  // Defense-in-depth: reconstruct catch-all path if serverless platform left the template path intact
  if ((pathname === '/api/[...path]' || pathname === '/api' || pathname === '/') && parsedUrl.query && parsedUrl.query.path) {
    const subPath = Array.isArray(parsedUrl.query.path)
      ? parsedUrl.query.path.join('/')
      : String(parsedUrl.query.path);
    pathname = '/api/' + subPath.replace(/^\/+/, '');
  } else if (req.headers && req.headers['x-vercel-original-url'] && pathname === '/api/[...path]') {
    pathname = String(req.headers['x-vercel-original-url']).split('?')[0];
  }

  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }

  const method = req.method.toUpperCase();

  try {
    // ------- Config & health -------
    if (pathname === '/api/config' && method === 'GET')
      return sendJson(res, 200, { success: true, config: PORTAL_CONFIG });

    if (pathname === '/api/health' && method === 'GET')
      return sendJson(res, 200, {
        status: 'UP', timestamp: new Date().toISOString(),
        institute: 'SICHN Karachi', version: '3.0.0-PROD'
      });

    // ------- Submit application -------
    if (pathname === '/api/applications' && method === 'POST') {
      const data = await parseJsonBody(req);

      if (!data.full_name || !data.father_name || !data.cnic || !data.dob ||
          !data.gender || !data.mobile || !data.email)
        return sendJson(res, 400, { success: false, error: 'Section 1 incomplete: Full Name, Father Name, CNIC, DOB, Gender, Mobile, and Email are mandatory.' });

      const cleanCnic = (data.cnic || '').replace(/[^0-9]/g, '');
      if (cleanCnic.length !== 13)
        return sendJson(res, 400, { success: false, error: 'Invalid CNIC/B-Form number. Must be exactly 13 digits.' });

      if (!/^\S+@\S+\.\S+$/.test(data.email))
        return sendJson(res, 400, { success: false, error: 'Invalid email address provided.' });

      if (!data.qualification || !data.degree_name || !data.institute_name ||
          !data.institute_city || !data.year_admission || !data.year_completion ||
          !data.marks_cgpa || !data.is_enrolled)
        return sendJson(res, 400, { success: false, error: 'Section 2 incomplete: All academic fields are required.' });

      if (!data.category || !data.preferred_department || !data.preferred_location ||
          !data.preferred_duration || !data.preferred_start_date || !data.has_previous_internship)
        return sendJson(res, 400, { success: false, error: 'Section 3 incomplete: All internship fields are required.' });

      if (data.has_previous_internship === 'Yes' && (!data.previous_internship_details || !data.previous_internship_details.trim()))
        return sendJson(res, 400, { success: false, error: 'Please provide details of your previous internship.' });

      if (!data.why_join || data.why_join.trim().length < 20)
        return sendJson(res, 400, { success: false, error: 'Please provide a meaningful statement in "Why do you want to join SICHN?" (minimum 20 characters).' });

      if (!data.declaration_agreed || !data.digital_signature || !data.digital_signature.trim())
        return sendJson(res, 400, { success: false, error: 'Section 5 declaration must be confirmed and signed.' });

      const dup = await db.pool.query(
        "SELECT tracking_id, status FROM applications WHERE REPLACE(cnic, '-', '') = $1 AND status <> 'Rejected'",
        [cleanCnic]
      );
      if (dup.rowCount > 0) {
        const existing = dup.rows[0];
        return sendJson(res, 409, {
          success: false,
          error: `An active application already exists for CNIC ${data.cnic} with Tracking ID: ${existing.tracking_id} (Status: ${existing.status}).`
        });
      }

      const docs = data.documents || {};
      const doc_cnic      = saveBase64File('cnic',       docs.cnic);
      const doc_resume    = saveBase64File('resumes',    docs.resume);
      const doc_photo     = saveBase64File('photos',     docs.photo);
      const doc_enrollment= saveBase64File('enrollment', docs.enrollment);
      const doc_transcript= saveBase64File('transcripts',docs.transcript);
      const doc_experience= saveBase64File('experience', docs.experience);

      const clientIp = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '127.0.0.1';
      const userAgent = req.headers['user-agent'] || 'Unknown';

      const appRecord = await db.createApplication({
        ...data,
        cnic: data.cnic.trim(),
        doc_cnic, doc_resume, doc_photo, doc_enrollment, doc_transcript, doc_experience,
        ip_address: clientIp, user_agent: userAgent
      });

      return sendJson(res, 201, {
        success: true,
        message: 'Your internship application has been successfully submitted to the PGME Department.',
        tracking_id: appRecord.tracking_id,
        access_token: appRecord.access_token,
        application_id: appRecord.id
      });
    }

    // ------- Candidate tracking -------
    if (pathname === '/api/applications/track' && method === 'GET') {
      const trackingId = parsedUrl.query.tracking_id;
      const verification = parsedUrl.query.verification;
      if (!trackingId)
        return sendJson(res, 400, { success: false, error: 'Tracking ID is required.' });

      const app = await db.getApplicationByTracking(trackingId, verification);
      if (!app)
        return sendJson(res, 404, { success: false, error: 'No application found matching this Tracking ID and verification detail.' });

      const timeline = await db.getTimeline(app.id);

      return sendJson(res, 200, {
        success: true,
        application: {
          tracking_id: app.tracking_id,
          full_name: app.full_name,
          father_name: app.father_name,
          cnic_masked: app.cnic.substring(0, 5) + '*****' + app.cnic.substring(app.cnic.length - 2),
          email_masked: app.email.replace(/(.{2})(.*)(?=@)/, (_, a, b) => a + '*'.repeat(b.length)),
          qualification: app.qualification,
          degree_name: app.degree_name,
          institute_name: app.institute_name,
          category: app.category,
          preferred_department: app.preferred_department,
          preferred_location: app.preferred_location,
          preferred_duration: app.preferred_duration,
          preferred_start_date: app.preferred_start_date,
          status: app.status,
          reviewer_remarks: app.reviewer_remarks || 'Application is queued in the PGME candidate pool.',
          interview_date: app.interview_date,
          interview_venue: app.interview_venue,
          submitted_at: app.submitted_at,
          updated_at: app.updated_at,
          timeline
        }
      });
    }

    // ------- Document viewing (admin) -------
    if (pathname.startsWith('/api/documents/') && method === 'GET') {
      const currentAdmin = getAuthAdmin(req);
      if (!currentAdmin)
        return sendJson(res, 401, { success: false, error: 'Authentication required.' });

      // Path: /api/documents/<applicationId>/<docType>
      const parts = pathname.replace('/api/documents/', '').split('/').filter(Boolean);
      if (parts.length !== 2)
        return sendJson(res, 400, { success: false, error: 'Invalid document path. Use /api/documents/:id/:type' });

      const [idStr, docType] = parts;
      const allowed = ['cnic', 'resume', 'photo', 'enrollment', 'transcript', 'experience'];
      if (!allowed.includes(docType))
        return sendJson(res, 400, { success: false, error: 'Invalid document type.' });

      const app = await db.getApplicationById(parseInt(idStr, 10));
      if (!app) return sendJson(res, 404, { success: false, error: 'Application not found.' });

      const col = `doc_${docType}`;
      return serveDocument(res, app[col]);
    }

    // ------- Auth -------
    if (pathname === '/api/auth/login' && method === 'POST') {
      const { username, password } = await parseJsonBody(req);
      if (!username || !password)
        return sendJson(res, 400, { success: false, error: 'Username/Email and password are required.' });

      const admin = await db.findAdminByEmailOrUsername(username.trim());
      if (!admin)
        return sendJson(res, 401, { success: false, error: 'Invalid credentials. Access restricted to PGME staff.' });

      if (!db.verifyPassword(password, admin.password_hash, admin.salt))
        return sendJson(res, 401, { success: false, error: 'Invalid credentials. Access restricted to PGME staff.' });

      const token = db.generateToken({
        id: admin.id, username: admin.username, email: admin.email,
        full_name: admin.full_name, role: admin.role, department: admin.department
      });

      return sendJson(res, 200, {
        success: true, token,
        admin: {
          id: admin.id, username: admin.username, email: admin.email,
          full_name: admin.full_name, role: admin.role, department: admin.department
        }
      });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const admin = getAuthAdmin(req);
      if (!admin) return sendJson(res, 401, { success: false, error: 'Unauthorized session.' });
      return sendJson(res, 200, { success: true, admin });
    }

    // ------- Admin endpoints -------
    if (pathname.startsWith('/api/admin/')) {
      const currentAdmin = getAuthAdmin(req);
      if (!currentAdmin)
        return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in to PGME portal.' });

      if (pathname === '/api/admin/stats' && method === 'GET')
        return sendJson(res, 200, { success: true, stats: await db.getStats() });

      if (pathname === '/api/admin/applications' && method === 'GET') {
        const q = parsedUrl.query;
        const page = Math.max(1, parseInt(q.page || '1', 10));
        const limit = Math.min(100, Math.max(10, parseInt(q.limit || '20', 10)));
        const filters = {
          search: q.search || '', status: q.status || '',
          category: q.category || '', department: q.department || '',
          location: q.location || '', limit, offset: (page - 1) * limit
        };
        const [list, total] = await Promise.all([
          db.listApplications(filters),
          db.countApplications(filters)
        ]);
        return sendJson(res, 200, {
          success: true, page, limit, total,
          totalPages: Math.ceil(total / limit),
          applications: list
        });
      }

      const appMatch = pathname.match(/^\/api\/admin\/applications\/(\d+)$/);
      if (appMatch && method === 'GET') {
        const id = parseInt(appMatch[1], 10);
        const app = await db.getApplicationDossierById(id);
        if (!app) return sendJson(res, 404, { success: false, error: 'Application not found.' });
        const [notes, timeline] = await Promise.all([db.getNotes(id), db.getTimeline(id)]);
        return sendJson(res, 200, { success: true, application: app, notes, timeline });
      }

      const statusMatch = pathname.match(/^\/api\/admin\/applications\/(\d+)\/status$/);
      if (statusMatch && method === 'PATCH') {
        const id = parseInt(statusMatch[1], 10);
        const existing = await db.getApplicationDossierById(id);
        if (!existing) return sendJson(res, 404, { success: false, error: 'Application not found.' });
        const body = await parseJsonBody(req);
        if (!body.status)
          return sendJson(res, 400, { success: false, error: 'Status is required.' });
        await db.updateStatus(id, {
          status: body.status,
          reviewer_remarks: body.reviewer_remarks,
          interview_date: body.interview_date,
          interview_venue: body.interview_venue,
          admin_name: currentAdmin.full_name
        });
        return sendJson(res, 200, { success: true, message: `Application status updated to "${body.status}".` });
      }

      const scoreMatch = pathname.match(/^\/api\/admin\/applications\/(\d+)\/score$/);
      if (scoreMatch && method === 'POST') {
        const id = parseInt(scoreMatch[1], 10);
        const existing = await db.getApplicationDossierById(id);
        if (!existing) return sendJson(res, 404, { success: false, error: 'Application not found.' });
        const body = await parseJsonBody(req);
        const academic = Math.max(0, Math.min(30, parseInt(body.score_academic || 0, 10) || 0));
        const experience = Math.max(0, Math.min(20, parseInt(body.score_experience || 0, 10) || 0));
        const sop = Math.max(0, Math.min(20, parseInt(body.score_sop || 0, 10) || 0));
        const total = academic + experience + sop;
        await db.updateScore(id, {
          score_academic: academic, score_experience: experience, score_sop: sop,
          total, admin_name: currentAdmin.full_name
        });
        return sendJson(res, 200, { success: true, message: 'Review rubric scores saved.', score_total: total });
      }

      const noteMatch = pathname.match(/^\/api\/admin\/applications\/(\d+)\/notes$/);
      if (noteMatch && method === 'POST') {
        const id = parseInt(noteMatch[1], 10);
        const existing = await db.getApplicationDossierById(id);
        if (!existing) return sendJson(res, 404, { success: false, error: 'Application not found.' });
        const body = await parseJsonBody(req);
        if (!body.note || !body.note.trim())
          return sendJson(res, 400, { success: false, error: 'Note text cannot be empty.' });
        await db.addNote(id, currentAdmin.full_name, body.note.trim());
        return sendJson(res, 201, { success: true, message: 'Committee note added.' });
      }

      if (pathname === '/api/admin/export' && method === 'GET') {
        const list = await db.listApplications({ limit: 10000, offset: 0 });
        const headers = [
          'Tracking ID','Full Name',"Father's Name",'CNIC','Mobile','Email',
          'Qualification','Degree','Institute','City','CGPA / Marks','Category',
          'Preferred Department','Preferred Location','Duration','Start Date',
          'Status','Score Total','Submission Date'
        ];
        const csvRows = [headers.join(',')];
        for (const a of list) {
          csvRows.push([
            `"${a.tracking_id}"`, `"${(a.full_name||'').replace(/"/g,'""')}"`,
            `"${(a.father_name||'').replace(/"/g,'""')}"`, `"${a.cnic}"`,
            `"${a.mobile}"`, `"${a.email}"`, `"${a.qualification}"`,
            `"${(a.degree_name||'').replace(/"/g,'""')}"`,
            `"${(a.institute_name||'').replace(/"/g,'""')}"`, `"${a.institute_city}"`,
            `"${a.marks_cgpa||''}"`, `"${a.category}"`,
            `"${(a.preferred_department||'').replace(/"/g,'""')}"`,
            `"${(a.preferred_location||'').replace(/"/g,'""')}"`,
            `"${a.preferred_duration}"`, `"${a.preferred_start_date}"`,
            `"${a.status}"`, a.score_total || 0, `"${a.submitted_at}"`
          ].join(','));
        }
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="SICHN_Internship_Applications_${Date.now()}.csv"`
        });
        return res.end('\uFEFF' + csvRows.join('\r\n'));
      }
    }

    // ------- Unknown API routes must return JSON 404 (never fall back to index.html) -------
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return sendJson(res, 404, { success: false, error: `API endpoint not found: ${method} ${pathname}` });
    }

    // ------- Static files -------
    let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('403 Forbidden');
    }
    if (!fs.existsSync(filePath)) {
      if (fs.existsSync(filePath + '.html')) filePath += '.html';
      else filePath = path.join(PUBLIC_DIR, 'index.html');
    }
    serveStaticFile(res, filePath);
  } catch (error) {
    console.error('[Server Error]', error);
    sendJson(res, 500, { success: false, error: 'Internal Server Error: ' + error.message });
  }
};

// ---------------------------------------------------------------------------
// Local dev server (only when run directly — not on Vercel/Netlify)
// ---------------------------------------------------------------------------
let server = null;
if (require.main === module && !process.env.VERCEL && !process.env.NETLIFY) {
  server = http.createServer(appHandler);
  server.listen(PORT, () => {
    console.log(`========================================================`);
    console.log(`  SICHN ONLINE INTERNSHIP APPLICATION PORTAL`);
    console.log(`  Local: http://localhost:${PORT}`);
    console.log(`  Admin: http://localhost:${PORT}/admin.html`);
    console.log(`========================================================`);
  });
}

module.exports = { appHandler, PORTAL_CONFIG };