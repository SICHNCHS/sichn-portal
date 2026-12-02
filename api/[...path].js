// api/[...path].js
// Vercel Serverless Function entry point - forwards all /api/* requests to the main handler.
const { appHandler } = require('../server.js');

module.exports = async (req, res) => {
  const rawUrl = req.url || '/';
  const rawPath = rawUrl.split('?')[0];

  // Reconstruct /api/<segments> if Vercel invoked the catch-all template path or stripped the subpath
  const needsReconstruction =
    rawPath === '/api/[...path]' ||
    rawPath === '/' ||
    rawPath === '/api';

  if (needsReconstruction && req.query && req.query.path) {
    const segments = Array.isArray(req.query.path)
      ? req.query.path
      : String(req.query.path).split('/').filter(Boolean);
    const { path: _ignored, ...rest } = req.query;
    const qs = Object.keys(rest).length
      ? '?' + new URLSearchParams(rest).toString()
      : '';
    req.url = '/api/' + segments.join('/') + qs;
  }

  return appHandler(req, res);
};
