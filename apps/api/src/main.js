const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PORT || 3000);
const storageRoot = process.env.STORAGE_ROOT || '/data/edunexa_storage';

function checkStorageWritable() {
  try {
    fs.accessSync(storageRoot, fs.constants.R_OK | fs.constants.W_OK);
    const pdfDir = path.join(storageRoot, 'pdfs');
    const imgDir = path.join(storageRoot, 'images');
    return fs.existsSync(pdfDir) && fs.existsSync(imgDir);
  } catch {
    return false;
  }
}

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && url === '/api/v1/health') {
    const storageOk = checkStorageWritable();
    const payload = {
      status: storageOk ? 'ok' : 'degraded',
      service: 'edunexa-api',
      stage: 'M1-TASK-001-bootstrap',
      storage: storageOk ? 'ready' : 'unavailable',
      timestampUtc: new Date().toISOString(),
    };
    res.writeHead(storageOk ? 200 : 503, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(payload));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(
    JSON.stringify({
      errorCode: 'NOT_FOUND',
      message: 'Endpoint belum tersedia pada tahap bootstrap TASK-001.',
      fieldErrors: {},
    }),
  );
});

server.listen(port, '0.0.0.0', () => {
  process.stdout.write(
    `${JSON.stringify({
      level: 'info',
      service: 'edunexa-api',
      message: `Bootstrap server listening on port ${port}`,
      timestampUtc: new Date().toISOString(),
    })}\n`,
  );
});
