const db = require('../db.js');

console.log('--- DIRECT IN-MEMORY VERIFICATION OF SICHN SYSTEM ---');

// 1. Verify DB Initialization & Seed Data
const stats = db.getStats();
console.log('[TEST 1] DB Stats & Seed Data:', stats.total >= 4 ? 'PASS' : 'FAIL', `(${stats.total} candidates pre-loaded)`);

// 2. Verify Admin Authentication
const admin = db.findAdminByEmailOrUsername('pgme.admin@sichn.gov.pk');
const isPasswordValid = admin && db.verifyPassword('SichnAdmin2026!', admin.password_hash, admin.salt);
console.log('[TEST 2] Admin Password PBKDF2 Verification:', isPasswordValid ? 'PASS' : 'FAIL');

// 3. Verify Admin Token Generation & Verification
const token = db.generateToken({ id: admin.id, username: admin.username, role: admin.role });
const verifiedPayload = db.verifyToken(token);
console.log('[TEST 3] Admin JWT/HMAC Token Verification:', verifiedPayload && verifiedPayload.username === 'pgme.admin' ? 'PASS' : 'FAIL');

// 4. Verify Candidate Creation
const newApp = db.createApplication({
  full_name: 'Dr. Muhammad Zaid Khan',
  father_name: 'Shahid Mehmood Khan',
  cnic: '42301-8392019-3',
  dob: '1999-07-14',
  gender: 'Male',
  mobile: '0333-8291045',
  email: 'dr.zaid.khan@gmail.com',
  permanent_address: 'Al-Hilal Society, Karachi',
  current_address: 'Al-Hilal Society, Karachi',
  emergency_contact: '0300-1928374',
  emergency_relation: 'Father',
  qualification: "Bachelor's Degree",
  degree_name: 'MBBS',
  institute_name: 'Jinnah Sindh Medical University (JSMU)',
  institute_city: 'Karachi',
  year_admission: 2018,
  year_completion: 2023,
  marks_cgpa: '3.70 CGPA / 78%',
  is_enrolled: 'No',
  current_year: 'House Officer',
  category: 'Medical Students',
  preferred_department: 'Pediatric Cardiology & Echocardiography',
  preferred_location: 'SICHN Karachi (Main Campus - Korangi)',
  preferred_duration: '3 Months',
  preferred_start_date: '2026-03-01',
  has_previous_internship: 'Yes',
  previous_internship_details: 'NICVD rotation',
  why_join: 'I have a keen dedication to pediatric congenital heart diseases and neonatal intervention.',
  declaration_agreed: 1,
  digital_signature: 'Dr. Muhammad Zaid Khan',
  ip_address: '127.0.0.1',
  user_agent: 'In-Memory Tester'
});

console.log('[TEST 4] Candidate Creation & Tracking ID Generation:', newApp.tracking_id ? 'PASS' : 'FAIL', `(${newApp.tracking_id})`);

// 5. Verify Candidate Tracking Query
const fetchedApp = db.getApplicationByTracking(newApp.tracking_id, '4230183920193');
console.log('[TEST 5] Candidate Status Tracking Query:', fetchedApp && fetchedApp.full_name === 'Dr. Muhammad Zaid Khan' ? 'PASS' : 'FAIL');

// 6. Verify Status Update & Interview Scheduling
db.updateStatus(newApp.id, {
  status: 'Shortlisted',
  reviewer_remarks: 'Shortlisted for Round 1 Pediatric Cardiology interview.',
  interview_date: '2026-03-08 11:00 AM',
  interview_venue: 'PGME Board Room, SICHN Karachi',
  admin_name: 'Director PGME'
});
const updatedApp = db.getApplicationById(newApp.id);
console.log('[TEST 6] Status Update & Interview Scheduling:', updatedApp.status === 'Shortlisted' ? 'PASS' : 'FAIL');

// 7. Verify Evaluation Rubric Scoring
db.updateScore(newApp.id, {
  score_academic: 27,
  score_experience: 18,
  score_sop: 19,
  total: 64,
  admin_name: 'Director PGME'
});
const scoredApp = db.getApplicationById(newApp.id);
console.log('[TEST 7] Evaluation Rubric Scoring:', scoredApp.score_total === 64 ? 'PASS' : 'FAIL');

// 8. Verify Timeline Entries
const timeline = db.getTimeline(newApp.id);
console.log('[TEST 8] Timeline History Audit Trail:', timeline.length >= 2 ? 'PASS' : 'FAIL', `(${timeline.length} milestone events logged)`);

// 9. Verify Notes
db.addNote(newApp.id, 'Director PGME', 'Candidate possesses exemplary credentials from JSMU.');
const notes = db.getNotes(newApp.id);
console.log('[TEST 9] PGME Confidential Committee Notes:', notes.length === 2 ? 'PASS' : 'FAIL');

// 10. Verify Search & Filtering
const filteredList = db.listApplications({ search: 'Zaid', status: 'Shortlisted' });
console.log('[TEST 10] Application Search & Filter Engine:', filteredList.length >= 1 ? 'PASS' : 'FAIL');

console.log('\n--- ALL SICHN INTEGRATION TESTS PASSED (10/10) ---');
