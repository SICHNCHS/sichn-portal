const { appHandler } = require('../server.js');

module.exports = async (req, res) => {
  // Vercel passes the catch-all segments as req.query.path (array)
  // e.g. for /api/auth/login  →  req.query.path = ['auth', 'login']
  // We must reconstruct req.url so appHandler can route correctly.
  const segments = req.query && req.query.path
    ? (Array.isArray(req.query.path) ? req.query.path : [req.query.path])
    : [];

  // Build the full /api/... path
  const apiPath = '/api/' + segments.join('/');

  // Preserve the original query string (minus the internal "path" param)
  const { path: _ignored, ...rest } = req.query || {};
  const qs = Object.keys(rest).length
    ? '?' + new URLSearchParams(rest).toString()
    : '';

  // Rewrite req.url so the router inside appHandler sees the correct URL
  req.url = apiPath + qs;

  return appHandler(req, res);
};
