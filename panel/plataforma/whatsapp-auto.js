// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// WhatsApp automático por empresa (dejado listo el 1 dic para el día que Meta apruebe WhatsApp). TODO APAGADO hasta que
// alguien lo encienda en Oficina → Redes sociales → ⚙️ Conexiones → «🟢 WhatsApp automático», y cada envío necesita
// su plantilla APROBADA por Meta (Oficina → Plantillas de WhatsApp). Si falta algo, no sale nada y la pantalla dice qué falta.
//   - Clientes potenciales: a quien llena un formulario de los anuncios se le escribe una vez (plantilla de bienvenida).
//   - Recordatorio del día antes y encuesta del día después, a partir de las reservas de la empresa (panel con correo).
//   - Reporte semanal de anuncios por WhatsApp (los lunes) a los teléfonos que se elijan.
//   - Envíos a mano desde la Bandeja: enlace de pago, encuesta y retomar conversación (después de 24 h).
// Cada envío queda anotado (no se repite) y en la auditoría. Horario: de 9:00 a 20:00 de la hora de la empresa.
'use strict';

const PLANTILLAS = {
  bienvenida_cliente_potencial: { categoria: 'marketing', cuerpo: 'Hola {{1}}, gracias por tu interés en {{2}}. Te escribimos para ayudarte con lo que necesitas. ¿En qué horario te podemos contactar?' },
  recordatorio_traslado: { categoria: 'utilidad', cuerpo: 'Hola {{1}}, te recordamos tu {{2}} de mañana {{3}} a las {{4}} en {{5}}. Si algo cambió, responde este mensaje.' },
  hora_recogida: { categoria: 'utilidad', cuerpo: 'Hola {{1}}, tu hora de recogida es {{2}} en {{3}}. Por favor está listo 10 minutos antes. Cualquier cambio, responde este mensaje.' },
  encuesta_servicio: { categoria: 'marketing', cuerpo: 'Hola {{1}}, gracias por elegirnos. ¿Cómo calificarías tu {{2}} del 1 al 5? Tu opinión nos ayuda a mejorar.' },
  enlace_pago: { categoria: 'utilidad', cuerpo: 'Hola {{1}}, este es el enlace para pagar {{2}}: {{3}} Gracias por tu confianza.' },
  reporte_anuncios_semanal: { categoria: 'utilidad', cuerpo: 'Hola, este es el resumen de los anuncios de {{1}} de la semana: gasto {{2}}, mensajes {{3}}, clientes potenciales {{4}}. El detalle está en tu panel.' },
  retomar_conversacion: { categoria: 'marketing', cuerpo: 'Hola {{1}}, te escribimos para retomar tu consulta. Responde este mensaje y seguimos ayudándote.' }
};
const TIPOS = { leads: 'bienvenida_cliente_potencial', recordatorio: 'recordatorio_traslado', encuesta: 'encuesta_servicio', reporte: 'reporte_anuncios_semanal' };
const ZONA = 'America/Santo_Domingo';
const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const error = (msg, codigo = 400) => Object.assign(new Error(msg), { codigo });
const primerNombre = n => String(n || '').trim().split(/\s+/)[0] || 'hola';
const soloNumeros = t => String(t || '').replace(/\D/g, '');
// Fecha del servicio en AAAA-MM-DD (las reservas pueden traer 2026-12-02, 02/12/2026 o 02-12-2026).
function fechaISO(t) {
  const s = String(t || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}
function ahoraEn(zona = ZONA) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) % 24, dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}
const masDias = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

module.exports = function crearWhatsappAuto({ client, registrar, A, enviarPlantilla, resumenAnuncios, bajas, reloj = ahoraEn }) {
  const activo = Boolean(A);

  async function preparar() {
    if (!activo) return;
    await client.query(`CREATE TABLE IF NOT EXISTS wa_auto (empresa_id INTEGER PRIMARY KEY, activo BOOLEAN NOT NULL DEFAULT FALSE, numero_id TEXT NOT NULL DEFAULT '',
      idioma TEXT NOT NULL DEFAULT 'es_PE', leads BOOLEAN NOT NULL DEFAULT FALSE, recordatorio BOOLEAN NOT NULL DEFAULT FALSE, encuesta BOOLEAN NOT NULL DEFAULT FALSE,
      reporte BOOLEAN NOT NULL DEFAULT FALSE, reporte_telefonos TEXT NOT NULL DEFAULT '', zona TEXT NOT NULL DEFAULT '')`);
    await client.query(`CREATE TABLE IF NOT EXISTS wa_auto_envios (id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, tipo TEXT NOT NULL, ref TEXT NOT NULL,
      destino TEXT NOT NULL DEFAULT '', plantilla TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT '', detalle TEXT NOT NULL DEFAULT '', usuario TEXT NOT NULL DEFAULT '',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (empresa_id, tipo, ref))`);
    // Plantillas recomendadas: quedan como BORRADOR en la biblioteca (no van a Meta hasta que alguien las envíe a revisión).
    const hay = (await client.query("SELECT to_regclass('plantillas_wa') IS NOT NULL AS hay")).rows[0].hay;
    if (hay) for (const [nombre, p] of Object.entries(PLANTILLAS)) await client.query('INSERT INTO plantillas_wa (nombre, categoria, cuerpo) VALUES ($1, $2, $3) ON CONFLICT (nombre) DO NOTHING', [nombre, p.categoria, p.cuerpo]);
    setInterval(() => revisarTodo().catch(e => console.log('WhatsApp automático:', e.message)), 10 * 60 * 1000).unref();
  }

  async function ajustes(empresaId) {
    const r = (await client.query('SELECT * FROM wa_auto WHERE empresa_id = $1', [empresaId])).rows[0];
    if (r) return r;
    const perfil = (await client.query("SELECT perfil->'redes'->'whatsapp'->>'numero_id' AS n FROM automatizacion_clientes WHERE empresa_id = $1 LIMIT 1", [empresaId]).catch(() => ({ rows: [] }))).rows[0];
    return { empresa_id: empresaId, activo: false, numero_id: (perfil && perfil.n) || '', idioma: 'es_PE', leads: false, recordatorio: false, encuesta: false, reporte: false, reporte_telefonos: '', zona: '' };
  }
  async function aprobadas() {
    const hay = (await client.query("SELECT to_regclass('plantillas_wa') IS NOT NULL AS hay")).rows[0].hay;
    if (!hay) return {};
    return Object.fromEntries((await client.query('SELECT nombre, meta_estado FROM plantillas_wa WHERE nombre = ANY($1::text[])', [Object.keys(PLANTILLAS)])).rows.map(r => [r.nombre, r.meta_estado]));
  }

  // Envía una plantilla y la anota (si ya se mandó esa misma cosa, no la repite).
  async function enviar(empresaId, a, { tipo, ref, destino, plantilla, variables, usuario = 'automático' }) {
    const tel = soloNumeros(destino);
    if (!/^\d{8,15}$/.test(tel)) return { saltado: 'teléfono no válido' };
    // BAJA (4 dic): si el cliente pidió no recibir mensajes de esta empresa, no sale nada.
    if (bajas) {
      const slug = ((await client.query('SELECT slug FROM empresas WHERE id = $1', [empresaId])).rows[0] || {}).slug || '';
      if (await bajas.tiene(slug, tel).catch(() => null)) return { saltado: 'el cliente pidió BAJA (para volver a recibir, que responda ALTA)' };
    }
    const nuevo = await client.query(`INSERT INTO wa_auto_envios (empresa_id, tipo, ref, destino, plantilla, estado, usuario) VALUES ($1, $2, $3, $4, $5, 'enviando', $6)
      ON CONFLICT (empresa_id, tipo, ref) DO NOTHING RETURNING id`, [empresaId, tipo, String(ref).slice(0, 200), tel, plantilla, usuario]);
    if (!nuevo.rowCount) return { saltado: 'ya enviado' };
    const id = nuevo.rows[0].id;
    try {
      await enviarPlantilla({ numero_id: a.numero_id || undefined, destino: tel, plantilla, idioma: a.idioma || 'es_PE', variables: variables.map(v => texto(v, 200) || '-') });
      await client.query("UPDATE wa_auto_envios SET estado = 'enviado' WHERE id = $1", [id]);
      await registrar({ usuario, nombre: usuario }, 'wa_auto_' + tipo, 'whatsapp', String(empresaId), plantilla, '', tel.slice(0, 4) + '…' + tel.slice(-3)).catch(() => {});
      return { enviado: true };
    } catch (e) {
      await client.query("UPDATE wa_auto_envios SET estado = 'error', detalle = $2 WHERE id = $1", [id, String(e.message).slice(0, 300)]);
      return { error: e.message };
    }
  }

  async function revisarEmpresa(empresaId) {
    const a = await ajustes(empresaId);
    if (!a.activo) return { apagado: true };
    const ok = await aprobadas();
    const ahora = reloj(a.zona || ZONA);
    if (ahora.hora < 9 || ahora.hora >= 20) return { fuera_de_horario: true };
    const e = (await client.query('SELECT * FROM empresas WHERE id = $1', [empresaId])).rows[0];
    if (!e) return { sin_empresa: true };
    const hechos = { leads: 0, recordatorio: 0, encuesta: 0, reporte: 0 };
    // 1) Clientes potenciales de las últimas 24 h con teléfono.
    if (a.leads && ok[TIPOS.leads] === 'APPROVED') {
      const ls = (await client.query("SELECT lead_id, nombre, telefono FROM meta_ads_leads WHERE empresa_id = $1 AND telefono <> '' AND COALESCE(creado_en, recibido) > NOW() - INTERVAL '24 hours'", [empresaId]).catch(() => ({ rows: [] }))).rows;
      for (const l of ls) if ((await enviar(empresaId, a, { tipo: 'leads', ref: l.lead_id, destino: l.telefono, plantilla: TIPOS.leads, variables: [primerNombre(l.nombre), e.nombre] })).enviado) hechos.leads++;
    }
    // 2 y 3) Reservas de la empresa (solo empresas con panel propio y reservas con teléfono).
    if (e.base_datos && A.conEmpresa && ((a.recordatorio && ok[TIPOS.recordatorio] === 'APPROVED') || (a.encuesta && ok[TIPOS.encuesta] === 'APPROVED'))) {
      const manana = masDias(ahora.fecha, 1), ayer = masDias(ahora.fecha, -1);
      const filas = await A.conEmpresa(e, async db => {
        const hay = (await db.query("SELECT to_regclass('clasificacion') IS NOT NULL AS hay")).rows[0].hay;
        if (!hay) return [];
        return (await db.query(`SELECT message_id, nombre_cliente, telefono, tipo_servicio, fecha_servicio, hora_servicio, hotel, punto_partida, categoria, estado FROM clasificacion
          WHERE COALESCE(telefono, '') <> '' AND COALESCE(fecha_servicio, '') <> '' AND COALESCE(categoria, '') IN ('RESERVA', 'MODIFICACION')
            AND COALESCE(estado, '') NOT ILIKE '%cancel%' ORDER BY id DESC LIMIT 2000`)).rows;
      }).catch(() => []);
      for (const r of filas) {
        const f = fechaISO(r.fecha_servicio), nombre = primerNombre(r.nombre_cliente), servicio = texto(r.tipo_servicio, 60) || 'servicio';
        if (a.recordatorio && ok[TIPOS.recordatorio] === 'APPROVED' && f === manana) {
          const lugar = texto(r.hotel || r.punto_partida, 80) || 'el punto acordado';
          if ((await enviar(empresaId, a, { tipo: 'recordatorio', ref: r.message_id + '|' + f, destino: r.telefono, plantilla: TIPOS.recordatorio, variables: [nombre, servicio, f.split('-').reverse().join('/'), texto(r.hora_servicio, 10) || 'la hora acordada', lugar] })).enviado) hechos.recordatorio++;
        }
        if (a.encuesta && ok[TIPOS.encuesta] === 'APPROVED' && f === ayer) {
          if ((await enviar(empresaId, a, { tipo: 'encuesta', ref: r.message_id + '|' + f, destino: r.telefono, plantilla: TIPOS.encuesta, variables: [nombre, servicio] })).enviado) hechos.encuesta++;
        }
      }
    }
    // 4) Reporte semanal de anuncios por WhatsApp: los lunes.
    if (a.reporte && ok[TIPOS.reporte] === 'APPROVED' && ahora.dia === 1 && resumenAnuncios) {
      const r = await resumenAnuncios(empresaId).catch(() => null);
      if (r && r.semana) {
        const din = v => (r.moneda ? r.moneda + ' ' : '') + Number(v || 0).toFixed(2);
        for (const t of String(a.reporte_telefonos || '').split(/[,;\s]+/).filter(Boolean).slice(0, 5)) {
          if ((await enviar(empresaId, a, { tipo: 'reporte', ref: ahora.fecha + '|' + soloNumeros(t), destino: t, plantilla: TIPOS.reporte, variables: [e.nombre, din(r.semana.gasto), String(r.semana.mensajes || 0), String(r.semana.clientes || 0)] })).enviado) hechos.reporte++;
        }
      }
    }
    return hechos;
  }
  let ocupado = false;
  async function revisarTodo() {
    if (ocupado) return { ocupado: true };
    ocupado = true;
    try {
      const es = (await client.query('SELECT empresa_id FROM wa_auto WHERE activo')).rows;
      const r = {};
      for (const x of es) { try { r[x.empresa_id] = await revisarEmpresa(x.empresa_id); } catch (e) { r[x.empresa_id] = { error: e.message }; } }
      return r;
    } finally { ocupado = false; }
  }

  async function datosPantalla(empresaId) {
    const a = await ajustes(empresaId), ok = await aprobadas();
    const envios = (await client.query('SELECT tipo, destino, plantilla, estado, detalle, usuario, creado FROM wa_auto_envios WHERE empresa_id = $1 ORDER BY creado DESC LIMIT 20', [empresaId])).rows
      .map(x => ({ ...x, destino: x.destino.slice(0, 4) + '…' + x.destino.slice(-3) }));
    const plantillas = Object.entries(PLANTILLAS).map(([nombre, p]) => ({ nombre, cuerpo: p.cuerpo, estado_meta: ok[nombre] || '' }));
    let listaBajas = [];
    if (bajas) {
      const slug = ((await client.query('SELECT slug FROM empresas WHERE id = $1', [empresaId]).catch(() => ({ rows: [] }))).rows[0] || {}).slug || '';
      listaBajas = (await bajas.lista(slug, 100).catch(() => [])).map(x => ({ ...x, telefono: x.telefono.slice(0, 4) + '…' + x.telefono.slice(-3) }));
    }
    return { ajustes: a, plantillas, envios, bajas: listaBajas };
  }
  async function guardar(empresaId, f, u) {
    const numero = soloNumeros(f.numero_id);
    if (numero && !/^\d{6,25}$/.test(numero)) throw error('El ID del número de WhatsApp solo lleva números.');
    const idioma = /^[a-z]{2}(_[A-Z]{2})?$/.test(String(f.idioma || '')) ? f.idioma : 'es_PE';
    const tels = String(f.reporte_telefonos || '').split(/[,;\s]+/).filter(Boolean);
    if (tels.length > 5 || tels.some(t => !/^\d{8,15}$/.test(soloNumeros(t)))) throw error('Teléfonos del reporte: hasta 5, con código de país (ej.: 18095551234).');
    if (f.activo && !numero) throw error('Para encender, escribe el ID del número de WhatsApp de la empresa.');
    const zona = /^[A-Za-z_]+\/[A-Za-z_]+$/.test(String(f.zona || '')) ? f.zona : '';
    await client.query(`INSERT INTO wa_auto (empresa_id, activo, numero_id, idioma, leads, recordatorio, encuesta, reporte, reporte_telefonos, zona) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (empresa_id) DO UPDATE SET activo = EXCLUDED.activo, numero_id = EXCLUDED.numero_id, idioma = EXCLUDED.idioma, leads = EXCLUDED.leads, recordatorio = EXCLUDED.recordatorio,
      encuesta = EXCLUDED.encuesta, reporte = EXCLUDED.reporte, reporte_telefonos = EXCLUDED.reporte_telefonos, zona = EXCLUDED.zona`,
      [empresaId, Boolean(f.activo), numero, idioma, Boolean(f.leads), Boolean(f.recordatorio), Boolean(f.encuesta), Boolean(f.reporte), tels.map(soloNumeros).join(', '), zona]);
    await registrar(u, 'wa_auto_ajustes', 'whatsapp', String(empresaId), '', f.activo ? 'encendido' : 'apagado', ['leads', 'recordatorio', 'encuesta', 'reporte'].filter(k => f[k]).join(', '));
    return { ok: true };
  }
  // Envío a mano desde la Bandeja (enlace de pago, encuesta o retomar conversación).
  async function enviarAMano(empresaId, f, u) {
    const a = await ajustes(empresaId);
    if (!a.numero_id) throw error('Falta el ID del número de WhatsApp de la empresa (⚙️ Conexiones → 🟢 WhatsApp automático).');
    const tipo = ['enlace_pago', 'encuesta_servicio', 'retomar_conversacion'].includes(f.plantilla) ? f.plantilla : '';
    if (!tipo) throw error('Elige qué mensaje enviar.');
    if ((await aprobadas())[tipo] !== 'APPROVED') throw error(`La plantilla «${tipo}» todavía no está aprobada por Meta (Oficina → Plantillas de WhatsApp).`, 409);
    const nombre = primerNombre(f.nombre);
    let variables;
    if (tipo === 'enlace_pago') {
      const enlace = texto(f.enlace, 300), concepto = texto(f.concepto, 80);
      if (!/^https:\/\/\S+$/.test(enlace)) throw error('El enlace de pago debe empezar con https://');
      if (!concepto) throw error('Escribe qué se paga (ej.: «tu tour a Saona, USD 89»).');
      variables = [nombre, concepto, enlace];
    } else if (tipo === 'encuesta_servicio') variables = [nombre, texto(f.servicio, 60) || 'servicio'];
    else variables = [nombre];
    const r = await enviar(empresaId, a, { tipo: 'mano', ref: tipo + '|' + soloNumeros(f.telefono) + '|' + Date.now(), destino: f.telefono, plantilla: tipo, variables, usuario: u.usuario });
    if (r.saltado) throw error('No se envió: ' + r.saltado + '.');
    if (r.error) throw error('Meta no lo envió: ' + r.error, 502);
    return { ok: true };
  }

  async function manejarOficina(req, res, url, u, { json, leerCuerpo }) {
    const q = new URL(req.url, 'http://x').searchParams;
    const f = req.method === 'POST' ? (await leerCuerpo(req)) || {} : {};
    const empresaId = Number(q.get('empresa') || f.empresa_id) || 0;
    if (!empresaId) return json(res, 400, { error: 'Elige la empresa.' });
    try {
      if (req.method === 'GET' && url === '/api/oficina/wa-auto') return json(res, 200, await datosPantalla(empresaId));
      if (req.method === 'POST' && url === '/api/oficina/wa-auto/enviar') return json(res, 200, await enviarAMano(empresaId, f, u));
      if (u.grupo !== 'Programador') return json(res, 403, { error: 'Solo el programador enciende o cambia los mensajes automáticos.' });
      if (req.method === 'POST' && url === '/api/oficina/wa-auto') return json(res, 200, await guardar(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/wa-auto/revisar') return json(res, 200, await revisarEmpresa(empresaId));
      return json(res, 404, { error: 'No existe esa ruta.' });
    } catch (e) {
      return json(res, e.codigo || 500, { error: e.codigo ? e.message : 'No se pudo completar: ' + e.message });
    }
  }

  return { activo, preparar, manejarOficina, revisarTodo, revisarEmpresa, PLANTILLAS, _probar: { fechaISO, masDias, ahoraEn, enviar }, datosPantalla };
};
