/**
 * Vercel Serverless Function: POST /api/share
 * Mengunggah sementara hasil Foto 4R & GIF agar pengunjung bisa scan QR Code
 * dari HP mereka (iOS / Android) dan langsung mengunduh hasilnya tanpa login.
 */

async function uploadBufferEphemeral(buffer, filename, mimeType) {
  // Provider 1: Litterbox Catbox (penyimpanan sementara 24 jam, cepat & stabil)
  try {
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append('time', '24h');
    form.append('fileToUpload', new Blob([buffer], { type: mimeType }), filename);

    const res = await fetch('https://litterbox.catbox.moe/resources/internals/api.php', {
      method: 'POST',
      body: form
    });
    if (res.ok) {
      const text = (await res.text()).trim();
      if (text.startsWith('https://litter.catbox.moe/')) {
        return 'lb:' + text.replace('https://litter.catbox.moe/', '');
      }
    }
  } catch {
    // Lanjut ke fallback provider 2
  }

  // Provider 2 Fallback: tmpfiles.org (60 menit penyimpanan sementara)
  const form2 = new FormData();
  form2.append('file', new Blob([buffer], { type: mimeType }), filename);
  const res2 = await fetch('https://tmpfiles.org/api/v1/upload', {
    method: 'POST',
    body: form2
  });
  if (!res2.ok) {
    throw new Error('Upload relay gagal');
  }
  const json = await res2.json();
  const rawUrl = String(json?.data?.url || '');
  // Ubah http(s)://tmpfiles.org/12345/name -> direct dl token tf:12345/name
  const m = rawUrl.match(/tmpfiles\.org\/(.+)$/);
  if (!m) throw new Error('Token URL tidak valid');
  return 'tf:' + m[1];
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const { photoBase64, gifBase64 } = req.body || {};
    if (!photoBase64) {
      res.status(400).json({ error: 'Missing photo data' });
      return;
    }

    const photoBuf = Buffer.from(photoBase64, 'base64');
    const tasks = [uploadBufferEphemeral(photoBuf, 'pstore_photo.jpg', 'image/jpeg')];

    if (gifBase64) {
      const gifBuf = Buffer.from(gifBase64, 'base64');
      tasks.push(uploadBufferEphemeral(gifBuf, 'pstore_anim.gif', 'image/gif'));
    }

    const [pToken, gToken] = await Promise.all(tasks);

    res.status(200).json({
      p: pToken,
      g: gToken || ''
    });
  } catch (err) {
    res.status(502).json({ error: err?.message || 'Gagal menyiapkan link QR' });
  }
}
