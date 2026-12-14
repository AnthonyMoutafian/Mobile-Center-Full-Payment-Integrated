const { createApp } = require('../app');

const app = createApp();

module.exports = function store(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const route = url.searchParams.get('__store_path');
  if (route !== null) {
    url.searchParams.delete('__store_path');
    req.url = '/api/' + route.replace(/^\/+/, '') + url.search;
  }
  return app(req, res);
};
