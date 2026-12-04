// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Redes sociales con IA (3 dic): cada empresa crea sus publicaciones (post, carrusel, historia, reel) con la voz de su negocio,
// las revisa, las aprueba y las programa. Oficina las publica en Instagram y Facebook con la app de Meta de Kaizen
// (la publica Oficina porque ahí están las páginas conectadas); el resultado y las métricas vuelven aquí.
//   - Texto y carrusel: la IA de la empresa (OpenRouter) con su prompt, su catálogo y sus documentos.
//   - Imágenes: plantillas con la marca (se dibujan en el navegador) o imagen con IA (OpenRouter, modelo de imágenes).
//   - Video con IA: proveedor aparte (fal.ai) con la clave que Kaizen pone en Oficina; el video queda en los archivos del Desk.
// Lo que se enciende por empresa (Oficina): «redes» (crear), «redes_publicar» (programar/publicar) y «video_ia».
'use strict';
const crypto = require('crypto');
const { firmarImagen } = require('./sello');

const FORMATOS = ['post', 'carrusel', 'historia', 'reel'];
const REDES = ['instagram', 'facebook'];
const ESTADOS = ['borrador', 'por_aprobar', 'programado', 'publicando', 'publicado', 'error'];
const MODELO_IMAGEN = 'google/gemini-2.5-flash-image';
const FAL = () => (process.env.PANEL_CLIENTE_FAL || 'https://queue.fal.run').replace(/\/$/, '');
const MODELO_VIDEO = 'fal-ai/kling-video/v2.5-turbo/pro/text-to-video';
const MAX_MEDIA = 16 * 1024 * 1024;
const VOZ_INICIAL = { voz: '', publico: '', evitar: '', hashtags: '', cta: '', estilo_imagen: '', colores: { fondo: '#0f766e', acento: '#f59e0b', texto: '#ffffff' }, aprobacion: 'gerente', horas: ['12:30', '18:30'] };

module.exports = function instalarRedes({ ruta, pool, json, leerCuerpo, texto, cifrar, descifrar, desk, llamarIA, ajustesDe, OPENROUTER, contextoAprendido, bloqueMaestro, internoOk, cuentaInterna, leerArchivo }) {
  async function preparar() {
    await pool.query(`CREATE TABLE IF NOT EXISTS desk_redes_cfg (cuenta_id INTEGER PRIMARY KEY REFERENCES cuentas(id) ON DELETE CASCADE,
      config JSONB NOT NULL DEFAULT '{}'::jsonb, meta JSONB NOT NULL DEFAULT '{}'::jsonb, actualizado TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS desk_redes_posts (id SERIAL PRIMARY KEY, cuenta_id INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE,
      formato TEXT NOT NULL DEFAULT 'post', redes JSONB NOT NULL DEFAULT '["instagram","facebook"]'::jsonb, texto TEXT NOT NULL DEFAULT '',
      media JSONB NOT NULL DEFAULT '[]'::jsonb, idea TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT 'borrador', programado_para TIMESTAMPTZ,
      publicado_en TIMESTAMPTZ, resultado JSONB NOT NULL DEFAULT '{}'::jsonb, metricas JSONB NOT NULL DEFAULT '{}'::jsonb, error TEXT NOT NULL DEFAULT '',
      origen TEXT NOT NULL DEFAULT '', con_ia BOOLEAN NOT NULL DEFAULT FALSE, creado_por INTEGER, aprobado_por INTEGER,
      creado TIMESTAMPTZ NOT NULL DEFAULT now(), actualizado TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await pool.query('CREATE INDEX IF NOT EXISTS desk_redes_posts_cuenta ON desk_redes_posts (cuenta_id, estado)');
    // Enlace público de cada archivo que va a una publicación: Meta lo descarga desde aquí (token largo, sin sesión).
    await pool.query(`CREATE TABLE IF NOT EXISTS desk_redes_media (token TEXT PRIMARY KEY, cuenta_id INTEGER NOT NULL, archivo_id TEXT NOT NULL,
      creado TIMESTAMPTZ NOT NULL DEFAULT now())`);
    await pool.query(`CREATE TABLE IF NOT EXISTS desk_redes_videos (id SERIAL PRIMARY KEY, cuenta_id INTEGER NOT NULL, prompt TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'en_cola', status_url TEXT NOT NULL DEFAULT '', response_url TEXT NOT NULL DEFAULT '', archivo_id TEXT NOT NULL DEFAULT '',
      error TEXT NOT NULL DEFAULT '', creado_por INTEGER, creado TIMESTAMPTZ NOT NULL DEFAULT now())`);
  }
  const listo = preparar().catch(e => console.error('Redes: no pude preparar las tablas:', e.message));

  const esGerente = u => u.rol === 'gerente' || u.es_dueno || u.oculto;
  const prog = u => desk.programasDe(u.desk_config || {});
  async function quienRedes(req, res, programa = 'redes') {
    await listo;
    const u = await desk.sesion(req);
    if (!u) { json(res, 401, { error: 'Inicia sesión para continuar.' }); return null; }
    if (!u.cuenta_activa || !u.desk) { json(res, 403, { error: 'Zentralia Desk no está activo para esta empresa.' }); return null; }
    if (!prog(u).redes || (programa !== 'redes' && !prog(u)[programa])) { json(res, 403, { error: 'Este programa no está activo para tu empresa. Pídeselo a Kaizen.' }); return null; }
    if (!esGerente(u) && !(Array.isArray(u.mods) && u.mods.includes('redes'))) { json(res, 403, { error: 'No tienes permiso para Redes sociales. Pídeselo a tu gerente.' }); return null; }
    return u;
  }
  async function configDe(cuentaId) {
    const r = (await pool.query('SELECT config, meta FROM desk_redes_cfg WHERE cuenta_id = $1', [cuentaId])).rows[0] || {};
    const c = r.config || {};
    return { config: { ...VOZ_INICIAL, ...c, colores: { ...VOZ_INICIAL.colores, ...(c.colores || {}) } }, meta: r.meta || {} };
  }
  const color = (v, d) => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : d;
  const fechaOk = v => { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d; };
  function publico(p) {
    return { id: p.id, formato: p.formato, redes: p.redes, texto: p.texto, media: p.media, idea: p.idea, estado: p.estado, programado_para: p.programado_para, publicado_en: p.publicado_en,
      resultado: p.resultado, metricas: p.metricas, error: p.error, con_ia: p.con_ia, creado_por: p.creado_por, aprobado_por: p.aprobado_por, creado: p.creado };
  }
  const hostDe = req => String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  async function origenDe(req, cuentaId) {
    const d = (await pool.query('SELECT desk_dominio FROM cuentas WHERE id = $1', [cuentaId])).rows[0];
    if (d && d.desk_dominio) return 'https://' + d.desk_dominio;
    const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0] || (req.socket && req.socket.encrypted ? 'https' : 'http');
    return `${proto}://${hostDe(req)}`;
  }

  // ---------- Pantalla ----------
  ruta('GET', '/api/desk/redes', async (req, res) => {
    const u = await quienRedes(req, res); if (!u) return;
    const { config, meta } = await configDe(u.cuenta_id);
    const posts = (await pool.query(`SELECT * FROM desk_redes_posts WHERE cuenta_id = $1 AND (creado > now() - interval '120 days' OR estado IN ('borrador','por_aprobar','programado'))
      ORDER BY COALESCE(programado_para, publicado_en, creado) DESC LIMIT 300`, [u.cuenta_id])).rows.map(publico);
    const p = prog(u), cfg = u.desk_config || {};
    json(res, 200, { config, meta, posts, gerente: esGerente(u), programas: { publicar: p.redes_publicar, video: p.video_ia },
      video_conectado: Boolean(cfg.video_ia && cfg.video_ia.clave_enc), formatos: FORMATOS, redes: REDES });
  });
  ruta('PUT', '/api/desk/redes/config', async (req, res) => {
    const u = await quienRedes(req, res); if (!u) return;
    if (!esGerente(u)) return json(res, 403, { error: 'Solo el gerente cambia la voz de la marca.' });
    const f = await leerCuerpo(req), { config: antes } = await configDe(u.cuenta_id);
    const c = {
      voz: texto(f.voz ?? antes.voz, 20000), publico: texto(f.publico ?? antes.publico, 4000), evitar: texto(f.evitar ?? antes.evitar, 4000),
      hashtags: texto(f.hashtags ?? antes.hashtags, 1000), cta: texto(f.cta ?? antes.cta, 600),
      // Estilo de las imágenes (4 dic): lo usan «Foto con IA» e «Ilustración con IA» siempre, y la IA lo tiene en cuenta al proponer cada imagen.
      estilo_imagen: texto(f.estilo_imagen ?? antes.estilo_imagen ?? '', 4000),
      colores: { fondo: color((f.colores || {}).fondo, antes.colores.fondo), acento: color((f.colores || {}).acento, antes.colores.acento), texto: color((f.colores || {}).texto, antes.colores.texto) },
      aprobacion: f.aprobacion === 'sola' ? 'sola' : 'gerente',
      horas: (Array.isArray(f.horas) ? f.horas : antes.horas).filter(h => /^\d{2}:\d{2}$/.test(h)).slice(0, 6)
    };
    await pool.query(`INSERT INTO desk_redes_cfg (cuenta_id, config) VALUES ($1, $2) ON CONFLICT (cuenta_id) DO UPDATE SET config = EXCLUDED.config, actualizado = now()`, [u.cuenta_id, c]);
    json(res, 200, { ok: true, config: c });
  });

  // ---------- Crear con IA: texto y carrusel ----------
  function sacarJSON(t) {
    const s = String(t || '');
    const m = s.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)];
    try { return JSON.parse(m[1]); } catch (e) { return null; }
  }
  ruta('POST', '/api/desk/redes/generar', async (req, res) => {
    const u = await quienRedes(req, res); if (!u) return;
    const f = await leerCuerpo(req);
    const idea = texto(f.idea, 1500); if (!idea) return json(res, 400, { error: 'Escribe la idea o el tema de la publicación.' });
    const formato = FORMATOS.includes(f.formato) ? f.formato : 'post';
    const n = formato === 'carrusel' ? Math.min(10, Math.max(2, Number(f.slides) || 5)) : 1;
    const { config } = await configDe(u.cuenta_id);
    const a = await ajustesDe(u.cuenta_id);
    const ids = (Array.isArray(f.productos) ? f.productos : []).map(x => texto(x, 60)).slice(0, 12);
    const productos = ids.length ? (await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'productos' AND id = ANY($2)", [u.cuenta_id, ids])).rows.map(x => x.datos) : [];
    const saber = await contextoAprendido(u.cuenta_id, a, idea).catch(() => '');
    const sistema = [bloqueMaestro(a), a.prompt_base || '',
      `Eres el community manager de «${u.nombre_empresa}». Escribes publicaciones para Instagram y Facebook en español, con la voz de la marca, claras y que vendan sin exagerar.`,
      config.voz ? 'VOZ DE LA MARCA:\n' + config.voz : '', config.publico ? 'PÚBLICO:\n' + config.publico : '', config.evitar ? 'NUNCA DIGAS O HAGAS:\n' + config.evitar : '',
      config.cta ? 'LLAMADO A LA ACCIÓN PREFERIDO: ' + config.cta : '', config.hashtags ? 'HASHTAGS DE LA MARCA (úsalos): ' + config.hashtags : '',
      config.estilo_imagen ? 'ESTILO DE LAS IMÁGENES (tenlo en cuenta en cada prompt_imagen): ' + config.estilo_imagen : '',
      productos.length ? 'PRODUCTOS O SERVICIOS ELEGIDOS:\n' + productos.map(p => `- ${p.n || p.nombre || ''}${p.precio ? ' · precio ' + p.precio : ''}${p.desc ? ' · ' + p.desc : ''}`).join('\n') : '',
      saber ? 'LO QUE SABES DEL NEGOCIO (no inventes precios ni datos que no estén aquí):\n' + String(saber).slice(0, 12000) : '',
      'No inventes precios, descuentos ni datos. Si no tienes un dato, no lo pongas.'].filter(Boolean).join('\n\n');
    const pedido = `Crea una publicación.\nFormato: ${formato}${formato === 'carrusel' ? ` de ${n} láminas` : ''}.\nRedes: ${(Array.isArray(f.redes) ? f.redes : REDES).join(', ')}.\nObjetivo: ${texto(f.objetivo, 40) || 'vender'}.\nIdea: ${idea}\n\n` +
      'Responde SOLO con JSON así: {"texto": "texto de la publicación con emojis y saltos de línea, máximo 1800 caracteres", "hashtags": ["#..."], ' +
      `"laminas": [${Array.from({ length: n }, (_, i) => `{"titulo": "título corto de la lámina ${i + 1} (máx. 6 palabras)", "texto": "frase corta (máx. 14 palabras)", "prompt_imagen": "descripción en inglés de la foto o ilustración de fondo, sin texto escrito"}`).join(', ')}]` +
      (formato === 'reel' || formato === 'historia' ? ', "guion": "guion por escenas de 15 a 30 segundos: qué se ve y qué dice el texto en pantalla"' : '') + '}';
    const r = await llamarIA(a, sistema, [{ role: 'user', content: pedido }]);
    const d = sacarJSON(r.texto);
    if (!d || !d.texto) return json(res, 502, { error: /no hay IA conectada|clave/i.test(r.texto) ? r.texto : 'La IA no devolvió la publicación. Intenta de nuevo.' });
    json(res, 200, { texto: texto(d.texto, 2200), hashtags: (Array.isArray(d.hashtags) ? d.hashtags : []).map(h => texto(h, 40)).filter(Boolean).slice(0, 15),
      laminas: (Array.isArray(d.laminas) ? d.laminas : []).slice(0, n).map(l => ({ titulo: texto(l.titulo, 80), texto: texto(l.texto, 160), prompt_imagen: texto(l.prompt_imagen, 600) })),
      guion: texto(d.guion, 2000), modelo: r.modelo });
  });

  // ---------- Imagen con IA (OpenRouter) ----------
  async function guardarArchivo(cuentaId, nombre, tipo, buf, uid) {
    const id = crypto.randomBytes(9).toString('base64url');
    await pool.query('INSERT INTO desk_archivos (id, cuenta_id, ambito, nombre, tipo, tamano, datos, subido_por) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
      [id, cuentaId, 'redes', nombre, tipo, buf.length, buf, uid || null]);
    return id;
  }
  ruta('POST', '/api/desk/redes/imagen', async (req, res) => {
    const u = await quienRedes(req, res); if (!u) return;
    const f = await leerCuerpo(req);
    const prompt = texto(f.prompt, 1500); if (!prompt) return json(res, 400, { error: 'Describe la imagen.' });
    const a = await ajustesDe(u.cuenta_id), clave = descifrar(a.ia_clave);
    if (!clave) return json(res, 400, { error: 'La IA todavía no está conectada. Kaizen la conecta desde Oficina.' });
    const formato = ['1:1', '4:5', '9:16'].includes(f.formato) ? f.formato : '4:5';
    const estilo = { foto: 'realistic professional photograph', ilustracion: 'clean modern flat illustration', marca: 'clean modern graphic background' }[f.estilo] || 'realistic professional photograph';
    const marca = ((await configDe(u.cuenta_id)).config || {}).estilo_imagen || '';
    const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 120000);
    try {
      const r = await fetch(OPENROUTER, { method: 'POST', signal: control.signal, headers: { Authorization: 'Bearer ' + clave, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: texto(f.modelo, 100) || a.ia_modelo_imagen || MODELO_IMAGEN, modalities: ['image', 'text'], image_config: { aspect_ratio: formato },
          messages: [{ role: 'user', content: `${estilo}, ${prompt}.${marca ? ' Brand visual style: ' + marca + '.' : ''} Aspect ratio ${formato}. No text, no letters, no logos, no watermarks.` }] }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return json(res, 502, { error: 'La IA de imágenes no respondió (código ' + r.status + (d.error && d.error.message ? ': ' + String(d.error.message).slice(0, 160) : '') + ').' });
      const msg = (d.choices && d.choices[0] && d.choices[0].message) || {};
      const url = ((msg.images || [])[0] || {}).image_url ? msg.images[0].image_url.url : '';
      const m = String(url || '').match(/^data:(image\/[a-z+]+);base64,(.+)$/);
      if (!m) return json(res, 502, { error: 'La IA no devolvió una imagen. Prueba con otra descripción.' });
      const buf = firmarImagen(Buffer.from(m[2], 'base64'));   // datos de autor dentro de la imagen (4 dic)
      const id = await guardarArchivo(u.cuenta_id, 'imagen-ia.' + (m[1].split('/')[1] || 'png'), m[1], buf, u.id);
      await pool.query('INSERT INTO desk_ia_uso (cuenta_id, usuario_id, parte) VALUES ($1, $2, $3)', [u.cuenta_id, u.id, 'redes-imagen']).catch(() => {});
      json(res, 200, { ok: true, id, url: '/api/desk/archivos/' + id });
    } catch (e) { json(res, 502, { error: 'La IA de imágenes tardó demasiado o no se pudo conectar.' }); } finally { clearTimeout(reloj); }
  });

  // ---------- ✨ Diseño completo con IA (4 dic) ----------
  // La IA arma la pieza terminada (foto, título, frase y botón) en varias opciones; deja libre la franja de abajo,
  // donde el Desk pone el logo, el teléfono, las redes y la web exactos (la IA no escribe números ni dibuja logos).
  const ESCENAS = ['a real Latin American small business owner working with a laptop or phone, close-up, warm natural light',
    'a modern office or shop scene with a team attending customers, wide shot, bright and clean',
    'bold editorial layout with a large striking photo and strong typography, magazine style',
    'clean minimal design with abstract shapes in the brand colors and a smaller lifestyle photo'];
  async function imagenOpenRouter(clave, modelo, contenido, formato) {
    const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 150000);
    try {
      const r = await fetch(OPENROUTER, { method: 'POST', signal: control.signal, headers: { Authorization: 'Bearer ' + clave, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelo, modalities: ['image', 'text'], image_config: { aspect_ratio: formato }, messages: [{ role: 'user', content: contenido }] }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('La IA de imágenes no respondió (código ' + r.status + (d.error && d.error.message ? ': ' + String(d.error.message).slice(0, 160) : '') + ').');
      const msg = (d.choices && d.choices[0] && d.choices[0].message) || {};
      const url = ((msg.images || [])[0] || {}).image_url ? msg.images[0].image_url.url : '';
      const m = String(url || '').match(/^data:(image\/[a-z+]+);base64,(.+)$/);
      if (!m) throw new Error('La IA no devolvió una imagen.');
      return { tipo: m[1], buf: firmarImagen(Buffer.from(m[2], 'base64')) };
    } catch (e) { throw new Error(e.name === 'AbortError' ? 'La IA de imágenes tardó demasiado.' : e.message); } finally { clearTimeout(reloj); }
  }
  ruta('POST', '/api/desk/redes/diseno', async (req, res) => {
    const u = await quienRedes(req, res); if (!u) return;
    const f = await leerCuerpo(req);
    const titulo = texto(f.titulo, 90), frase = texto(f.texto, 180), boton = texto(f.boton, 40), visual = texto(f.visual, 700);
    if (!titulo && !visual) return json(res, 400, { error: 'Escribe un título o la idea primero.' });
    const a = await ajustesDe(u.cuenta_id), clave = descifrar(a.ia_clave);
    if (!clave) return json(res, 400, { error: 'La IA todavía no está conectada. Kaizen la conecta desde Oficina.' });
    const { config } = await configDe(u.cuenta_id), col = config.colores || {};
    const formato = ['1:1', '4:5', '9:16'].includes(f.formato) ? f.formato : '4:5';
    const n = Math.min(4, Math.max(1, Number(f.opciones) || 2));
    const modelo = a.ia_modelo_imagen || MODELO_IMAGEN;
    const base = [
      `Professional, agency-quality social media ad design (${formato}) for the brand "${u.nombre_empresa}".`,
      titulo ? `Large bold headline in Spanish, spelled exactly: "${titulo}".` : '',
      frase ? `Short subheadline in Spanish, spelled exactly: "${frase}".` : '',
      boton ? `A rounded call-to-action button with the Spanish text, spelled exactly: "${boton}".` : '',
      visual ? `Visual idea: ${visual}.` : '',
      config.estilo_imagen ? `Brand visual style: ${config.estilo_imagen}.` : '',
      `Brand colors: background ${col.fondo || '#0f766e'}, accent ${col.acento || '#f59e0b'}, text ${col.texto || '#ffffff'}.`,
      `IMPORTANT: keep the bottom 14% of the image as an empty, plain area in the color ${col.fondo || '#0f766e'} (the logo and contact details will be added there later).`,
      'Do not draw any logo, phone number, website, email or social media handle. No watermarks. Modern, clean layout with generous margins and high contrast so the text is easy to read.'
    ].filter(Boolean).join(' ');
    const hechas = await Promise.allSettled(Array.from({ length: n }, (_, k) => imagenOpenRouter(clave, modelo, `${base} Composition for option ${k + 1}: ${ESCENAS[k % ESCENAS.length]}.`, formato)));
    const opciones = [], errores = [];
    for (const h of hechas) {
      if (h.status !== 'fulfilled') { errores.push(h.reason.message); continue; }
      const id = await guardarArchivo(u.cuenta_id, 'diseno-ia.' + (h.value.tipo.split('/')[1] || 'png'), h.value.tipo, h.value.buf, u.id);
      opciones.push({ id, url: '/api/desk/archivos/' + id });
      await pool.query('INSERT INTO desk_ia_uso (cuenta_id, usuario_id, parte) VALUES ($1, $2, $3)', [u.cuenta_id, u.id, 'redes-diseno']).catch(() => {});
    }
    if (!opciones.length) return json(res, 502, { error: errores[0] || 'La IA no devolvió diseños.' });
    json(res, 200, { ok: true, opciones, errores, modelo });
  });

  // ---------- Video con IA (fal.ai, en cola) ----------
  function claveVideo(u) { const v = (u.desk_config || {}).video_ia || {}; return { clave: v.clave_enc ? descifrar(v.clave_enc) : '', modelo: v.modelo || MODELO_VIDEO }; }
  ruta('POST', '/api/desk/redes/video', async (req, res) => {
    const u = await quienRedes(req, res, 'video_ia'); if (!u) return;
    const f = await leerCuerpo(req);
    const prompt = texto(f.prompt, 1500); if (!prompt) return json(res, 400, { error: 'Describe el video.' });
    const { clave, modelo } = claveVideo(u);
    if (!clave) return json(res, 400, { error: 'El video con IA todavía no está conectado. Kaizen pone la clave del proveedor en Oficina.' });
    const r = await fetch(`${FAL()}/${modelo}`, { method: 'POST', headers: { Authorization: 'Key ' + clave, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, duration: String(Number(f.duracion) === 10 ? 10 : 5), aspect_ratio: f.formato === '1:1' ? '1:1' : '9:16' }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok || !d.request_id) return json(res, 502, { error: 'El proveedor de video no aceptó el pedido' + (r ? ' (código ' + r.status + ')' : '') + '.' });
    const v = (await pool.query('INSERT INTO desk_redes_videos (cuenta_id, prompt, status_url, response_url, creado_por) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [u.cuenta_id, prompt, texto(d.status_url, 500), texto(d.response_url, 500), u.id])).rows[0];
    json(res, 200, { ok: true, id: v.id, estado: 'en_cola' });
  });
  ruta('GET', '/api/desk/redes/video/:id', async (req, res, [id]) => {
    const u = await quienRedes(req, res, 'video_ia'); if (!u) return;
    const v = (await pool.query('SELECT * FROM desk_redes_videos WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, u.cuenta_id])).rows[0];
    if (!v) return json(res, 404, { error: 'No encontrado.' });
    if (v.estado === 'listo' || v.estado === 'error') return json(res, 200, { estado: v.estado, archivo_id: v.archivo_id, url: v.archivo_id ? '/api/desk/archivos/' + v.archivo_id : '', error: v.error });
    const { clave } = claveVideo(u);
    const okUrl = x => /^https:\/\/[a-z0-9.-]+\//i.test(x) || (process.env.PANEL_CLIENTE_FAL && x.startsWith(process.env.PANEL_CLIENTE_FAL));
    if (!okUrl(v.status_url)) return json(res, 200, { estado: v.estado });
    const st = await fetch(v.status_url, { headers: { Authorization: 'Key ' + clave } }).then(r => r.json()).catch(() => ({}));
    if (st.status === 'COMPLETED' && okUrl(v.response_url)) {
      const out = await fetch(v.response_url, { headers: { Authorization: 'Key ' + clave } }).then(r => r.json()).catch(() => ({}));
      const url = out.video && out.video.url;
      if (!url || !okUrl(url)) { await pool.query("UPDATE desk_redes_videos SET estado = 'error', error = 'El proveedor no devolvió el video.' WHERE id = $1", [v.id]); return json(res, 200, { estado: 'error', error: 'El proveedor no devolvió el video.' }); }
      const r = await fetch(url).catch(() => null);
      const buf = r && r.ok ? Buffer.from(await r.arrayBuffer()) : null;
      if (!buf || !buf.length || buf.length > 60 * 1024 * 1024) { await pool.query("UPDATE desk_redes_videos SET estado = 'error', error = 'No se pudo bajar el video.' WHERE id = $1", [v.id]); return json(res, 200, { estado: 'error', error: 'No se pudo bajar el video.' }); }
      const archivo = await guardarArchivo(u.cuenta_id, 'video-ia.mp4', 'video/mp4', buf, u.id);
      await pool.query("UPDATE desk_redes_videos SET estado = 'listo', archivo_id = $2 WHERE id = $1", [v.id, archivo]);
      await pool.query('INSERT INTO desk_ia_uso (cuenta_id, usuario_id, parte) VALUES ($1, $2, $3)', [u.cuenta_id, u.id, 'redes-video']).catch(() => {});
      return json(res, 200, { estado: 'listo', archivo_id: archivo, url: '/api/desk/archivos/' + archivo });
    }
    if (st.status === 'FAILED' || st.error) { await pool.query("UPDATE desk_redes_videos SET estado = 'error', error = $2 WHERE id = $1", [v.id, texto(st.error || 'El proveedor no pudo crear el video.', 300)]); return json(res, 200, { estado: 'error', error: texto(st.error || 'El proveedor no pudo crear el video.', 300) }); }
    json(res, 200, { estado: st.status === 'IN_PROGRESS' ? 'creando' : 'en_cola' });
  });

  // ---------- Publicaciones: guardar, aprobar, borrar ----------
  async function mediaValida(cuentaId, media) {
    const lista = (Array.isArray(media) ? media : []).slice(0, 10).map(x => texto(x && typeof x === 'object' ? x.id : x, 40)).filter(Boolean);
    if (!lista.length) return [];
    const filas = (await pool.query("SELECT id, tipo, tamano FROM desk_archivos WHERE cuenta_id = $1 AND id = ANY($2)", [cuentaId, lista])).rows;
    return lista.map(id => filas.find(f => f.id === id)).filter(Boolean).map(f => ({ id: f.id, tipo: f.tipo, tamano: Number(f.tamano) || 0 }));
  }
  function revisar(formato, redes, media, textoPost) {
    if (!redes.length) return 'Elige al menos una red (Instagram o Facebook).';
    if (redes.includes('instagram') && !media.length) return 'Instagram pide al menos una imagen o un video.';
    if (formato === 'carrusel' && (media.length < 2 || media.length > 10)) return 'El carrusel lleva de 2 a 10 láminas.';
    if (formato === 'reel' && !media.some(m => /^video\//.test(m.tipo))) return 'El reel necesita un video.';
    if (media.some(m => m.tamano > MAX_MEDIA)) return 'Cada archivo puede pesar hasta 16 MB.';
    if (textoPost.length > 2200) return 'El texto pasa de 2.200 caracteres (límite de Instagram).';
    return '';
  }
  ruta('POST', '/api/desk/redes/posts', async (req, res) => {
    const u = await quienRedes(req, res); if (!u) return;
    const f = await leerCuerpo(req);
    const formato = FORMATOS.includes(f.formato) ? f.formato : 'post';
    const redes = (Array.isArray(f.redes) ? f.redes : []).filter(r => REDES.includes(r));
    const media = await mediaValida(u.cuenta_id, f.media), textoPost = texto(f.texto, 2300);
    let estado = ['borrador', 'por_aprobar', 'programado'].includes(f.estado) ? f.estado : 'borrador';
    const { config } = await configDe(u.cuenta_id);
    if (estado === 'programado' && !prog(u).redes_publicar) return json(res, 403, { error: 'Programar y publicar no está activo para tu empresa. Guárdala como borrador o pídeselo a Kaizen.' });
    if (estado === 'programado' && !esGerente(u) && config.aprobacion !== 'sola') estado = 'por_aprobar';
    if (estado !== 'borrador') { const err = revisar(formato, redes, media, textoPost); if (err) return json(res, 400, { error: err }); }
    const cuando = fechaOk(f.programado_para) || (estado === 'programado' ? new Date() : null);
    const origen = await origenDe(req, u.cuenta_id);
    const vals = [formato, JSON.stringify(redes), textoPost, JSON.stringify(media.map(m => ({ id: m.id, tipo: m.tipo }))), texto(f.idea, 1500), estado, cuando, origen, Boolean(f.con_ia)];
    let id = Number(f.id) || 0;
    if (id) {
      const p = (await pool.query('SELECT estado, creado_por FROM desk_redes_posts WHERE id = $1 AND cuenta_id = $2', [id, u.cuenta_id])).rows[0];
      if (!p) return json(res, 404, { error: 'Publicación no encontrada.' });
      if (['publicando', 'publicado'].includes(p.estado)) return json(res, 400, { error: 'Ya se publicó: no se puede cambiar.' });
      await pool.query(`UPDATE desk_redes_posts SET formato = $1, redes = $2, texto = $3, media = $4, idea = $5, estado = $6::text, programado_para = $7, origen = $8, con_ia = $9,
        error = '', aprobado_por = CASE WHEN $6::text = 'programado' THEN $11::int ELSE NULL END, actualizado = now() WHERE id = $10`, [...vals, id, u.id]);
    } else {
      id = (await pool.query(`INSERT INTO desk_redes_posts (formato, redes, texto, media, idea, estado, programado_para, origen, con_ia, cuenta_id, creado_por, aprobado_por)
        VALUES ($1, $2, $3, $4, $5, $6::text, $7, $8, $9, $10, $11::int, CASE WHEN $6::text = 'programado' THEN $11::int ELSE NULL END) RETURNING id`, [...vals, u.cuenta_id, u.id])).rows[0].id;
    }
    json(res, 200, { ok: true, id, estado });
  });
  ruta('POST', '/api/desk/redes/posts/:id/aprobar', async (req, res, [id]) => {
    const u = await quienRedes(req, res, 'redes_publicar'); if (!u) return;
    if (!esGerente(u)) return json(res, 403, { error: 'Solo el gerente aprueba publicaciones.' });
    const p = (await pool.query('SELECT * FROM desk_redes_posts WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, u.cuenta_id])).rows[0];
    if (!p) return json(res, 404, { error: 'Publicación no encontrada.' });
    if (!['por_aprobar', 'borrador', 'error'].includes(p.estado)) return json(res, 400, { error: 'Esta publicación no está esperando aprobación.' });
    const media = await mediaValida(u.cuenta_id, p.media);
    const err = revisar(p.formato, p.redes, media, p.texto); if (err) return json(res, 400, { error: err });
    await pool.query("UPDATE desk_redes_posts SET estado = 'programado', aprobado_por = $2, programado_para = COALESCE(programado_para, now()), error = '', origen = $3, actualizado = now() WHERE id = $1",
      [p.id, u.id, await origenDe(req, u.cuenta_id)]);
    json(res, 200, { ok: true });
  });
  ruta('POST', '/api/desk/redes/posts/:id/borrar', async (req, res, [id]) => {
    const u = await quienRedes(req, res); if (!u) return;
    const p = (await pool.query('SELECT estado, creado_por FROM desk_redes_posts WHERE id = $1 AND cuenta_id = $2', [Number(id) || 0, u.cuenta_id])).rows[0];
    if (!p) return json(res, 404, { error: 'Publicación no encontrada.' });
    if (p.estado === 'publicando') return json(res, 400, { error: 'Se está publicando ahora mismo.' });
    if (!esGerente(u) && p.creado_por !== u.id) return json(res, 403, { error: 'Solo el gerente o quien la creó la puede borrar.' });
    await pool.query('DELETE FROM desk_redes_posts WHERE id = $1', [Number(id)]);
    json(res, 200, { ok: true, nota: p.estado === 'publicado' ? 'Se quitó del Desk; en Instagram/Facebook sigue publicada.' : '' });
  });

  // ---------- Enlace público para Meta ----------
  async function tokenMedia(cuentaId, archivoId) {
    const t = crypto.randomBytes(24).toString('base64url');
    await pool.query('INSERT INTO desk_redes_media (token, cuenta_id, archivo_id) VALUES ($1, $2, $3)', [t, cuentaId, archivoId]);
    return t;
  }
  ruta('GET', '/api/redes/media/:token', async (req, res, [token]) => {
    await listo;
    const a = (await pool.query(`SELECT a.tipo, a.datos FROM desk_redes_media m JOIN desk_archivos a ON a.id = m.archivo_id AND a.cuenta_id = m.cuenta_id
      WHERE m.token = $1 AND m.creado > now() - interval '7 days'`, [String(token).slice(0, 80)])).rows[0];
    if (!a) return json(res, 404, { error: 'No encontrado.' });
    res.writeHead(200, { 'Content-Type': a.tipo, 'Content-Length': a.datos.length, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
    res.end(a.datos);
  });

  // ---------- Oficina (interno): lo que toca publicar, el resultado y las métricas ----------
  ruta('GET', '/api/interno/redes/pendientes', async (req, res) => {
    await listo;
    const c = await cuentaInterna(req, res, new URL(req.url, 'http://x').searchParams.get('usuario')); if (!c) return;
    if (!c.desk || !desk.programasDe(c.desk_config || {}).redes_publicar) return json(res, 200, { posts: [] });
    // Se toman y se marcan «publicando» en el mismo paso: así no se publican dos veces.
    const posts = (await pool.query(`UPDATE desk_redes_posts SET estado = 'publicando', actualizado = now() WHERE id IN (
        SELECT id FROM desk_redes_posts WHERE cuenta_id = $1 AND estado = 'programado' AND programado_para <= now() ORDER BY programado_para LIMIT 5 FOR UPDATE SKIP LOCKED)
      RETURNING *`, [c.id])).rows;
    const salida = [];
    for (const p of posts) {
      const media = [];
      for (const m of await mediaValida(c.id, p.media)) media.push({ url: `${p.origen.replace(/\/$/, '')}/api/redes/media/${await tokenMedia(c.id, m.id)}`, tipo: m.tipo });
      salida.push({ id: p.id, formato: p.formato, redes: p.redes, texto: p.texto, media, con_ia: p.con_ia });
    }
    json(res, 200, { posts: salida });
  });
  ruta('POST', '/api/interno/redes/resultado', async (req, res) => {
    await listo;
    const f = await leerCuerpo(req);
    const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
    const r = f.resultados && typeof f.resultados === 'object' ? f.resultados : {};
    const ok = Object.values(r).some(x => x && x.id);
    const error = texto(f.error, 500) || Object.values(r).map(x => x && x.error).filter(Boolean).join(' · ').slice(0, 500);
    await pool.query(`UPDATE desk_redes_posts SET estado = $3, publicado_en = CASE WHEN $3 = 'publicado' THEN now() ELSE publicado_en END, resultado = $4, error = $5, actualizado = now()
      WHERE id = $1 AND cuenta_id = $2`, [Number(f.id) || 0, c.id, ok ? 'publicado' : 'error', r, ok ? (error ? 'Una red falló: ' + error : '') : (error || 'No se pudo publicar.')]);
    json(res, 200, { ok: true });
  });
  ruta('GET', '/api/interno/redes/publicados', async (req, res) => {
    await listo;
    const c = await cuentaInterna(req, res, new URL(req.url, 'http://x').searchParams.get('usuario')); if (!c) return;
    const posts = (await pool.query(`SELECT id, resultado FROM desk_redes_posts WHERE cuenta_id = $1 AND estado = 'publicado' AND publicado_en > now() - interval '30 days' ORDER BY id DESC LIMIT 60`, [c.id])).rows;
    json(res, 200, { posts });
  });
  ruta('POST', '/api/interno/redes/metricas', async (req, res) => {
    await listo;
    const f = await leerCuerpo(req);
    const c = await cuentaInterna(req, res, f.usuario); if (!c) return;
    for (const m of (Array.isArray(f.metricas) ? f.metricas : []).slice(0, 100)) {
      const x = { me_gusta: Number(m.me_gusta) || 0, comentarios: Number(m.comentarios) || 0, alcance: Number(m.alcance) || 0, actualizado: new Date().toISOString() };
      await pool.query('UPDATE desk_redes_posts SET metricas = $3 WHERE id = $1 AND cuenta_id = $2', [Number(m.id) || 0, c.id, x]);
    }
    if (f.meta && typeof f.meta === 'object') await pool.query(`INSERT INTO desk_redes_cfg (cuenta_id, meta) VALUES ($1, $2) ON CONFLICT (cuenta_id) DO UPDATE SET meta = EXCLUDED.meta`, [c.id, f.meta]);
    json(res, 200, { ok: true });
  });

  // ---------- Catálogo con IA (programa «catalogo_ia»): de una lista de precios, un documento o una foto, salen los productos para revisar ----------
  ruta('POST', '/api/desk/catalogo/ia', async (req, res) => {
    await listo;
    const u = await desk.sesion(req);
    if (!u) return json(res, 401, { error: 'Inicia sesión para continuar.' });
    if (!u.desk || !u.cuenta_activa) return json(res, 403, { error: 'Zentralia Desk no está activo para esta empresa.' });
    if (!prog(u).catalogo_ia) return json(res, 403, { error: 'El Catálogo con IA no está activo para tu empresa. Pídeselo a Kaizen.' });
    if (!esGerente(u) && !(Array.isArray(u.mods) && u.mods.includes('catalogo'))) return json(res, 403, { error: 'No tienes permiso en el Catálogo.' });
    if (!u.ia) return json(res, 403, { error: 'Tu gerente no te activó la IA.' });
    const f = await leerCuerpo(req), a = await ajustesDe(u.cuenta_id);
    let entrada = texto(f.texto, 30000), visual = null;
    if (f.archivo) {
      const m = String(f.archivo).match(/^data:([^;,]*)(;[^,]*)?;base64,(.*)$/);
      if (!m) return json(res, 400, { error: 'Archivo no válido.' });
      const nombre = texto(f.nombre, 160) || 'archivo';
      if (/^image\//.test(m[1])) visual = { type: 'image_url', image_url: { url: f.archivo } };
      else if (/pdf/.test(m[1]) || /\.pdf$/i.test(nombre)) visual = { type: 'file', file: { filename: nombre, file_data: f.archivo } };
      else { const t = await leerArchivo(nombre, m[1], m[3]).catch(() => null); if (!t || !t.texto) return json(res, 400, { error: 'No pude leer ese archivo. Prueba con PDF, Excel, Word, foto o pega el texto.' }); entrada += '\n\nContenido de ' + nombre + ':\n' + String(t.texto).slice(0, 40000); }
    }
    if (!entrada && !visual) return json(res, 400, { error: 'Pega tu lista de productos o sube un archivo.' });
    const cats = (await pool.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'categorias'", [u.cuenta_id])).rows.map(x => x.datos.n).filter(Boolean);
    const sistema = [bloqueMaestro(a), `Ordenas el catálogo de «${u.nombre_empresa}». Sacas cada producto o servicio de lo que te dan, sin inventar.`,
      'Si falta el precio, pon 0. Si no sabes la categoría, elige la más parecida de la lista o propone una corta.',
      cats.length ? 'Categorías que ya existen: ' + cats.join(', ') : ''].filter(Boolean).join('\n');
    const pedido = (entrada ? 'Esto es lo que vende la empresa:\n' + entrada + '\n\n' : '') +
      'Responde SOLO con JSON: {"productos": [{"n": "nombre", "cat": "categoría", "precio": 0, "costo": 0, "desc": "descripción corta y vendedora (máx. 160 caracteres)", "tipoVenta": "Por unidad|Por kilo|Servicio", "servicio": false}]}. Máximo 120 productos.';
    const r = await llamarIA(a, sistema, [{ role: 'user', content: visual ? [{ type: 'text', text: pedido }, visual] : pedido }], Boolean(visual));
    const d = sacarJSON(r.texto);
    if (!d || !Array.isArray(d.productos)) return json(res, 502, { error: /no hay IA conectada|clave/i.test(r.texto) ? r.texto : 'La IA no devolvió los productos. Intenta de nuevo.' });
    await pool.query('INSERT INTO desk_ia_uso (cuenta_id, usuario_id, parte) VALUES ($1, $2, $3)', [u.cuenta_id, u.id, 'catalogo']).catch(() => {});
    const n = v => { const x = Number(String(v ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(x) ? Math.round(x * 100) / 100 : 0; };
    json(res, 200, { productos: d.productos.slice(0, 120).map(p => ({ n: texto(p.n, 120), cat: texto(p.cat, 60), precio: n(p.precio), costo: n(p.costo), desc: texto(p.desc, 300),
      tipoVenta: ['Por unidad', 'Por kilo', 'Servicio', 'Por mayor', 'Por menor'].includes(p.tipoVenta) ? p.tipoVenta : (p.servicio ? 'Servicio' : 'Por unidad'), servicio: Boolean(p.servicio || p.tipoVenta === 'Servicio') })).filter(p => p.n) });
  });

  // Video con IA: la clave del proveedor la pone Kaizen en Oficina (se guarda cifrada en la configuración del Desk).
  function configurarVideo(cfg, v) {
    if (!v || typeof v !== 'object') return cfg;
    const antes = cfg.video_ia || {};
    cfg.video_ia = { proveedor: 'fal', modelo: texto(v.modelo, 120) || antes.modelo || MODELO_VIDEO,
      clave_enc: typeof v.clave === 'string' ? (v.clave.trim() ? cifrar(v.clave.trim()) : '') : (antes.clave_enc || '') };
    return cfg;
  }
  return { configurarVideo, MODELO_VIDEO };
};
