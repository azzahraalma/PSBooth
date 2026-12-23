/**
 * Otomatis memindai semua file gambar (.png, .jpg, .jpeg, .webp)
 * di dalam folder assets/frames/ dan membuat assets/frames/manifest.json.
 *
 * Dengan ini, kamu cukup copy-paste file PNG frame dari Canva ke folder
 * assets/frames/ di VS Code -> saat deploy ke Vercel (atau npm run dev),
 * semua frame baru otomatis muncul di seluruh device tanpa perlu edit kodingan!
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const framesDir = path.join(rootDir, 'assets', 'frames');

export function syncFramesManifest() {
  if (!fs.existsSync(framesDir)) {
    fs.mkdirSync(framesDir, { recursive: true });
  }

  const allowedExt = new Set(['.png', '.jpg', '.jpeg', '.webp']);
  const files = fs
    .readdirSync(framesDir)
    .filter((f) => allowedExt.has(path.extname(f).toLowerCase()))
    .sort((a, b) => {
      // Pastikan taman-hiburan-pstore-6.png selalu tampil paling pertama jika ada
      if (a === 'taman-hiburan-pstore-6.png') return -1;
      if (b === 'taman-hiburan-pstore-6.png') return 1;
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    });

  const items = files.map((filename) => {
    const base = filename.replace(/\.[^.]+$/, '');
    const prettyName =
      filename === 'taman-hiburan-pstore-6.png'
        ? 'Taman Hiburan PSTORE'
        : base
            .replace(/[-_]+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase());

    return {
      id: 'canva-' + base.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      filename,
      name: prettyName,
      src: `./assets/frames/${encodeURIComponent(filename)}`
    };
  });

  const manifestPath = path.join(framesDir, 'manifest.json');
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({ updatedAt: new Date().toISOString(), frames: items }, null, 2),
    'utf8'
  );

  return items;
}

// Jika dijalankan langsung via CLI (`node scripts/sync-frames.mjs`)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const list = syncFramesManifest();
  console.log(`Terdeteksi ${list.length} frame di assets/frames/:`, list.map((f) => f.filename));
}
