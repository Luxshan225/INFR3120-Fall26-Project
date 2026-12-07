const express = require('express');
const path = require('node:path');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const backend = process.env.BACKEND_URL;

if (!backend) {
  console.error('Set BACKEND_URL to your Express backend origin.');
  process.exit(1);
}

app.disable('x-powered-by');

// Mount at the root so the forwarded URL keeps its /api prefix.
app.use(createProxyMiddleware({
  pathFilter: pathname => pathname === '/api' || pathname.startsWith('/api/'),
  target: backend,
  changeOrigin: true
}));

const browserFiles = path.join(__dirname, 'dist', 'frontend', 'browser');
app.use(express.static(browserFiles));

app.get('*', (req, res) => {
  res.sendFile(path.join(browserFiles, 'index.html'));
});

const port = Number(process.env.PORT || 8080);
app.listen(port, '0.0.0.0', () => {
  console.log(`Campus Gear Board frontend is listening on port ${port}.`);
});