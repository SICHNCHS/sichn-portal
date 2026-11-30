const { appHandler } = require('../server.js');

module.exports = async (req, res) => {
  return appHandler(req, res);
};
