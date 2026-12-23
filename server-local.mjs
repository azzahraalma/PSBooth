/**
 * Local Development & LAN Server
 * Menyajikan file live dari proyek + endpoint QR Share lokal via Wi-Fi LAN
 * agar fitur scan barcode/QR bisa langsung dites dari HP saat menjalankan npm run dev!
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { syncFramesManifest } from './scripts/sync-frames.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5173);

syncFramesManifest();

// Ring buffer memori lokal (maks 25 sesi terakhir agar RAM tetap ringan)
const localShares = new Map();
const MAX_LOCAL_SHARES = 25;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
};

function getPrimaryLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return 'localhost';
}

function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  const rel = clean === '/' ? '/index.html' : clean;
  const normalized = path.normalize(rel).replace(/^(\.\.(\/|\\|$))+/, '');
  const candidate = path.join(__dirname, normalized);
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  return null;
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  // Endpoint simpan sesi QR lokal (saat npm run dev)
  if (pathname === '/api/local-share' && req.method === 'POST') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const id = crypto.randomBytes(4).toString('hex');
        localShares.set(id, {
          photo: Buffer.from(body.photoBase64 || '', 'base64'),
          gif: body.gifBase64 ? Buffer.from(body.gifBase64, 'base64') : null
        });
        while (localShares.size > MAX_LOCAL_SHARES) {
          const oldest = localShares.keys().next().value;
          localShares.delete(oldest);
        }
        const lanIp = getPrimaryLanIp();
        const origin =
          parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1'
            ? `http://${lanIp}:${PORT}`
            : `${parsedUrl.protocol}//${req.headers.host}`;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ localId: id, lanOrigin: origin }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid payload' }));
      }
    });
    return;
  }

  // Endpoint ambil file QR lokal
  if (pathname === '/api/local-file' && req.method === 'GET') {
    const id = parsedUrl.searchParams.get('s') || '';
    const type = parsedUrl.searchParams.get('t') === 'gif' ? 'gif' : 'photo';
    const entry = localShares.get(id);
    const buf = type === 'gif' ? entry?.gif : entry?.photo;
    if (!buf) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const mime = type === 'gif' ? 'image/gif' : 'image/jpeg';
    const fname =
      type === 'gif'
        ? 'TamanHiburanGratis_PSTORE.gif'
        : 'TamanHiburanGratis_PSTORE.jpg';
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Disposition': `attachment; filename="${fname}"`
    });
    res.end(buf);
    return;
  }

  if (pathname === '/assets/frames/manifest.json') {
    try { syncFramesManifest(); } catch {}
  }

  const filePath = resolveFile(req.url || '/');
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': 'no-cache'
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = getPrimaryLanIp();
  console.log('\n====================================================');
  console.log('  Taman Hiburan Gratis PSTORE Server Aktif!');
  console.log('====================================================');
  console.log(`  Local Browser : http://localhost:${PORT}`);
  console.log(`  Wi-Fi LAN     : http://${lanIp}:${PORT}`);
  console.log('====================================================\n');
});
