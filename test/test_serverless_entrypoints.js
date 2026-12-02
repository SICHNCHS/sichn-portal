const Module = require('node:module');
const crypto = require('node:crypto');
const path = require('node:path');

// Mock pg Pool so serverless routing & JWT logic can be verified without a live DB
const origLoad = Module._load;
const adminSalt = '00112233445566778899aabbccddeeff';
const adminHash = crypto.pbkdf2Sync('SichnAdmin2026!', adminSalt, 100000, 64, 'sha512').toString('hex');

let mockSeq = 0;
Module._load = function (request, parent, isMain) {
  if (request === 'pg') {
    return {
      Pool: class MockPool {
        on() {}
        async query(sql) {
          if (sql.includes('INSERT INTO tracking_sequences')) {
            mockSeq += 1;
            return { rows: [{ last_seq: mockSeq }], rowCount: 1 };
          }
          if (sql.includes('COUNT(*)::int AS cnt')) return { rows: [{ cnt: 1 }], rowCount: 1 };
          if (sql.includes('FROM admins')) {
            return {
              rows: [{
                id: 1,
                username: 'pgme.admin',
                email: 'pgme.admin@sichn.gov.pk',
                password_hash: adminHash,
                salt: adminSalt,
                full_name: 'Director PGME - SICHN',
                role: 'super_admin',
                department: 'PGME'
              }],
              rowCount: 1
            };
          }
          if (sql.includes('FROM applications WHERE id')) {
            return {
              rows: [{
                id: 1,
                tracking_id: 'SICHN-2026-10492',
                full_name: 'Dr. Ayesha Siddiqui',
                doc_cnic: 'attached'
              }],
              rowCount: 1
            };
          }
          if (sql.includes('FROM applications')) return { rows: [], rowCount: 0 };
          return { rows: [{ c: 0 }], rowCount: 0 };
        }
      }
    };
  }
  return origLoad.apply(this, arguments);
};

process.env.DATABASE_URL = 'postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require';
delete process.env.JWT_SECRET;

console.log('--- TESTING SERVERLESS AUTH & ENTRYPOINTS ---');

// 1. Cross-instance JWT consistency (even when JWT_SECRET env var is omitted)
const dbPath = path.resolve(__dirname, '../db.js');
const dbA = require(dbPath);
const tokenFromInstanceA = dbA.generateToken({
  id: 1,
  username: 'pgme.admin',
  email: 'pgme.admin@sichn.gov.pk',
  full_name: 'Director PGME'
});

delete require.cache[require.resolve(dbPath)];
const dbB = require(dbPath);
const verifiedInInstanceB = dbB.verifyToken(tokenFromInstanceA);
console.log('[TEST 1] Cross-instance JWT stability:', verifiedInInstanceB && verifiedInInstanceB.username === 'pgme.admin' ? 'PASS' : 'FAIL');

const vercelHandler = require('../api/[...path].js');
console.log('[TEST 2] Vercel catch-all handler export:', typeof vercelHandler === 'function' ? 'PASS' : 'FAIL');

function runMockRequest(reqOpts) {
  return new Promise((resolve, reject) => {
    const res = {
      _statusCode: 0,
      _headers: {},
      _body: '',
      writeHead(code, headers) { this._statusCode = code; this._headers = headers || {}; },
      end(data) { this._body = data ? data.toString() : ''; resolve(this); }
    };
    Promise.resolve(vercelHandler(reqOpts, res)).catch(reject);
  });
}

(async () => {
  // 3. Rewritten catch-all /api/[...path]?path=auth&path=login + case-insensitive email
  const r3 = await runMockRequest({
    method: 'POST',
    url: '/api/[...path]?path=auth&path=login',
    query: { path: ['auth', 'login'] },
    headers: {},
    body: { username: 'PGME.Admin@sichn.gov.pk', password: 'SichnAdmin2026!' }
  });
  const j3 = JSON.parse(r3._body || '{}');
  const t3Pass = r3._statusCode === 200 && j3.success && Boolean(j3.token);
  console.log('[TEST 3] Catch-all /api/auth/login + case-insensitive login:', t3Pass ? 'PASS' : 'FAIL');

  // 4. Token verification across instances via /api/auth/me + no-store header
  const r4 = await runMockRequest({
    method: 'GET',
    url: '/api/auth/me',
    query: {},
    headers: { authorization: 'Bearer ' + tokenFromInstanceA }
  });
  const t4Pass = r4._statusCode === 200 && (r4._headers['Cache-Control'] || '').includes('no-store');
  console.log('[TEST 4] /api/auth/me cross-instance auth + no-store:', t4Pass ? 'PASS' : 'FAIL');

  // 5. Unknown /api route must return JSON 404 (never index.html HTTP 200)
  const r5 = await runMockRequest({
    method: 'GET',
    url: '/api/nonexistent-endpoint',
    query: {},
    headers: {}
  });
  const t5Pass = r5._statusCode === 404 && (r5._headers['Content-Type'] || '').includes('application/json');
  console.log('[TEST 5] Unknown /api/* returns JSON 404 (never HTML 200):', t5Pass ? 'PASS' : 'FAIL');

  // 6. Verify sequential 6-digit tracking ID generation: SICHN-YYYY-000001, SICHN-YYYY-000002
  const year = new Date().getFullYear();
  const tid1 = await dbA.generateTrackingId();
  const tid2 = await dbA.generateTrackingId();
  const t6Pass = tid1 === `SICHN-${year}-000001` && tid2 === `SICHN-${year}-000002`;
  console.log('[TEST 6] Sequential tracking ID (SICHN-YYYY-000001..000002):', t6Pass ? 'PASS' : 'FAIL', `(${tid1}, ${tid2})`);

  const allPass = (verifiedInInstanceB && verifiedInInstanceB.username === 'pgme.admin') &&
    typeof vercelHandler === 'function' && t3Pass && t4Pass && t5Pass && t6Pass;

  console.log(allPass ? '\n--- ALL SERVERLESS TESTS VERIFIED (6/6) ---' : '\n--- SOME TESTS FAILED ---');
  process.exit(allPass ? 0 : 1);
})().catch(err => {
  console.error('Test suite error:', err);
  process.exit(1);
});
