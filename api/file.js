/**
 * Vercel Serverless Function: GET /api/file?u=<token>&t=photo|gif
 * Mem-proxy unduhan file ke HP pengunjung dengan header attachment resmi
 * sehingga sekali tekan langsung tersimpan ke HP tanpa membuka situs pihak ketiga.
 */

export default async function handler(req, res) {
  const token = String(req.query?.u || '');
  const type = req.query?.t === 'gif' ? 'gif' : 'photo';

  let targetUrl = '';
  if (token.startsWith('lb:')) {
    const id = token.slice(3).replace(/[^a-zA-Z0-9._-]/g, '');
    targetUrl = `https://litter.catbox.moe/${id}`;
  } else if (token.startsWith('tf:')) {
    const rest = token.slice(3).replace(/[^a-zA-Z0-9./_-]/g, '');
    targetUrl = `https://tmpfiles.org/dl/${rest}`;
  } else {
    res.status(400).send('Invalid token');
    return;
  }

  try {
    const upstream = await fetch(targetUrl);
    if (!upstream.ok) {
      res.status(404).send('File expired');
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    const contentType = type === 'gif' ? 'image/gif' : 'image/jpeg';
    const filename =
      type === 'gif'
        ? 'TamanHiburanGratis_PSTORE.gif'
        : 'TamanHiburanGratis_PSTORE.jpg';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(buf);
  } catch {
    res.status(502).send('Download error');
  }
}
