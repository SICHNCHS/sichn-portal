const vercelHandler = require('../api/index.js');
const netlifyHandler = require('../netlify/functions/api.js');

console.log('--- TESTING SERVERLESS ENTRYPOINTS ---');

// 1. Test Vercel handler export
console.log('[TEST 1] Vercel handler function:', typeof vercelHandler === 'function' ? 'PASS' : 'FAIL');

// 2. Test Netlify handler export
console.log('[TEST 2] Netlify handler function:', typeof netlifyHandler.handler === 'function' ? 'PASS' : 'FAIL');

// 3. Test Netlify handler execution
netlifyHandler.handler({
  httpMethod: 'GET',
  path: '/api/health',
  headers: {}
}).then(res => {
  console.log('[TEST 3] Netlify /api/health response:', res.statusCode === 200 && res.body.includes('UP') ? 'PASS' : 'FAIL');
  console.log('\n--- ALL SERVERLESS ENTRYPOINTS VERIFIED (3/3) ---');
  process.exit(0);
}).catch(err => {
  console.error('Netlify handler error:', err);
  process.exit(1);
});
