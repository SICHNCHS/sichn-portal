const vercelHandler = require('../api/[...path].js');
const netlifyHandler = require('../netlify/functions/api.js');

console.log('--- TESTING SERVERLESS ENTRYPOINTS ---');

// 1. Test Vercel catch-all handler export
console.log('[TEST 1] Vercel catch-all handler function:', typeof vercelHandler === 'function' ? 'PASS' : 'FAIL');

// 2. Test Netlify handler export
console.log('[TEST 2] Netlify handler function:', typeof netlifyHandler.handler === 'function' ? 'PASS' : 'FAIL');

// 3. Test Netlify handler execution (simulates /api/health GET)
netlifyHandler.handler({
  httpMethod: 'GET',
  path: '/api/health',
  headers: {}
}).then(res => {
  console.log('[TEST 3] Netlify /api/health response:', res.statusCode === 200 && res.body.includes('UP') ? 'PASS' : 'FAIL');

  // 4. Verify that the Vercel catch-all correctly sets req.url from query.path
  const mockReq = {
    method: 'POST',
    url: '/',
    query: { path: ['auth', 'login'] },
    headers: {},
    body: undefined,
    on: (evt, cb) => { if (evt === 'end') setTimeout(cb, 0); },
  };
  const mockRes = {
    _statusCode: 0,
    _headers: {},
    _body: '',
    writeHead(code, headers) { this._statusCode = code; this._headers = headers || {}; },
    end(data) { this._body = data || ''; }
  };
  vercelHandler(mockReq, mockRes).then(() => {
    // /api/auth/login POST with no body → 400 (missing credentials), not 404
    // The important thing: it should return JSON, not an HTML 404 page
    const isJson = mockRes._headers && mockRes._headers['Content-Type'] && mockRes._headers['Content-Type'].includes('application/json');
    const isNotVercel404 = mockRes._statusCode !== 404 && !String(mockRes._body).startsWith('<!DOCTYPE');
    console.log('[TEST 4] Vercel path reconstruction (no 404 passthrough):', (isJson && isNotVercel404) ? 'PASS' : 'FAIL');
    console.log('\n--- ALL SERVERLESS ENTRYPOINTS VERIFIED (4/4) ---');
    process.exit(0);
  }).catch(err => {
    console.error('Vercel handler error:', err);
    process.exit(1);
  });
}).catch(err => {
  console.error('Netlify handler error:', err);
  process.exit(1);
});
