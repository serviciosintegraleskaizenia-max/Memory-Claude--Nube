// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Publicador de redes (3 dic): cada minuto Oficina pregunta a cada Desk qué publicaciones ya tocan, las publica en Instagram y
// Facebook con la página conectada de esa empresa (meta_cuentas, la misma conexión de 📣 Redes sociales) y le devuelve el resultado.
// Cada 15 minutos trae los «me gusta» y comentarios de lo publicado. Necesita en la app de Meta los permisos
// instagram_content_publish y pages_manage_posts (la empresa vuelve a conectar su página después de que Meta los apruebe).
'use strict';

const VERSION = 'v27.0';
const CADA_MS = 60 * 1000;
const METRICAS_MS = 15 * 60 * 1000;

module.exports = function crearPublicador({ client, puente, A, registrar }) {
  const GRAPH = () => (process.env.META_GRAPH || 'https://graph.facebook.com').replace(/\/$/, '');
  const espera = ms => new Promise(ok => setTimeout(ok, ms));
  async function graph(metodo, ruta, params = {}, token = '') {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) p.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
    if (token) p.set('access_token', token);
    const base = `${GRAPH()}/${VERSION}/${ruta.replace(/^\//, '')}`;
    const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 60000);
    try {
      const r = metodo === 'GET' ? await fetch(base + '?' + p.toString(), { signal: control.signal })
        : await fetch(base, { method: metodo, body: p, signal: control.signal, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error) { const e = d.error || {}; throw new Error(String(e.error_user_msg || e.message || 'Meta respondió ' + r.status).slice(0, 300)); }
      return d;
    } catch (e) { if (e.name === 'AbortError') throw new Error('Meta tardó demasiado en responder.'); throw e; } finally { clearTimeout(reloj); }
  }
  const esVideo = m => /^video\//.test(m.tipo || '');
  // Instagram procesa los videos antes de publicarlos: se espera hasta que el contenedor esté listo (máx. ~4 min).
  async function esperarContenedor(id, token) {
    for (let i = 0; i < 48; i++) {
      const s = await graph('GET', id, { fields: 'status_code' }, token);
      if (s.status_code === 'FINISHED') return;
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram no pudo procesar el video.');
      await espera(process.env.META_GRAPH ? 50 : 5000);
    }
    throw new Error('Instagram tardó demasiado procesando el video. Se puede volver a intentar.');
  }
  async function publicarIG(cuenta, token, p) {
    const ig = cuenta.cuenta_id, caption = p.texto || '';
    if (!p.media.length) throw new Error('Instagram pide al menos una imagen o un video.');
    let contenedor;
    if (p.formato === 'carrusel') {
      const hijos = [];
      for (const m of p.media.slice(0, 10)) {
        const c = await graph('POST', `${ig}/media`, esVideo(m) ? { media_type: 'VIDEO', video_url: m.url, is_carousel_item: true } : { image_url: m.url, is_carousel_item: true }, token);
        if (esVideo(m)) await esperarContenedor(c.id, token);
        hijos.push(c.id);
      }
      contenedor = (await graph('POST', `${ig}/media`, { media_type: 'CAROUSEL', children: hijos.join(','), caption }, token)).id;
    } else if (p.formato === 'historia') {
      const m = p.media[0];
      contenedor = (await graph('POST', `${ig}/media`, esVideo(m) ? { media_type: 'STORIES', video_url: m.url } : { media_type: 'STORIES', image_url: m.url }, token)).id;
      if (esVideo(m)) await esperarContenedor(contenedor, token);
    } else if (p.formato === 'reel' || esVideo(p.media[0])) {
      const m = p.media.find(esVideo); if (!m) throw new Error('El reel necesita un video.');
      contenedor = (await graph('POST', `${ig}/media`, { media_type: 'REELS', video_url: m.url, caption }, token)).id;
      await esperarContenedor(contenedor, token);
    } else {
      contenedor = (await graph('POST', `${ig}/media`, { image_url: p.media[0].url, caption }, token)).id;
    }
    const pub = await graph('POST', `${ig}/media_publish`, { creation_id: contenedor }, token);
    const info = await graph('GET', pub.id, { fields: 'permalink' }, token).catch(() => ({}));
    return { id: pub.id, permalink: info.permalink || '' };
  }
  async function publicarFB(cuenta, token, p) {
    const page = cuenta.page_id || cuenta.cuenta_id, msg = p.texto || '';
    if (p.formato === 'historia') throw new Error('Las historias salen solo en Instagram por ahora.');
    let id;
    const video = p.media.find(esVideo);
    if (video && (p.formato === 'reel' || p.media.length === 1)) id = (await graph('POST', `${page}/videos`, { file_url: video.url, description: msg }, token)).id;
    else if (p.media.length === 1) { const r = await graph('POST', `${page}/photos`, { url: p.media[0].url, caption: msg }, token); id = r.post_id || r.id; }
    else if (p.media.length > 1) {
      const fotos = [];
      for (const m of p.media.filter(m => !esVideo(m)).slice(0, 10)) fotos.push({ media_fbid: (await graph('POST', `${page}/photos`, { url: m.url, published: false }, token)).id });
      id = (await graph('POST', `${page}/feed`, { message: msg, attached_media: fotos }, token)).id;
    } else id = (await graph('POST', `${page}/feed`, { message: msg }, token)).id;
    const info = await graph('GET', id, { fields: 'permalink_url' }, token).catch(() => ({}));
    return { id, permalink: info.permalink_url || '' };
  }

  async function cuentasMeta(empresaId) {
    return (await client.query("SELECT * FROM meta_cuentas WHERE empresa_id = $1 AND red IN ('instagram', 'facebook') AND token_enc <> '' ORDER BY id", [empresaId]).catch(() => ({ rows: [] }))).rows;
  }
  let trabajando = false, ultimaMetrica = 0;
  async function vuelta() {
    if (trabajando || !A || !puente) return { publicadas: 0 };
    trabajando = true; let publicadas = 0;
    const metricas = Date.now() - ultimaMetrica > METRICAS_MS; if (metricas) ultimaMetrica = Date.now();
    try {
      const autos = (await client.query('SELECT slug, empresa_id FROM automatizacion_clientes WHERE empresa_id IS NOT NULL').catch(() => ({ rows: [] }))).rows;
      for (const a of autos) {
        let pend;
        try { pend = await puente.redesPendientes(a.slug); } catch (e) { continue; }   // sin Desk o sin el programa: no hay nada
        const cuentas = await cuentasMeta(a.empresa_id);
        const ig = cuentas.find(c => c.red === 'instagram'), fb = cuentas.find(c => c.red === 'facebook');
        for (const p of pend.posts || []) {
          const resultados = {};
          for (const red of p.redes || []) {
            const cuenta = red === 'instagram' ? ig : fb;
            if (!cuenta) { resultados[red] = { error: (red === 'instagram' ? 'Instagram' : 'Facebook') + ' no está conectado para esta empresa.' }; continue; }
            try {
              const token = A.descifrarAuto(cuenta.token_enc);
              resultados[red] = red === 'instagram' ? await publicarIG(cuenta, token, p) : await publicarFB(cuenta, token, p);
            } catch (e) { resultados[red] = { error: e.message }; }
          }
          await puente.redesResultado(a.slug, p.id, resultados).catch(e => console.log('Redes: no pude avisar el resultado:', e.message));
          if (Object.values(resultados).some(x => x.id)) publicadas++;
          if (registrar) await registrar({ usuario: 'sistema', nombre: 'Publicador de redes' }, 'redes_publicar', 'empresa', a.slug, '', Object.entries(resultados).map(([k, v]) => k + ':' + (v.id ? 'ok' : 'error')).join(' '), '').catch(() => {});
        }
        if (metricas) {
          const lista = [];
          try {
            const pub = await puente.redesPublicados(a.slug);
            for (const p of pub.posts || []) {
              const m = { id: p.id, me_gusta: 0, comentarios: 0 };
              const r = p.resultado || {};
              if (r.instagram && r.instagram.id && ig) {
                const d = await graph('GET', r.instagram.id, { fields: 'like_count,comments_count' }, A.descifrarAuto(ig.token_enc)).catch(() => ({}));
                m.me_gusta += Number(d.like_count) || 0; m.comentarios += Number(d.comments_count) || 0;
              }
              if (r.facebook && r.facebook.id && fb) {
                const d = await graph('GET', r.facebook.id, { fields: 'likes.summary(true),comments.summary(true)' }, A.descifrarAuto(fb.token_enc)).catch(() => ({}));
                m.me_gusta += Number(d.likes && d.likes.summary && d.likes.summary.total_count) || 0; m.comentarios += Number(d.comments && d.comments.summary && d.comments.summary.total_count) || 0;
              }
              lista.push(m);
            }
          } catch (e) { /* sin Desk */ }
          await puente.redesMetricas(a.slug, lista, { cuentas: cuentas.map(c => ({ red: c.red, nombre: c.nombre })) }).catch(() => {});
        }
      }
    } finally { trabajando = false; }
    return { publicadas };
  }
  function iniciar() { if (!A || !puente) return; setInterval(() => vuelta().catch(e => console.log('Publicador de redes:', e.message)), CADA_MS).unref(); }
  return { iniciar, vuelta, publicarIG, publicarFB };
};
