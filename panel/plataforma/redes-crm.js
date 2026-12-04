// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Redes sociales → Clientes (CRM) por etapas, Resumen con «vendidos» y Reportes (rediseño del 1 dic, entregas 2 a 4).
// El CRM vive en la base de cada empresa (crm.js): empresa con panel propio → su base; sin panel (ej. Kaizen) → la del central.
//   - Tablero: etapas (Nuevo → Interesado → Cotizado → Vendido → Perdido) con el ORIGEN de cada cliente (anuncio, comentario,
//     Messenger, Instagram, WhatsApp, web, correo, carga manual). Mover de etapa queda en el historial del cliente.
//   - Vendido: se puede anotar el monto de la venta (columnas nuevas venta y vendido_en).
//   - Reportes: por semana, anuncios (gasto, mensajes, clientes), publicaciones (me gusta, comentarios, respondidos)
//     y clientes (nuevos por origen, vendidos y monto). Descarga en CSV.
//   - Los que comentan y reciben respuesta privada entran al CRM con origen «Comentario» (gancho de meta-social.js).
'use strict';

const ORIGENES = { anuncio: '📢 Anuncio', comentario: '💬 Comentario', messenger: '📘 Messenger', instagram: '📸 Instagram', whatsapp: '🟢 WhatsApp',
  web: '🌐 Web', correo: '✉️ Correo', tiktok: '🎵 TikTok', manual: '✍️ Manual' };
// Origen de un cliente: si llegó por un comentario lleva la etiqueta «comentario»; si no, el canal.
const origenDe = c => (Array.isArray(c.etiquetas) && c.etiquetas.includes('comentario')) ? 'comentario' : (ORIGENES[c.canal] ? c.canal : 'manual');
const numero = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const error = (msg, codigo = 400) => Object.assign(new Error(msg), { codigo });

module.exports = function crearRedesCrm({ client, registrar, A }) {
  const activo = Boolean(A);

  async function conDb(empresaId, fn) {
    const e = (await client.query('SELECT * FROM empresas WHERE id = $1', [empresaId])).rows[0];
    if (!e) throw error('Empresa no encontrada.', 404);
    return e.base_datos ? A.conEmpresa(e, fn) : fn(client);
  }
  // El CRM existe solo si la empresa lo usó alguna vez (crm.js crea las tablas). Se agregan las columnas de la venta.
  async function asegurar(db) {
    const hay = (await db.query("SELECT to_regclass('crm_contactos') IS NOT NULL AS hay")).rows[0].hay;
    if (!hay) return false;
    await db.query('ALTER TABLE crm_contactos ADD COLUMN IF NOT EXISTS venta NUMERIC');
    await db.query('ALTER TABLE crm_contactos ADD COLUMN IF NOT EXISTS vendido_en TIMESTAMPTZ');
    return true;
  }

  async function tablero(empresaId, { origen = '', q = '' } = {}) {
    return conDb(empresaId, async db => {
      if (!(await asegurar(db))) return { sin_crm: true, etapas: [], contactos: [], por_origen: {}, origenes: ORIGENES };
      const etapas = (await db.query('SELECT clave, nombre FROM crm_etapas WHERE activa ORDER BY orden, clave')).rows
        .map(e => ({ ...e, nombre: e.clave === 'cerrado' && /^cerrado$/i.test(e.nombre) ? 'Vendido' : e.nombre }));
      const filas = (await db.query(`SELECT id, canal, identificador, nombre, telefono, correo, origen AS detalle_origen, etiquetas, etapa, creado, actualizado,
        venta::float AS venta, vendido_en FROM crm_contactos ORDER BY actualizado DESC LIMIT 600`)).rows;
      const busca = texto(q, 60).toLowerCase();
      const todos = filas.map(c => ({ ...c, origen: origenDe(c) }));
      const contactos = todos.filter(c => (!origen || c.origen === origen) && (!busca || [c.nombre, c.telefono, c.correo, c.identificador].some(x => String(x || '').toLowerCase().includes(busca))));
      const por_origen = {};
      for (const c of todos) por_origen[c.origen] = (por_origen[c.origen] || 0) + 1;
      // Embudo de los últimos 30 días (personas que llegaron en 30 días, en qué etapa están hoy) y ventas de 30 días.
      const hace30 = Date.now() - 30 * 86400e3;
      const recientes = todos.filter(c => new Date(c.creado).getTime() >= hace30);
      const embudo = Object.fromEntries(etapas.map(e => [e.clave, recientes.filter(c => c.etapa === e.clave).length]));
      const vendidos = todos.filter(c => c.etapa === 'cerrado' && c.vendido_en && new Date(c.vendido_en).getTime() >= hace30);
      return { etapas, contactos: contactos.slice(0, 400), total: todos.length, por_origen, origenes: ORIGENES, embudo, nuevos_30: recientes.length,
        vendidos_30: { n: vendidos.length, monto: Math.round(vendidos.reduce((t, c) => t + numero(c.venta), 0) * 100) / 100 } };
    });
  }

  async function mover(empresaId, f, u) {
    const id = Number(f.id) || 0, etapa = texto(f.etapa, 40);
    return conDb(empresaId, async db => {
      if (!(await asegurar(db))) throw error('Esta empresa todavía no tiene CRM.');
      const et = (await db.query('SELECT clave, nombre FROM crm_etapas WHERE clave = $1 AND activa', [etapa])).rows[0];
      if (!et) throw error('Esa etapa no existe.');
      const c = (await db.query('SELECT id, nombre, etapa FROM crm_contactos WHERE id = $1', [id])).rows[0];
      if (!c) throw error('Cliente no encontrado.', 404);
      let venta = null;
      if (etapa === 'cerrado' && f.venta !== undefined && f.venta !== '' && f.venta !== null) {
        venta = Math.round(Number(f.venta) * 100) / 100;
        if (!(venta >= 0 && venta <= 10000000)) throw error('El monto de la venta no es válido.');
      }
      await db.query(`UPDATE crm_contactos SET etapa = $2, actualizado = NOW(),
        venta = CASE WHEN $2 = 'cerrado' THEN COALESCE($3, venta) ELSE venta END,
        vendido_en = CASE WHEN $2 = 'cerrado' AND etapa <> 'cerrado' THEN NOW() WHEN $2 <> 'cerrado' THEN NULL ELSE vendido_en END WHERE id = $1`, [id, etapa, venta]);
      await db.query("INSERT INTO crm_historial (contacto_id, tipo, detalle, quien) VALUES ($1, 'etapa', $2, $3)",
        [id, `Etapa: ${c.etapa} → ${et.clave === 'cerrado' && /^cerrado$/i.test(et.nombre) ? 'Vendido' : et.nombre}${venta !== null ? ' · venta ' + venta : ''} (desde Oficina → Redes sociales)`.slice(0, 500), u.usuario]);
      await registrar(u, 'redes_crm_etapa', 'crm', String(id), c.nombre || '', etapa, venta !== null ? 'venta ' + venta : '');
      return { ok: true };
    });
  }

  // Entrada de clientes desde las redes (comentarios con respuesta privada). Si ya existe, solo suma historial.
  async function registrarContacto(empresaId, { canal, identificador, nombre, origen, etiquetas = [], nota = '' }) {
    if (!identificador) return null;
    return conDb(empresaId, async db => {
      if (!(await asegurar(db))) return null;
      const previo = (await db.query('SELECT id, etiquetas FROM crm_contactos WHERE canal = $1 AND identificador = $2', [canal, identificador])).rows[0];
      if (previo) {
        const nuevas = [...new Set([...(previo.etiquetas || []), ...etiquetas])];
        await db.query('UPDATE crm_contactos SET etiquetas = $2::jsonb, actualizado = NOW() WHERE id = $1', [previo.id, JSON.stringify(nuevas)]);
        await db.query("INSERT INTO crm_historial (contacto_id, tipo, detalle, quien) VALUES ($1, 'comentario', $2, 'Redes sociales')", [previo.id, (nota || origen).slice(0, 500)]);
        return previo.id;
      }
      const id = (await db.query(`INSERT INTO crm_contactos (canal, identificador, nombre, origen, etiquetas, etapa, notas) VALUES ($1, $2, $3, $4, $5::jsonb, 'nuevo', $6) RETURNING id`,
        [canal, String(identificador).slice(0, 120), String(nombre || '').slice(0, 120), String(origen || '').slice(0, 120), JSON.stringify(etiquetas), String(nota || '').slice(0, 2000)])).rows[0].id;
      await db.query("INSERT INTO crm_historial (contacto_id, tipo, detalle, quien) VALUES ($1, 'creado', $2, 'Redes sociales')", [id, ('Persona creada · ' + origen).slice(0, 500)]);
      return id;
    });
  }

  // Ficha del CRM para la Bandeja: se busca por conversación de Chatwoot, identificador, teléfono o correo.
  async function ficha(empresaId, { conv, identificador, telefono, correo }) {
    return conDb(empresaId, async db => {
      if (!(await asegurar(db))) return { sin_crm: true };
      const tel = String(telefono || '').replace(/\D/g, '');
      const c = (await db.query(`SELECT id, canal, identificador, nombre, telefono, correo, origen AS detalle_origen, etiquetas, etapa, notas, creado, venta::float AS venta FROM crm_contactos
        WHERE ($1::bigint IS NOT NULL AND conv_id = $1::bigint) OR ($2 <> '' AND identificador = $2) OR ($3 <> '' AND regexp_replace(telefono, '[^0-9]', '', 'g') = $3) OR ($4 <> '' AND lower(correo) = lower($4))
        ORDER BY (conv_id = $1::bigint) DESC NULLS LAST, actualizado DESC LIMIT 1`, [Number(conv) || null, texto(identificador, 120), tel.length >= 7 ? tel : '', texto(correo, 120)])).rows[0];
      const etapas = (await db.query('SELECT clave, nombre FROM crm_etapas WHERE activa ORDER BY orden, clave')).rows.map(e => ({ ...e, nombre: e.clave === 'cerrado' && /^cerrado$/i.test(e.nombre) ? 'Vendido' : e.nombre }));
      if (!c) return { contacto: null, etapas };
      const historial = (await db.query('SELECT tipo, detalle, quien, creado FROM crm_historial WHERE contacto_id = $1 ORDER BY creado DESC LIMIT 8', [c.id])).rows;
      return { contacto: { ...c, origen: origenDe(c) }, historial, etapas, origenes: ORIGENES };
    });
  }
  async function crearDesdeBandeja(empresaId, f, u) {
    const canal = { Instagram: 'instagram', FacebookPage: 'messenger', Whatsapp: 'whatsapp', WebWidget: 'web', Email: 'correo', Api: 'manual' }[f.canal] || 'manual';
    const identificador = texto(f.identificador || f.telefono || f.correo || ('chatwoot-' + f.conv), 120);
    const id = await registrarContacto(empresaId, { canal, identificador, nombre: texto(f.nombre, 120), origen: 'Bandeja · ' + texto(f.bandeja, 60), etiquetas: [], nota: '' });
    if (!id) throw error('Esta empresa todavía no tiene CRM.');
    await conDb(empresaId, db => db.query('UPDATE crm_contactos SET telefono = CASE WHEN telefono = \'\' THEN $2 ELSE telefono END, correo = CASE WHEN correo = \'\' THEN $3 ELSE correo END, conv_id = COALESCE(conv_id, $4) WHERE id = $1',
      [id, texto(f.telefono, 40), texto(f.correo, 120), Number(f.conv) || null]));
    await registrar(u, 'redes_crm_crear', 'crm', String(id), texto(f.nombre, 120), '', 'desde la Bandeja');
    return { ok: true, id };
  }

  // ---------- Reportes por semana ----------
  async function reporte(empresaId, semanas = 8) {
    const n = Math.max(4, Math.min(26, Number(semanas) || 8));
    const inicio = (await client.query(`SELECT (date_trunc('week', NOW()) - ($1::int - 1) * INTERVAL '7 days')::date AS d`, [n])).rows[0].d;
    const lista = [];
    for (let i = 0; i < n; i++) lista.push(new Date(new Date(inicio).getTime() + i * 7 * 86400e3).toISOString().slice(0, 10));
    const fila = d => ({ desde: d, gasto: 0, alcance: 0, mensajes: 0, leads: 0, publicaciones: 0, me_gusta: 0, comentarios: 0, respondidos: 0, nuevos: 0, vendidos: 0, monto: 0, por_origen: {} });
    const sem = Object.fromEntries(lista.map(d => [d, fila(d)]));
    const k = d => new Date(d).toISOString().slice(0, 10);
    const q = async (sql, params) => (await client.query(sql, params).catch(() => ({ rows: [] }))).rows;
    for (const r of await q(`SELECT date_trunc('week', d.fecha)::date AS s, SUM(d.gasto)::float AS gasto, SUM(d.alcance)::int AS alcance, SUM(d.mensajes)::int AS mensajes, SUM(d.clientes)::int AS leads
      FROM meta_ads_diario d JOIN meta_ads_cuentas c ON c.id = d.cuenta WHERE c.empresa_id = $1 AND d.fecha >= $2 GROUP BY 1`, [empresaId, inicio])) {
      const x = sem[k(r.s)]; if (x) Object.assign(x, { gasto: Math.round(numero(r.gasto) * 100) / 100, alcance: numero(r.alcance), mensajes: numero(r.mensajes), leads: numero(r.leads) });
    }
    for (const r of await q(`SELECT date_trunc('week', p.fecha)::date AS s, COUNT(*)::int AS n, SUM(p.me_gusta)::int AS mg, SUM(p.comentarios)::int AS cm
      FROM meta_publicaciones p JOIN meta_cuentas m ON m.id = p.cuenta WHERE m.empresa_id = $1 AND p.fecha >= $2 GROUP BY 1`, [empresaId, inicio])) {
      const x = sem[k(r.s)]; if (x) Object.assign(x, { publicaciones: numero(r.n), me_gusta: numero(r.mg), comentarios: numero(r.cm) });
    }
    for (const r of await q(`SELECT date_trunc('week', c.procesado)::date AS s, COUNT(*)::int AS n FROM meta_comentarios c JOIN meta_cuentas m ON m.id = c.cuenta
      WHERE m.empresa_id = $1 AND c.estado = 'respondido' AND c.procesado >= $2 GROUP BY 1`, [empresaId, inicio])) {
      const x = sem[k(r.s)]; if (x) x.respondidos = numero(r.n);
    }
    const crm = await conDb(empresaId, async db => {
      if (!(await asegurar(db))) return { nuevos: [], vendidos: [] };
      return {
        nuevos: (await db.query(`SELECT date_trunc('week', creado)::date AS s, canal, etiquetas FROM crm_contactos WHERE creado >= $1`, [inicio])).rows,
        vendidos: (await db.query(`SELECT date_trunc('week', vendido_en)::date AS s, COUNT(*)::int AS n, COALESCE(SUM(venta), 0)::float AS monto FROM crm_contactos
          WHERE etapa = 'cerrado' AND vendido_en >= $1 GROUP BY 1`, [inicio])).rows
      };
    }).catch(() => ({ nuevos: [], vendidos: [] }));
    for (const c of crm.nuevos) { const x = sem[k(c.s)]; if (!x) continue; x.nuevos++; const o = origenDe(c); x.por_origen[o] = (x.por_origen[o] || 0) + 1; }
    for (const r of crm.vendidos) { const x = sem[k(r.s)]; if (x) Object.assign(x, { vendidos: numero(r.n), monto: Math.round(numero(r.monto) * 100) / 100 }); }
    const semanasLista = lista.map(d => sem[d]);
    const totales = semanasLista.reduce((t, x) => { for (const c of ['gasto', 'alcance', 'mensajes', 'leads', 'publicaciones', 'me_gusta', 'comentarios', 'respondidos', 'nuevos', 'vendidos', 'monto']) t[c] = Math.round(((t[c] || 0) + x[c]) * 100) / 100; for (const [o, v] of Object.entries(x.por_origen)) t.por_origen[o] = (t.por_origen[o] || 0) + v; return t; }, { por_origen: {} });
    totales.costo_venta = totales.vendidos ? Math.round(totales.gasto / totales.vendidos * 100) / 100 : null;
    const moneda = ((await q('SELECT moneda FROM meta_ads_cuentas WHERE empresa_id = $1 ORDER BY id LIMIT 1', [empresaId]))[0] || {}).moneda || '';
    return { semanas: semanasLista, totales, moneda, origenes: ORIGENES };
  }
  function csv(r) {
    const cab = ['Semana desde', 'Gasto en anuncios', 'Alcance', 'Mensajes de anuncios', 'Clientes potenciales', 'Publicaciones', 'Me gusta', 'Comentarios', 'Comentarios respondidos', 'Clientes nuevos', ...Object.values(ORIGENES).map(o => 'Nuevos · ' + o.replace(/^\S+\s/, '')), 'Vendidos', 'Monto vendido'];
    const celda = v => { const t = String(v == null ? '' : v); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const filas = r.semanas.map(x => [x.desde, x.gasto, x.alcance, x.mensajes, x.leads, x.publicaciones, x.me_gusta, x.comentarios, x.respondidos, x.nuevos, ...Object.keys(ORIGENES).map(o => x.por_origen[o] || 0), x.vendidos, x.monto]);
    return '﻿' + [cab, ...filas].map(f => f.map(celda).join(';')).join('\r\n');
  }

  async function manejarOficina(req, res, url, u, { json, leerCuerpo }) {
    const q = new URL(req.url, 'http://x').searchParams;
    const f = req.method === 'POST' ? (await leerCuerpo(req)) || {} : {};
    const empresaId = Number(q.get('empresa') || f.empresa_id) || 0;
    if (!empresaId) return json(res, 400, { error: 'Elige la empresa.' });
    try {
      if (req.method === 'GET' && url === '/api/oficina/redes-crm') return json(res, 200, await tablero(empresaId, { origen: q.get('origen') || '', q: q.get('q') || '' }));
      if (req.method === 'POST' && url === '/api/oficina/redes-crm/mover') return json(res, 200, await mover(empresaId, f, u));
      if (req.method === 'GET' && url === '/api/oficina/redes-crm/ficha') return json(res, 200, await ficha(empresaId, { conv: q.get('conv'), identificador: q.get('identificador') || '', telefono: q.get('telefono') || '', correo: q.get('correo') || '' }));
      if (req.method === 'POST' && url === '/api/oficina/redes-crm/crear') return json(res, 200, await crearDesdeBandeja(empresaId, f, u));
      if (req.method === 'GET' && url === '/api/oficina/redes-crm/reporte') return json(res, 200, await reporte(empresaId, q.get('semanas')));
      if (req.method === 'GET' && url === '/api/oficina/redes-crm/reporte.csv') {
        const r = await reporte(empresaId, q.get('semanas'));
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="reporte-redes-${empresaId}-${new Date().toISOString().slice(0, 10)}.csv"` });
        return res.end(csv(r));
      }
      return json(res, 404, { error: 'No existe esa ruta.' });
    } catch (e) {
      return json(res, e.codigo || 500, { error: e.codigo ? e.message : 'No se pudo completar: ' + e.message });
    }
  }

  return { activo, manejarOficina, registrarContacto, tablero, reporte, ficha, _probar: { origenDe, csv } };
};
