// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Extras del panel de correo (pedidos del dueño, 2 dic):
//   - Textos rápidos para responder: un botón pega un texto armado (ej. «Entrega de documentos» con voucher y proforma).
//     La empresa los edita en Herramientas → Empresa. Si no hay ninguno, se carga el de Somos Viaje que dio el dueño.
//   - Contactos: lista importada desde Outlook / Microsoft 365 (archivo CSV) + quienes ya escribieron al buzón,
//     para sugerir direcciones al escribir en Para, CC y CCO.
'use strict';

const TEXTO_ENTREGA = `Estimados colegas,

Reciban un cordial saludo de parte del equipo de Somos Viajes Punta Cana.

Por medio de la presente confirmamos la reserva de sus pasajeros, y les informamos que se adjunta la siguiente documentación para su revisión y seguimiento:

• Váucher de confirmación
• Proforma de liquidación

A fin de garantizar una operación fluida y evitar cualquier desencuentro a la llegada, les solicitamos enviar con antelación números de contacto correspondientes a esta reserva. Esta información es fundamental para brindarles una atención personalizada y oportuna durante su estadía.

Agradecemos su colaboración y quedamos atentos a cualquier duda o requerimiento adicional.

Saludos cordiales.`;
const POR_DEFECTO = [{ nombre: '📎 Entrega de documentos', texto: TEXTO_ENTREGA }];
// Plantillas que pidió el dueño (2 dic, tarde): se agregan una sola vez si no existe una con el mismo nombre.
// {empresa}, {agencia} y {pasajero} se llenan solos al pegar (con lo que diga la reserva abierta).
const MAS_PLANTILLAS = [
  { nombre: '👋 Saludo', texto: `Estimados colegas,

Reciban un cordial saludo de parte del equipo de {empresa}.



Quedamos atentos a cualquier duda o requerimiento adicional.

Saludos cordiales.` },
  { nombre: '🧾 Pedir datos de pasajeros (PAX)', texto: `Estimados colegas,

Reciban un cordial saludo de parte del equipo de {empresa}.

Para completar la reserva a nombre de {pasajero}, les agradecemos enviarnos los siguientes datos:

• Nombre completo de cada pasajero
• Cantidad de adultos, niños (con sus edades) e infantes
• Número de contacto (WhatsApp) del pasajero titular
• Hotel o alojamiento

Quedamos atentos para confirmar su solicitud.

Saludos cordiales.` },
  { nombre: '✈️ Pedir datos de vuelo', texto: `Estimados colegas,

Reciban un cordial saludo de parte del equipo de {empresa}.

Para coordinar los traslados de {pasajero}, les agradecemos enviarnos los datos de vuelo:

• Llegada: aerolínea, número de vuelo, fecha y hora
• Salida: aerolínea, número de vuelo, fecha y hora

Con esta información programamos la recepción y la recogida a tiempo.

Saludos cordiales.` },
  { nombre: '✅ Reserva recibida', texto: `Estimados colegas,

Reciban un cordial saludo de parte del equipo de {empresa}.

Confirmamos que hemos recibido su solicitud de reserva a nombre de {pasajero}. Nuestro equipo la está procesando y en breve les enviaremos la confirmación y la proforma correspondiente.

Agradecemos su confianza.

Saludos cordiales.` }
];
const MAX_TEXTOS = 20, MAX_CONTACTOS = 20000;
const correoValido = c => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(c);
const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

function crearCorreoExtras({ client, registrar }) {
  // Se prepara una sola vez aunque lleguen varios pedidos juntos (antes dos pedidos a la vez cargaban las plantillas dos veces).
  let listo = null;
  function preparar() {
    if (!listo) listo = prepararUnaVez().catch(e => { listo = null; throw e; });
    return listo;
  }
  async function prepararUnaVez() {
    await client.query(`CREATE TABLE IF NOT EXISTS textos_rapidos (id SERIAL PRIMARY KEY, nombre TEXT NOT NULL, texto TEXT NOT NULL, orden INTEGER NOT NULL DEFAULT 0)`);
    await client.query(`CREATE TABLE IF NOT EXISTS contactos_correo (correo TEXT PRIMARY KEY, nombre TEXT NOT NULL DEFAULT '', empresa TEXT NOT NULL DEFAULT '',
      origen TEXT NOT NULL DEFAULT 'outlook', creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS correo_extras_config (clave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT '')`);
    // Los textos por defecto se cargan una sola vez: si la empresa los borra, no vuelven.
    const sembrado = (await client.query("SELECT 1 FROM correo_extras_config WHERE clave = 'textos_sembrados'")).rowCount;
    if (!sembrado) {
      if (!(await client.query('SELECT 1 FROM textos_rapidos LIMIT 1')).rowCount) {
        for (const [i, t] of POR_DEFECTO.entries()) await client.query('INSERT INTO textos_rapidos (nombre, texto, orden) VALUES ($1, $2, $3)', [t.nombre, t.texto, i]);
      }
      await client.query("INSERT INTO correo_extras_config (clave, valor) VALUES ('textos_sembrados', '1') ON CONFLICT (clave) DO NOTHING");
    }
    if (!(await client.query("SELECT 1 FROM correo_extras_config WHERE clave = 'plantillas_2'")).rowCount) {
      const ya = new Set((await client.query('SELECT nombre FROM textos_rapidos')).rows.map(r => r.nombre));
      let orden = Number((await client.query('SELECT COALESCE(MAX(orden), -1) AS m FROM textos_rapidos')).rows[0].m);
      for (const t of MAS_PLANTILLAS) if (!ya.has(t.nombre)) await client.query('INSERT INTO textos_rapidos (nombre, texto, orden) VALUES ($1, $2, $3)', [t.nombre, t.texto, ++orden]);
      await client.query("INSERT INTO correo_extras_config (clave, valor) VALUES ('plantillas_2', '1') ON CONFLICT (clave) DO NOTHING");
    }
    // Limpieza: plantillas repetidas exactas (mismo nombre y texto) que pudo dejar esa carrera.
    await client.query('DELETE FROM textos_rapidos a USING textos_rapidos b WHERE a.nombre = b.nombre AND a.texto = b.texto AND a.id > b.id');
  }

  async function textos() {
    await preparar();
    return (await client.query('SELECT id, nombre, texto FROM textos_rapidos ORDER BY orden, id')).rows;
  }
  async function guardarTextos(lista, u) {
    await preparar();
    if (!Array.isArray(lista)) throw Object.assign(new Error('Lista no válida.'), { codigo: 400 });
    const limpios = lista.slice(0, MAX_TEXTOS).map(t => ({ nombre: texto(t.nombre, 60), texto: String(t.texto == null ? '' : t.texto).slice(0, 5000).trim() })).filter(t => t.nombre && t.texto);
    if (lista.length && !limpios.length) throw Object.assign(new Error('Cada texto necesita nombre y contenido.'), { codigo: 400 });
    await client.query('BEGIN');
    try {
      await client.query('DELETE FROM textos_rapidos');
      for (const [i, t] of limpios.entries()) await client.query('INSERT INTO textos_rapidos (nombre, texto, orden) VALUES ($1, $2, $3)', [t.nombre, t.texto, i]);
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
    await registrar(u, 'textos_rapidos', 'empresa', '', '', '', limpios.length + ' texto(s)').catch(() => {});
    return { ok: true, textos: await textos() };
  }

  // Guardar lo que alguien escribió como plantilla nueva (desde la ventana de responder).
  async function agregarTexto(f, u) {
    await preparar();
    const nombre = texto(f && f.nombre, 60), cuerpo = String((f && f.texto) == null ? '' : f.texto).slice(0, 5000).trim();
    if (!nombre || !cuerpo) throw Object.assign(new Error('La plantilla necesita nombre y texto.'), { codigo: 400 });
    const n = Number((await client.query('SELECT COUNT(*) AS n FROM textos_rapidos')).rows[0].n);
    if (n >= MAX_TEXTOS) throw Object.assign(new Error(`Máximo ${MAX_TEXTOS} plantillas. Quita alguna en Herramientas → Empresa.`), { codigo: 400 });
    if ((await client.query('SELECT 1 FROM textos_rapidos WHERE lower(nombre) = lower($1)', [nombre])).rowCount) throw Object.assign(new Error('Ya hay una plantilla con ese nombre.'), { codigo: 400 });
    await client.query('INSERT INTO textos_rapidos (nombre, texto, orden) VALUES ($1, $2, (SELECT COALESCE(MAX(orden), -1) + 1 FROM textos_rapidos))', [nombre, cuerpo]);
    await registrar(u, 'textos_rapidos', 'empresa', '', '', nombre, 'plantilla nueva').catch(() => {});
    return { ok: true, textos: await textos() };
  }

  // «Nombre <correo>» → { nombre, correo }
  function partir(v) {
    const s = String(v || '').trim();
    const m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
    return m ? { nombre: m[1].trim(), correo: m[2].trim().toLowerCase() } : { nombre: '', correo: s.toLowerCase() };
  }
  async function contactos() {
    await preparar();
    const propios = (await client.query('SELECT correo AS c, nombre AS n, empresa AS e FROM contactos_correo ORDER BY nombre, correo LIMIT $1', [MAX_CONTACTOS])).rows;
    // Quienes ya escribieron al buzón en el último año (no se guardan: se leen de los correos).
    const hay = (await client.query("SELECT to_regclass('clasificacion') IS NOT NULL AS hay")).rows[0].hay;
    const vistos = hay ? (await client.query(`SELECT remitente FROM clasificacion WHERE remitente IS NOT NULL AND remitente <> ''
      GROUP BY remitente ORDER BY MAX(id) DESC LIMIT 3000`).catch(() => ({ rows: [] }))).rows : [];
    const ya = new Set(propios.map(x => x.c));
    const extra = [];
    for (const r of vistos) {
      const p = partir(r.remitente);
      if (!correoValido(p.correo) || ya.has(p.correo) || /no-?reply|mailer-daemon|postmaster/i.test(p.correo)) continue;
      ya.add(p.correo); extra.push({ c: p.correo, n: p.nombre, e: '', visto: true });
    }
    return { contactos: [...propios, ...extra], importados: propios.length, outlook: await estadoOutlook() };
  }
  async function importar(lista, u) {
    await preparar();
    if (!Array.isArray(lista) || !lista.length) throw Object.assign(new Error('El archivo no trae contactos con correo.'), { codigo: 400 });
    let nuevos = 0, actualizados = 0, malos = 0;
    for (const x of lista.slice(0, MAX_CONTACTOS)) {
      const correo = texto(x.correo, 200).toLowerCase();
      if (!correoValido(correo)) { malos++; continue; }
      const r = await client.query(`INSERT INTO contactos_correo (correo, nombre, empresa, origen) VALUES ($1, $2, $3, 'outlook')
        ON CONFLICT (correo) DO UPDATE SET nombre = CASE WHEN EXCLUDED.nombre <> '' THEN EXCLUDED.nombre ELSE contactos_correo.nombre END,
        empresa = CASE WHEN EXCLUDED.empresa <> '' THEN EXCLUDED.empresa ELSE contactos_correo.empresa END RETURNING (xmax = 0) AS nuevo`,
        [correo, texto(x.nombre, 120), texto(x.empresa, 120)]);
      if (r.rows[0].nuevo) nuevos++; else actualizados++;
    }
    await registrar(u, 'contactos_importar', 'empresa', '', '', '', `${nuevos} nuevos, ${actualizados} actualizados`).catch(() => {});
    return { ok: true, nuevos, actualizados, sin_correo: malos };
  }
  // Direcciones nuevas que alguien escribe al enviar (Para, CC, CCO) quedan guardadas para sugerirlas después.
  // No pisa nombres ni datos de los contactos que ya existen. Nunca guarda los buzones propios.
  async function recordar(lista, propios = []) {
    await preparar();
    const fuera = new Set(propios.map(x => String(x || '').toLowerCase()));
    const correos = [...new Set((lista || []).map(x => partir(x).correo))].filter(c => correoValido(c) && !fuera.has(c) && !/no-?reply|mailer-daemon|postmaster/i.test(c)).slice(0, 60);
    let nuevos = 0;
    for (const c of correos) nuevos += (await client.query("INSERT INTO contactos_correo (correo, origen) VALUES ($1, 'escrito') ON CONFLICT (correo) DO NOTHING", [c])).rowCount;
    return nuevos;
  }
  // ---------- Contactos traídos solos de Microsoft 365 (decisión del dueño, 2 dic) ----------
  // n8n (flujo «Contactos de Outlook», la misma credencial que lee los correos) devuelve, por buzón, los contactos guardados
  // y las direcciones a las que se escribió (Elementos enviados). Una vez al día y con el botón «Traer ahora».
  async function estadoOutlook() {
    await preparar();
    const f = (await client.query("SELECT valor FROM correo_extras_config WHERE clave = 'outlook_ultima'")).rows[0];
    try { return f ? JSON.parse(f.valor) : null; } catch (e) { return null; }
  }
  async function guardarEstadoOutlook(e) {
    await client.query("INSERT INTO correo_extras_config (clave, valor) VALUES ('outlook_ultima', $1) ON CONFLICT (clave) DO UPDATE SET valor = $1", [JSON.stringify(e)]);
  }
  async function guardarUno(correo, nombre, empresa, origen) {
    correo = texto(correo, 200).toLowerCase();
    if (!correoValido(correo) || /no-?reply|mailer-daemon|postmaster/i.test(correo)) return null;
    nombre = texto(nombre, 120); empresa = texto(empresa, 120);
    if (nombre.toLowerCase() === correo) nombre = '';
    // Lo que viene de la libreta de Outlook actualiza nombre y empresa; lo de Enviados solo llena si estaba vacío.
    const r = await client.query(`INSERT INTO contactos_correo (correo, nombre, empresa, origen) VALUES ($1, $2, $3, $4)
      ON CONFLICT (correo) DO UPDATE SET
        nombre = CASE WHEN EXCLUDED.nombre <> '' AND (contactos_correo.nombre = '' OR $4 = 'outlook') THEN EXCLUDED.nombre ELSE contactos_correo.nombre END,
        empresa = CASE WHEN EXCLUDED.empresa <> '' AND (contactos_correo.empresa = '' OR $4 = 'outlook') THEN EXCLUDED.empresa ELSE contactos_correo.empresa END
      RETURNING (xmax = 0) AS nuevo`, [correo, nombre, empresa, origen]);
    return r.rows[0].nuevo;
  }
  async function traerDeOutlook({ url, buzones, u, fetch: traer = fetch }) {
    await preparar();
    if (!url) throw Object.assign(new Error('Falta la dirección de n8n (config.js → n8n).'), { codigo: 400 });
    if (!buzones.length) throw Object.assign(new Error('No hay buzones de Microsoft 365 configurados.'), { codigo: 400 });
    const propios = new Set(buzones.map(b => b.toLowerCase()));
    const res = { fecha: new Date().toISOString(), buzones: [], nuevos: 0, revisados: 0, ok: true };
    for (const buzon of buzones) {
      const b = { buzon, contactos: 0, enviados: 0, avisos: [] };
      try {
        const control = new AbortController(), reloj = setTimeout(() => control.abort(), 120 * 1000);
        let r;
        try { r = await traer(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ buzon, top: 1000 }), signal: control.signal }); }
        finally { clearTimeout(reloj); }
        if (!r.ok) throw new Error(r.status === 404 ? 'n8n no tiene el flujo «Contactos de Outlook» activo.' : 'n8n respondió ' + r.status + '.');
        const d = await r.json();
        if (!d || d.ok !== true) throw new Error((d && d.error) || 'El flujo «Contactos de Outlook» no respondió bien.');
        for (const x of (d.contactos || []).slice(0, MAX_CONTACTOS)) { if (propios.has(String(x.correo || '').toLowerCase())) continue; const n = await guardarUno(x.correo, x.nombre, x.empresa, 'outlook'); if (n !== null) { b.contactos++; res.revisados++; if (n) res.nuevos++; } }
        for (const x of (d.enviados || []).slice(0, MAX_CONTACTOS)) { if (propios.has(String(x.correo || '').toLowerCase())) continue; const n = await guardarUno(x.correo, x.nombre, '', 'enviado'); if (n !== null) { b.enviados++; res.revisados++; if (n) res.nuevos++; } }
        b.avisos = (d.avisos || []).map(a => String(a).slice(0, 300)).slice(0, 5);
      } catch (e) {
        b.error = e.name === 'AbortError' ? 'Microsoft 365 tardó demasiado.' : (e.cause && e.cause.code === 'ECONNREFUSED') ? 'No se pudo conectar con n8n.' : e.message;
        res.ok = false;
      }
      res.buzones.push(b);
    }
    await guardarEstadoOutlook(res);
    if (u) await registrar(u, 'contactos_outlook', 'empresa', '', '', '', `${res.nuevos} nuevos de ${res.revisados}`).catch(() => {});
    return res;
  }
  async function vaciar(u) {
    await preparar();
    const r = await client.query('DELETE FROM contactos_correo');
    await registrar(u, 'contactos_vaciar', 'empresa', '', '', '', r.rowCount + ' borrados').catch(() => {});
    return { ok: true, borrados: r.rowCount };
  }

  async function manejar(req, res, url, u, { json, leerCuerpo, puede, outlook }) {
    const configura = puede('configurar_empresa') || puede('administrar_usuarios');
    try {
      if (url === '/api/textos-rapidos' && req.method === 'GET') return json(res, 200, { textos: await textos(), puede_editar: configura });
      if (url === '/api/textos-rapidos' && req.method === 'POST') {
        if (!configura) return json(res, 403, { error: 'No tienes permiso para cambiar los textos de la empresa.' });
        return json(res, 200, await guardarTextos(((await leerCuerpo(req)) || {}).textos, u));
      }
      if (url === '/api/textos-rapidos/agregar' && req.method === 'POST') {
        if (!configura) return json(res, 403, { error: 'No tienes permiso para agregar plantillas.' });
        return json(res, 200, await agregarTexto(await leerCuerpo(req), u));
      }
      if (url === '/api/contactos' && req.method === 'GET') return json(res, 200, await contactos());
      if (url === '/api/contactos/importar' && req.method === 'POST') {
        if (!configura) return json(res, 403, { error: 'No tienes permiso para importar contactos.' });
        return json(res, 200, await importar(((await leerCuerpo(req)) || {}).contactos, u));
      }
      if (url === '/api/contactos/outlook' && req.method === 'POST') {
        if (!configura) return json(res, 403, { error: 'No tienes permiso para traer contactos.' });
        if (!outlook) return json(res, 400, { error: 'Este panel no tiene n8n con Microsoft 365.' });
        return json(res, 200, await traerDeOutlook({ ...outlook(), u }));
      }
      if (url === '/api/contactos/vaciar' && req.method === 'POST') {
        if (!configura) return json(res, 403, { error: 'No tienes permiso.' });
        return json(res, 200, await vaciar(u));
      }
      return json(res, 404, { error: 'No existe esa ruta.' });
    } catch (e) { return json(res, e.codigo || 500, { error: e.codigo ? e.message : 'No se pudo completar: ' + e.message }); }
  }
  return { manejar, textos, contactos, importar, guardarTextos, agregarTexto, recordar, traerDeOutlook, estadoOutlook, _probar: { partir, correoValido } };
}

module.exports = { crearCorreoExtras, TEXTO_ENTREGA };
