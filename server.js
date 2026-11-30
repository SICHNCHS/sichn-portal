const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const crypto = require('node:crypto');
const db = require('./db.js');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOADS_DIR = db.UPLOADS_DIR;

// Ensure subfolders exist in uploads
['cnic', 'resumes', 'photos', 'transcripts', 'enrollment', 'experience'].forEach(folder => {
  const p = path.join(UPLOADS_DIR, folder);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
});

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf'
};

// Institutional Configuration Data for SICHN
const PORTAL_CONFIG = {
  institute_name: 'Sindh Institute of Child Health & Neonatology (SICHN)',
  department: 'Postgraduate Medical Education (PGME) Department',
  academic_session: 'Winter/Spring Internship 2026',
  categories: [
    'Medical Students',
    'Nursing Students',
    'Allied Health Sciences',
    'Research Interns',
    'Administrative Interns',
    'Biomedical Engineering & IT',
    'Other'
  ],
  departments_by_category: {
    'Medical Students': [
      'Neonatal Intensive Care Unit (NICU)',
      'Pediatric Intensive Care Unit (PICU)',
      'Pediatric Emergency Medicine (PEM)',
      'General Pediatric Medicine',
      'Pediatric Cardiology & Echocardiography',
      'Pediatric Surgery',
      'Pediatric Nephrology & Dialysis',
      'Neonatal Transport & Resuscitation',
      'Infection Control & Antimicrobial Stewardship'
    ],
    'Nursing Students': [
      'Neonatal ICU Nursing Care',
      'Pediatric ICU & High Dependency Unit (HDU)',
      'Pediatric Emergency Triage & Resuscitation',
      'General Pediatric Ward Nursing',
      'Operation Theater & Surgical Nursing',
      'Infection Prevention & Quality Control'
    ],
    'Allied Health Sciences': [
      'Clinical Pathology & Hematology Lab',
      'Microbiology & Molecular Diagnostics',
      'Diagnostic Pediatric Radiology (X-Ray, Ultrasound, CT)',
      'Clinical Pharmacy & Pharmacovigilance',
      'Doctor of Physical Therapy (Pediatric Rehab)',
      'Respiratory Therapy & Mechanical Ventilation',
      'Operation Theater & Anesthesia Technology'
    ],
    'Research Interns': [
      'Clinical Epidemiology & Neonatal Registry',
      'Child Health Public Health Surveillance',
      'Neonatal Sepsis & Clinical Trials',
      'Health Data Analytics & Biostatistics'
    ],
    'Administrative Interns': [
      'Hospital Administration & Operations',
      'Healthcare Quality & Patient Safety',
      'Hospital Information Management (HIMS / IT)',
      'Human Resources & Talent Management',
      'Public Relations & Patient Welfare',
      'Finance, Billing & Procurement'
    ],
    'Biomedical Engineering & IT': [
      'Biomedical Equipment Maintenance & Calibration',
      'Telemedicine & Remote NICU Monitoring',
      'Software Engineering & Hospital Systems (EHR)',
      'Network Infrastructure & Cyber Security'
    ],
    'Other': [
      'Clinical Nutrition & Dietetics',
      'Medical Social Work',
      'Other Special Request'
    ]
  },
  locations: [
    { id: 'karachi_main', name: 'SICHN Karachi (Main Campus - Korangi)', address: 'Plot 39/1, Sector 23, Korangi Industrial Area, Karachi' },
    { id: 'sukkur', name: 'SICHN Sukkur Campus', address: 'Near Civil Hospital, Sukkur' },
    { id: 'larkana', name: 'SICHN Larkana Pediatric Center', address: 'VIP Road, Larkana' },
    { id: 'hyderabad_tele', name: 'SICHN Hyderabad Telemedicine & Outreach Hub', address: 'Qasimabad, Hyderabad' }
  ],
  durations: [
    '1 Month',
    '2 Months',
    '3 Months',
    '6 Months',
    'Elective / Customized'
  ],
  qualifications: [
    'Matriculation',
    'Intermediate',
    'Diploma',
    "Bachelor's Degree",
    "Master's Degree",
    'MPhil / MS',
    'PhD',
    'Other'
  ],
  popular_universities: [
    'Dow University of Health Sciences (DUHS), Karachi',
    'Jinnah Sindh Medical University (JSMU), Karachi',
    'Aga Khan University (AKU), Karachi',
    'Liaquat University of Medical & Health Sciences (LUMHS), Jamshoro',
    'Shaheed Mohtarma Benazir Bhutto Medical University (SMBBMU), Larkana',
    'Peoples University of Medical & Health Sciences (PUMHSW), Nawabshah',
    'University of Karachi (UoK), Karachi',
    'NED University of Engineering & Technology, Karachi',
    'Ziauddin University, Karachi',
    'Hamdard University, Karachi',
    'Baqai Medical University, Karachi',
    'Sindh Institute of Medical Sciences (SIUT), Karachi',
    'Isra University, Hyderabad',
    'King Edward Medical University (KEMU), Lahore',
    'Rawalpindi Medical University (RMU), Rawalpindi',
    'Other / Out of Province / International'
  ]
};

// Helper: send JSON response
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

// Helper: parse JSON body (handles both standalone Node streams and serverless pre-parsed req.body)
function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    // If running in Vercel or other serverless environment where req.body is already parsed
    if (req.body !== undefined && req.body !== null) {
      if (typeof req.body === 'object') {
        return resolve(req.body);
      }
      if (typeof req.body === 'string') {
        try {
          return resolve(req.body.trim() ? JSON.parse(req.body) : {});
        } catch (e) {
          return reject(new Error('Invalid JSON: ' + e.message));
        }
      }
    }

    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 25 * 1024 * 1024) {
        reject(new Error('Payload too large. Maximum 25MB allowed.'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try {
        const json = JSON.parse(body);
        resolve(json);
      } catch (err) {
        reject(new Error('Invalid JSON: ' + err.message));
      }
    });
    req.on('error', err => reject(err));
  });
}

// Helper: Extract Admin Auth from Header
function getAuthAdmin(req) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.substring(7).trim();
  return db.verifyToken(token);
}

// Helper: Save Base64 Document Safely
function saveBase64File(subfolder, fileObj, prefix = 'doc') {
  if (!fileObj || !fileObj.data) return null;
  try {
    let dataStr = fileObj.data;
    let ext = '.pdf';
    if (dataStr.includes(';base64,')) {
      const parts = dataStr.split(';base64,');
      if (parts[0].includes('image/png')) ext = '.png';
      else if (parts[0].includes('image/jpeg') || parts[0].includes('image/jpg')) ext = '.jpg';
      else if (parts[0].includes('application/pdf')) ext = '.pdf';
      dataStr = parts[1];
    } else if (fileObj.name) {
      const parsedExt = path.extname(fileObj.name).toLowerCase();
      if (['.pdf', '.png', '.jpg', '.jpeg'].includes(parsedExt)) {
        ext = parsedExt;
      }
    }

    const buffer = Buffer.from(dataStr, 'base64');
    // Enforce 10MB individual limit
    if (buffer.length > 10 * 1024 * 1024) return null;

    const safeFilename = `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    const targetPath = path.join(UPLOADS_DIR, subfolder, safeFilename);
    fs.writeFileSync(targetPath, buffer);
    return `${subfolder}/${safeFilename}`;
  } catch (err) {
    console.error('[Upload Save Error]', err);
    return null;
  }
}

// Serve Static Files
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

// HTTP Server Request Handler
const appHandler = async (req, res) => {
  // CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400'
    });
    res.end();
    return;
  }

  const parsedUrl = url.parse(req.url, true);
  let pathname = parsedUrl.pathname || '/';

  // Normalize Vercel / serverless path if rewritten
  if (req.headers && req.headers['x-matched-path']) {
    pathname = req.headers['x-matched-path'].split('?')[0];
  } else if (parsedUrl.query && parsedUrl.query.path) {
    const subPath = Array.isArray(parsedUrl.query.path)
      ? parsedUrl.query.path.join('/')
      : parsedUrl.query.path;
    pathname = '/api/' + subPath;
  }

  // Normalize trailing slashes
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }

  const method = req.method.toUpperCase();

  try {
    // -------------------------------------------------------------
    // API: System Configuration & Options
    // -------------------------------------------------------------
    if (pathname === '/api/config' && method === 'GET') {
      return sendJson(res, 200, { success: true, config: PORTAL_CONFIG });
    }

    // API: Health Check
    if (pathname === '/api/health' && method === 'GET') {
      return sendJson(res, 200, {
        status: 'UP',
        timestamp: new Date().toISOString(),
        institute: 'SICHN Karachi',
        version: '2.0.0-PROD'
      });
    }

    // -------------------------------------------------------------
    // API: Candidate Application Submission (All 6 sections)
    // -------------------------------------------------------------
    if (pathname === '/api/applications' && method === 'POST') {
      const data = await parseJsonBody(req);

      // Section 1: Validation
      if (!data.full_name || !data.father_name || !data.cnic || !data.dob || !data.gender || !data.mobile || !data.email) {
        return sendJson(res, 400, {
          success: false,
          error: 'Section 1 incomplete: Full Name, Father Name, CNIC, DOB, Gender, Mobile, and Email are mandatory.'
        });
      }

      // CNIC Validation: 13 digits (with or without dashes)
      const cleanCnic = data.cnic.replace(/[^0-9]/g, '');
      if (cleanCnic.length !== 13) {
        return sendJson(res, 400, {
          success: false,
          error: 'Invalid CNIC/B-Form number. Must be exactly 13 digits (e.g., 42101-1234567-1).'
        });
      }

      // Email Validation
      if (!/^\S+@\S+\.\S+$/.test(data.email)) {
        return sendJson(res, 400, {
          success: false,
          error: 'Invalid email address provided.'
        });
      }

      // Section 2: Academic Validation
      if (!data.qualification || !data.degree_name || !data.institute_name || !data.institute_city || !data.year_admission || !data.year_completion || !data.marks_cgpa || !data.is_enrolled) {
        return sendJson(res, 400, {
          success: false,
          error: 'Section 2 incomplete: All academic fields including degree, university, years, and CGPA/marks are required.'
        });
      }

      // Section 3: Internship Details Validation
      if (!data.category || !data.preferred_department || !data.preferred_location || !data.preferred_duration || !data.preferred_start_date || !data.has_previous_internship) {
        return sendJson(res, 400, {
          success: false,
          error: 'Section 3 incomplete: Category, Preferred Department, Location, Duration, Starting Date, and Previous Internship status are required.'
        });
      }

      if (data.has_previous_internship === 'Yes' && (!data.previous_internship_details || !data.previous_internship_details.trim())) {
        return sendJson(res, 400, {
          success: false,
          error: 'Please provide details of your previous internship.'
        });
      }

      if (!data.why_join || data.why_join.trim().length < 20) {
        return sendJson(res, 400, {
          success: false,
          error: 'Please provide a meaningful statement in "Why do you want to join SICHN?" (minimum 20 characters).'
        });
      }

      // Section 5: Declaration Validation
      if (!data.declaration_agreed || !data.digital_signature || !data.digital_signature.trim()) {
        return sendJson(res, 400, {
          success: false,
          error: 'Section 5 declaration must be confirmed and electronically signed before submission.'
        });
      }

      // Check for duplicate pending application for this CNIC in current batch
      const existing = db.db.prepare("SELECT tracking_id, status FROM applications WHERE REPLACE(cnic, '-', '') = ? AND status NOT IN ('Rejected')").get(cleanCnic);
      if (existing) {
        return sendJson(res, 409, {
          success: false,
          error: `An active internship application already exists for CNIC ${data.cnic} with Tracking ID: ${existing.tracking_id} (Status: ${existing.status}). Candidates can only have one active application per cycle.`
        });
      }

      // Handle File Uploads (Base64 objects)
      const docs = data.documents || {};
      const doc_cnic = saveBase64File('cnic', docs.cnic, 'cnic');
      const doc_resume = saveBase64File('resumes', docs.resume, 'resume');
      const doc_photo = saveBase64File('photos', docs.photo, 'photo');
      const doc_enrollment = saveBase64File('enrollment', docs.enrollment, 'enrollment');
      const doc_transcript = saveBase64File('transcripts', docs.transcript, 'transcript');
      const doc_experience = saveBase64File('experience', docs.experience, 'experience');

      const clientIp = (req.headers && req.headers['x-forwarded-for']) || (req.socket && req.socket.remoteAddress) || '127.0.0.1';
      const userAgent = (req.headers && req.headers['user-agent']) || 'Unknown';

      const appRecord = db.createApplication({
        ...data,
        cnic: data.cnic.trim(),
        doc_cnic,
        doc_resume,
        doc_photo,
        doc_enrollment,
        doc_transcript,
        doc_experience,
        ip_address: clientIp,
        user_agent: userAgent
      });

      return sendJson(res, 201, {
        success: true,
        message: 'Your internship application has been successfully submitted to the PGME Department.',
        tracking_id: appRecord.tracking_id,
        access_token: appRecord.access_token,
        application_id: appRecord.id
      });
    }

    // -------------------------------------------------------------
    // API: Candidate Status Tracking
    // -------------------------------------------------------------
    if (pathname === '/api/applications/track' && method === 'GET') {
      const trackingId = parsedUrl.query.tracking_id;
      const cnicOrMobile = parsedUrl.query.verification;

      if (!trackingId) {
        return sendJson(res, 400, { success: false, error: 'Tracking ID is required.' });
      }

      const app = db.getApplicationByTracking(trackingId, cnicOrMobile);
      if (!app) {
        return sendJson(res, 404, {
          success: false,
          error: 'No application found matching this Tracking ID and verification detail. Please check the spelling or CNIC.'
        });
      }

      const timeline = db.getTimeline(app.id);

      // Return sanitized object safe for public applicant view
      return sendJson(res, 200, {
        success: true,
        application: {
          tracking_id: app.tracking_id,
          full_name: app.full_name,
          father_name: app.father_name,
          cnic_masked: app.cnic.substring(0, 5) + '*****' + app.cnic.substring(app.cnic.length - 2),
          email_masked: app.email.replace(/(.{2})(.*)(?=@)/, (gp1, gp2, gp3) => gp2 + '*'.repeat(gp3.length)),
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
          timeline: timeline
        }
      });
    }

    // -------------------------------------------------------------
    // API: Document Viewer / Download (Protected)
    // -------------------------------------------------------------
    if (pathname.startsWith('/api/documents/') && method === 'GET') {
      const docPath = pathname.replace('/api/documents/', '');
      const safePath = path.normalize(docPath).replace(/^(\.\.[\/\\])+/, '');
      let fullPath = path.join(UPLOADS_DIR, safePath);
      if (!fs.existsSync(fullPath)) {
        const fallbackPath = path.join(__dirname, 'uploads', safePath);
        if (fs.existsSync(fallbackPath)) {
          fullPath = fallbackPath;
        } else {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('File not found');
          return;
        }
      }

      return serveStaticFile(res, fullPath);
    }

    // -------------------------------------------------------------
    // API: PGME Admin Authentication
    // -------------------------------------------------------------
    if (pathname === '/api/auth/login' && method === 'POST') {
      const { username, password } = await parseJsonBody(req);
      if (!username || !password) {
        return sendJson(res, 400, { success: false, error: 'Username/Email and password are required.' });
      }

      const admin = db.findAdminByEmailOrUsername(username.trim());
      if (!admin) {
        return sendJson(res, 401, { success: false, error: 'Invalid credentials. Access restricted to PGME staff.' });
      }

      const valid = db.verifyPassword(password, admin.password_hash, admin.salt);
      if (!valid) {
        return sendJson(res, 401, { success: false, error: 'Invalid credentials. Access restricted to PGME staff.' });
      }

      const token = db.generateToken({
        id: admin.id,
        username: admin.username,
        email: admin.email,
        full_name: admin.full_name,
        role: admin.role,
        department: admin.department
      });

      return sendJson(res, 200, {
        success: true,
        token,
        admin: {
          id: admin.id,
          username: admin.username,
          email: admin.email,
          full_name: admin.full_name,
          role: admin.role,
          department: admin.department
        }
      });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const admin = getAuthAdmin(req);
      if (!admin) {
        return sendJson(res, 401, { success: false, error: 'Unauthorized session.' });
      }
      return sendJson(res, 200, { success: true, admin });
    }

    // -------------------------------------------------------------
    // API: PGME Admin Endpoints (Require Valid Session)
    // -------------------------------------------------------------
    if (pathname.startsWith('/api/admin/')) {
      const currentAdmin = getAuthAdmin(req);
      if (!currentAdmin) {
        return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in to PGME portal.' });
      }

      // GET /api/admin/stats
      if (pathname === '/api/admin/stats' && method === 'GET') {
        const stats = db.getStats();
        return sendJson(res, 200, { success: true, stats });
      }

      // GET /api/admin/applications
      if (pathname === '/api/admin/applications' && method === 'GET') {
        const query = parsedUrl.query;
        const page = Math.max(1, parseInt(query.page || '1', 10));
        const limit = Math.min(100, Math.max(10, parseInt(query.limit || '20', 10)));
        const offset = (page - 1) * limit;

        const filters = {
          search: query.search || '',
          status: query.status || '',
          category: query.category || '',
          department: query.department || '',
          location: query.location || '',
          limit,
          offset
        };

        const list = db.listApplications(filters);
        const total = db.countApplications(filters);

        return sendJson(res, 200, {
          success: true,
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          applications: list
        });
      }

      // GET /api/admin/applications/:id
      const appMatch = pathname.match(/^\/api\/admin\/applications\/(\d+)$/);
      if (appMatch && method === 'GET') {
        const id = parseInt(appMatch[1], 10);
        const app = db.getApplicationById(id);
        if (!app) return sendJson(res, 404, { success: false, error: 'Application not found.' });

        const notes = db.getNotes(id);
        const timeline = db.getTimeline(id);

        return sendJson(res, 200, {
          success: true,
          application: app,
          notes,
          timeline
        });
      }

      // PATCH /api/admin/applications/:id/status
      const statusMatch = pathname.match(/^\/api\/admin\/applications\/(\d+)\/status$/);
      if (statusMatch && method === 'PATCH') {
        const id = parseInt(statusMatch[1], 10);
        const body = await parseJsonBody(req);
        if (!body.status) {
          return sendJson(res, 400, { success: false, error: 'Status is required.' });
        }

        db.updateStatus(id, {
          status: body.status,
          reviewer_remarks: body.reviewer_remarks,
          interview_date: body.interview_date,
          interview_venue: body.interview_venue,
          admin_name: currentAdmin.full_name
        });

        return sendJson(res, 200, { success: true, message: `Application status updated to "${body.status}".` });
      }

      // POST /api/admin/applications/:id/score
      const scoreMatch = pathname.match(/^\/api\/admin\/applications\/(\d+)\/score$/);
      if (scoreMatch && method === 'POST') {
        const id = parseInt(scoreMatch[1], 10);
        const body = await parseJsonBody(req);
        const academic = parseInt(body.score_academic || 0, 10);
        const experience = parseInt(body.score_experience || 0, 10);
        const sop = parseInt(body.score_sop || 0, 10);
        const total = academic + experience + sop;

        db.updateScore(id, {
          score_academic: academic,
          score_experience: experience,
          score_sop: sop,
          total,
          admin_name: currentAdmin.full_name
        });

        return sendJson(res, 200, { success: true, message: 'Review rubric scores saved.', score_total: total });
      }

      // POST /api/admin/applications/:id/notes
      const noteMatch = pathname.match(/^\/api\/admin\/applications\/(\d+)\/notes$/);
      if (noteMatch && method === 'POST') {
        const id = parseInt(noteMatch[1], 10);
        const body = await parseJsonBody(req);
        if (!body.note || !body.note.trim()) {
          return sendJson(res, 400, { success: false, error: 'Note text cannot be empty.' });
        }

        db.addNote(id, currentAdmin.full_name, body.note.trim());
        return sendJson(res, 201, { success: true, message: 'Committee note added.' });
      }

      // GET /api/admin/export - CSV Export
      if (pathname === '/api/admin/export' && method === 'GET') {
        const list = db.listApplications({ limit: 10000, offset: 0 });
        const headers = [
          'Tracking ID',
          'Full Name',
          "Father's Name",
          'CNIC',
          'Mobile',
          'Email',
          'Qualification',
          'Degree',
          'Institute',
          'City',
          'CGPA / Marks',
          'Category',
          'Preferred Department',
          'Preferred Location',
          'Duration',
          'Start Date',
          'Status',
          'Score Total',
          'Submission Date'
        ];

        const csvRows = [headers.join(',')];
        for (const app of list) {
          const row = [
            `"${app.tracking_id}"`,
            `"${(app.full_name || '').replace(/"/g, '""')}"`,
            `"${(app.father_name || '').replace(/"/g, '""')}"`,
            `"${app.cnic}"`,
            `"${app.mobile}"`,
            `"${app.email}"`,
            `"${app.qualification}"`,
            `"${(app.degree_name || '').replace(/"/g, '""')}"`,
            `"${(app.institute_name || '').replace(/"/g, '""')}"`,
            `"${app.institute_city}"`,
            `"${app.marks_cgpa}"`,
            `"${app.category}"`,
            `"${(app.preferred_department || '').replace(/"/g, '""')}"`,
            `"${(app.preferred_location || '').replace(/"/g, '""')}"`,
            `"${app.preferred_duration}"`,
            `"${app.preferred_start_date}"`,
            `"${app.status}"`,
            app.score_total || 0,
            `"${app.submitted_at}"`
          ];
          csvRows.push(row.join(','));
        }

        const csvContent = '\uFEFF' + csvRows.join('\r\n'); // BOM for Excel UTF-8
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="SICHN_Internship_Applications_${Date.now()}.csv"`
        });
        res.end(csvContent);
        return;
      }
    }

    // -------------------------------------------------------------
    // Static Web Pages & Assets
    // -------------------------------------------------------------
    let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
    
    // Security check: prevent directory traversal
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('403 Forbidden');
      return;
    }

    // If file doesn't exist directly, check if adding .html helps (e.g. /admin -> /admin.html)
    if (!fs.existsSync(filePath)) {
      if (fs.existsSync(filePath + '.html')) {
        filePath = filePath + '.html';
      } else {
        // Fallback to index.html for SPA sub-routes
        filePath = path.join(PUBLIC_DIR, 'index.html');
      }
    }

    serveStaticFile(res, filePath);

  } catch (error) {
    console.error('[Server Error]', error);
    sendJson(res, 500, {
      success: false,
      error: 'Internal Server Error: ' + error.message
    });
  }
};

const server = http.createServer(appHandler);

if (require.main === module && !process.env.VERCEL && !process.env.NETLIFY) {
  server.listen(PORT, () => {
    console.log(`========================================================`);
    console.log(`  SICHN ONLINE INTERNSHIP APPLICATION PORTAL`);
    console.log(`  Sindh Institute of Child Health & Neonatology`);
    console.log(`  PGME Department - Production System`);
    console.log(`========================================================`);
    console.log(`  Local Server: http://localhost:${PORT}`);
    console.log(`  Candidate Portal: http://localhost:${PORT}`);
    console.log(`  Status Tracker:   http://localhost:${PORT}#track`);
    console.log(`  PGME Admin:       http://localhost:${PORT}/admin.html`);
    console.log(`  Default Admin:    pgme.admin@sichn.gov.pk / SichnAdmin2026!`);
    console.log(`========================================================`);
  });
}

module.exports = { appHandler, server, PORTAL_CONFIG };
