// api/[...path].js
// Vercel Serverless Function entry point - forwards all /api/* requests to the main handler.
const { appHandler } = require('../server.js');

module.exports = appHandler;