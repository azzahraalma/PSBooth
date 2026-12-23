/**
 * Script build ringan zero-dependency untuk membungkus proyek ke folder dist/
 * Otomatis memindai semua PNG/JPG frame Canva di assets/frames/ terlebih dahulu,
 * lalu membungkus seluruh aplikasi siap deploy ke Vercel / Netlify / Cloudflare Pages.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncFramesManifest } from './sync-frames.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

// 1. Scan otomatis seluruh frame di assets/frames/ -> assets/frames/manifest.json
const detectedFrames = syncFramesManifest();
console.log(
  `Memindai assets/frames/ -> ${detectedFrames.length} frame ditemukan:`,
  detectedFrames.map((f) => f.filename).join(', ')
);

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

if (fs.existsSync(distDir)) {
  fs.rmSync(distDir, { recursive: true, force: true });
}
fs.mkdirSync(distDir, { recursive: true });

const itemsToCopy = [
  'index.html',
  'unduh.html',
  'manifest.webmanifest',
  'sw.js',
  'css',
  'js',
  'assets'
];

for (const item of itemsToCopy) {
  const srcPath = path.join(rootDir, item);
  if (fs.existsSync(srcPath)) {
    copyRecursive(srcPath, path.join(distDir, item));
  }
}

console.log('Build PSbooth siap untuk Vercel -> dist/');
