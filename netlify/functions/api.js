const { appHandler } = require('../../server.js');
const { EventEmitter } = require('node:events');

exports.handler = async (event, context) => {
  return new Promise((resolve) => {
    const req = new EventEmitter();
    req.method = event.httpMethod || 'GET';
    
    // Construct full URL with path and query parameters
    let path = event.path || '/api';
    if (path.includes('/.netlify/functions/api')) {
      path = path.replace('/.netlify/functions/api', '/api');
    }
    if (!path.startsWith('/api')) {
      path = '/api' + (path.startsWith('/') ? path : '/' + path);
    }
    
    const queryString = event.rawQuery || 
      (event.queryStringParameters ? new URLSearchParams(event.queryStringParameters).toString() : '');
    
    req.url = path + (queryString ? '?' + queryString : '');
    req.headers = event.headers || {};
    req.socket = { remoteAddress: event.headers['x-forwarded-for'] || '127.0.0.1' };

    const resHeaders = {};
    let statusCode = 200;
    const chunks = [];

    const res = {
      writeHead(code, headers = {}) {
        statusCode = code;
        Object.assign(resHeaders, headers);
      },
      setHeader(name, value) {
        resHeaders[name.toLowerCase()] = value;
      },
      getHeader(name) {
        return resHeaders[name.toLowerCase()];
      },
      write(chunk) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      },
      end(chunk) {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        const bodyBuffer = Buffer.concat(chunks);
        const contentType = (resHeaders['content-type'] || resHeaders['Content-Type'] || '').toLowerCase();
        const isJsonOrText = contentType.includes('json') ||
                             contentType.includes('text') ||
                             contentType.includes('csv') ||
                             contentType.includes('html');

        resolve({
          statusCode,
          headers: resHeaders,
          body: isJsonOrText ? bodyBuffer.toString('utf8') : bodyBuffer.toString('base64'),
          isBase64Encoded: !isJsonOrText
        });
      }
    };

    // Invoke server handler
    appHandler(req, res);

    // Push request body if present
    if (event.body) {
      const bodyData = event.isBase64Encoded ? Buffer.from(event.body, 'base64') : Buffer.from(event.body);
      req.emit('data', bodyData);
    }
    req.emit('end');
  });
};
