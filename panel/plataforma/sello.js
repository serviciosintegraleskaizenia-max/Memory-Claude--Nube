// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Sello de autoría y verificación (4 dic) — Zentralia App · Kaizen Consulting IA.
// Cada documento que sale del sistema (recibos, vouchers, proformas, cierres de caja, manuales…) lleva:
//   «© Kaizen Consulting IA · Zentralia App», un código de verificación ZEN-XXXX-XXXX y un QR.
// Quien escanea el QR abre /v/<código> en el mismo servidor que hizo el documento y ve que es auténtico
// (quién lo emitió, tipo, número, fecha y total), sin datos privados del cliente.
// Copia en panel-cliente/sello.js y panel/plataforma/sello.js: si cambias una, cambia la otra.
const crypto = require('crypto');
const { qrSvg, qrMatriz } = require('./qr');

const DUENO = 'Kaizen Consulting IA', MARCA = 'Zentralia App';
const aviso = () => `© ${new Date().getFullYear()} ${DUENO} · ${MARCA}`;
const LETRAS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';   // sin 0/O ni 1/I para que no se confundan al escribirlo
const nuevoCodigo = () => { const b = crypto.randomBytes(8); let s = ''; for (let i = 0; i < 8; i++) s += LETRAS[b[i] % 32]; return `ZEN-${s.slice(0, 4)}-${s.slice(4)}`; };
const limpiarCodigo = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^ZEN/, '').slice(0, 8);
const formatear = c => { const s = limpiarCodigo(c); return s.length === 8 ? `ZEN-${s.slice(0, 4)}-${s.slice(4)}` : ''; };
const t = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Dirección pública del servidor que atiende el pedido (detrás del túnel de Cloudflare llega x-forwarded-host).
function baseDe(req) {
  const host = String((req && (req.headers['x-forwarded-host'] || req.headers.host)) || '').split(',')[0].trim().replace(/[^a-zA-Z0-9.:-]/g, '');
  if (!host) return '';
  const local = /^(localhost|127\.|10\.|192\.168\.)/.test(host) || /:\d+$/.test(host) && !/kaizenia\.app/.test(host);
  return (local ? 'http://' : 'https://') + host;
}

// query: función (sql, params) → { rows }. Cada servidor usa su propia base.
function crearSello(query) {
  async function preparar() {
    await query(`CREATE TABLE IF NOT EXISTS zentralia_sellos (
      codigo VARCHAR(14) PRIMARY KEY, ambito TEXT NOT NULL DEFAULT '', tipo VARCHAR(40) NOT NULL, ref VARCHAR(80) NOT NULL DEFAULT '',
      emisor TEXT NOT NULL DEFAULT '', numero TEXT NOT NULL DEFAULT '', fecha TEXT NOT NULL DEFAULT '', total TEXT NOT NULL DEFAULT '',
      huella CHAR(64) NOT NULL, usuario TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT NOW(), vistas INTEGER NOT NULL DEFAULT 0)`);
    await query('CREATE UNIQUE INDEX IF NOT EXISTS zentralia_sellos_doc ON zentralia_sellos (ambito, tipo, ref, huella)');
  }
  // Registra el documento (o devuelve el código que ya tenía si nada cambió) y arma el QR con la dirección de verificación.
  async function emitir({ ambito = '', tipo, ref = '', emisor = '', numero = '', fecha = '', total = '', usuario = '' }, base) {
    const d = { ambito: t(ambito, 60), tipo: t(tipo, 40) || 'Documento', ref: t(ref, 80), emisor: t(emisor, 120), numero: t(numero, 60), fecha: t(fecha, 40), total: t(total, 60) };
    const huella = crypto.createHash('sha256').update(JSON.stringify(d)).digest('hex');
    let fila = (await query('SELECT codigo FROM zentralia_sellos WHERE ambito = $1 AND tipo = $2 AND ref = $3 AND huella = $4', [d.ambito, d.tipo, d.ref, huella])).rows[0];
    for (let i = 0; !fila && i < 5; i++) {
      fila = (await query(`INSERT INTO zentralia_sellos (codigo, ambito, tipo, ref, emisor, numero, fecha, total, huella, usuario)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING codigo`,
        [nuevoCodigo(), d.ambito, d.tipo, d.ref, d.emisor, d.numero, d.fecha, d.total, huella, t(usuario, 80)])).rows[0];
      if (!fila) fila = (await query('SELECT codigo FROM zentralia_sellos WHERE ambito = $1 AND tipo = $2 AND ref = $3 AND huella = $4', [d.ambito, d.tipo, d.ref, huella])).rows[0];
    }
    if (!fila) throw new Error('No se pudo crear el código de verificación.');
    const url = (base || '') + '/v/' + fila.codigo;
    return { codigo: fila.codigo, url, aviso: aviso(), qr: qrSvg(url, { tam: 96 }), matriz: qrMatriz(url) };
  }
  async function buscar(codigo) {
    const c = formatear(codigo);
    if (!c) return null;
    const f = (await query('UPDATE zentralia_sellos SET vistas = vistas + 1 WHERE codigo = $1 RETURNING codigo, tipo, emisor, numero, fecha, total, creado', [c])).rows[0];
    return f || null;
  }
  // Página pública /v/<código> (y /v?c=… desde el formulario). No pide sesión y no muestra datos del cliente final.
  async function pagina(req, res, ruta) {
    const q = new URL(req.url, 'http://x').searchParams;
    const pedido = ruta.startsWith('/v/') ? decodeURIComponent(ruta.slice(3)) : (q.get('c') || '');
    const f = pedido ? await buscar(pedido).catch(() => null) : null;
    const fecha = v => { try { return new Date(v).toLocaleString('es-PE', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Lima' }); } catch (e) { return ''; } };
    const cuerpo = !pedido ? '<p>Escribe el código que aparece en el documento (ZEN-XXXX-XXXX).</p>'
      : f ? `<div class="ok">✅ <b>Documento auténtico</b><br><small>Emitido con ${MARCA}</small></div>
        <table><tr><th>Código</th><td><b>${esc(f.codigo)}</b></td></tr>
        <tr><th>Documento</th><td>${esc(f.tipo)}${f.numero ? ' ' + esc(f.numero) : ''}</td></tr>
        ${f.emisor ? `<tr><th>Emitido por</th><td>${esc(f.emisor)}</td></tr>` : ''}
        ${f.fecha ? `<tr><th>Fecha del documento</th><td>${esc(f.fecha)}</td></tr>` : ''}
        ${f.total ? `<tr><th>Total</th><td>${esc(f.total)}</td></tr>` : ''}
        <tr><th>Registrado</th><td>${esc(fecha(f.creado))}</td></tr></table>
        <p class="sub">Si los datos de tu papel no coinciden con estos, el documento fue cambiado: comunícate con quien lo emitió.</p>`
      : `<div class="mal">❌ <b>No encontramos ese código</b><br><small>No fue emitido por este sistema o está mal escrito.</small></div>`;
    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Verificar documento · ${MARCA}</title><style>
body{margin:0;font:15px/1.5 system-ui,'Segoe UI',sans-serif;background:#f4f6fb;color:#111827}main{max-width:520px;margin:24px auto;padding:0 16px}
.caja{background:#fff;border-radius:14px;padding:22px;box-shadow:0 4px 18px rgba(15,27,51,.08)}h1{font-size:20px;margin:0 0 12px;color:#0f1b33}
.ok{background:#ecfdf3;border:1px solid #86efac;color:#14532d;padding:12px 14px;border-radius:10px;margin-bottom:14px}
.mal{background:#fef2f2;border:1px solid #fca5a5;color:#7f1d1d;padding:12px 14px;border-radius:10px;margin-bottom:14px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:7px 4px;border-bottom:1px solid #eef0f4;vertical-align:top}th{color:#6b7280;font-weight:600;width:42%}
form{display:flex;gap:8px;margin-top:16px}input{flex:1;padding:10px;border:1px solid #d1d5db;border-radius:8px;font-size:15px;text-transform:uppercase}
button{padding:10px 14px;border:0;border-radius:8px;background:#f08a1c;color:#fff;font-weight:700;cursor:pointer}.sub{color:#6b7280;font-size:13px}
footer{text-align:center;color:#6b7280;font-size:12px;margin:16px 0}</style></head><body><main><div class="caja">
<h1>🔎 Verificar un documento</h1>${cuerpo}
<form method="get" action="/v"><input name="c" placeholder="ZEN-XXXX-XXXX" value="${esc(pedido && !f ? pedido : '')}" maxlength="20" aria-label="Código de verificación"><button>Verificar</button></form>
</div><footer>${esc(aviso())}</footer></main></body></html>`;
    res.writeHead(f || !pedido ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    res.end(html);
  }
  return { preparar, emitir, buscar, pagina };
}

// Datos de autor dentro de las imágenes que crea la IA del sistema (4 dic): PNG → textos «Author/Copyright/Software»; JPEG → comentario.
// No se usa con fotos que sube el cliente (esas son suyas).
const TABLA_CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = b => { let c = 0xFFFFFFFF; for (const x of b) c = TABLA_CRC[(c ^ x) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function firmarImagen(buf, autor = DUENO) {
  try {
    const textos = [['Author', autor], ['Copyright', aviso()], ['Software', MARCA]];
    if (buf.length > 33 && buf.readUInt32BE(0) === 0x89504E47 && buf.toString('latin1', 12, 16) === 'IHDR') {
      if (buf.includes(Buffer.from('tEXtCopyright', 'latin1'))) return buf;
      const fin = 8 + 4 + 4 + buf.readUInt32BE(8) + 4;   // después del bloque IHDR
      const trozos = textos.map(([k, v]) => {
        const datos = Buffer.from(k + '\0' + v, 'latin1'), tipo = Buffer.from('tEXt', 'latin1');
        const largo = Buffer.alloc(4); largo.writeUInt32BE(datos.length);
        const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([tipo, datos])));
        return Buffer.concat([largo, tipo, datos, crc]);
      });
      return Buffer.concat([buf.subarray(0, fin), ...trozos, buf.subarray(fin)]);
    }
    if (buf.length > 4 && buf[0] === 0xFF && buf[1] === 0xD8) {
      const txt = Buffer.from(textos.map(([k, v]) => k + ': ' + v).join(' | '), 'latin1');
      const seg = Buffer.alloc(4); seg[0] = 0xFF; seg[1] = 0xFE; seg.writeUInt16BE(txt.length + 2, 2);
      return Buffer.concat([buf.subarray(0, 2), seg, txt, buf.subarray(2)]);
    }
  } catch (e) { /* si algo raro pasa, la imagen queda como vino */ }
  return buf;
}

module.exports = { crearSello, baseDe, aviso, formatear, firmarImagen, DUENO, MARCA };
