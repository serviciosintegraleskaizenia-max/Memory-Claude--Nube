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
const MAX_TEXTOS = 20, MAX_CONTACTOS = 20000;
const correoValido = c => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(c);
const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

function crearCorreoExtras({ client, registrar }) {
  let listo = false;
  async function preparar() {
    if (listo) return;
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
    listo = true;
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
    return { contactos: [...propios, ...extra], importados: propios.length };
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
  async function vaciar(u) {
    await preparar();
    const r = await client.query('DELETE FROM contactos_correo');
    await registrar(u, 'contactos_vaciar', 'empresa', '', '', '', r.rowCount + ' borrados').catch(() => {});
    return { ok: true, borrados: r.rowCount };
  }

  async function manejar(req, res, url, u, { json, leerCuerpo, puede }) {
    const configura = puede('configurar_empresa') || puede('administrar_usuarios');
    try {
      if (url === '/api/textos-rapidos' && req.method === 'GET') return json(res, 200, { textos: await textos(), puede_editar: configura });
      if (url === '/api/textos-rapidos' && req.method === 'POST') {
        if (!configura) return json(res, 403, { error: 'No tienes permiso para cambiar los textos de la empresa.' });
        return json(res, 200, await guardarTextos(((await leerCuerpo(req)) || {}).textos, u));
      }
      if (url === '/api/contactos' && req.method === 'GET') return json(res, 200, await contactos());
      if (url === '/api/contactos/importar' && req.method === 'POST') {
        if (!configura) return json(res, 403, { error: 'No tienes permiso para importar contactos.' });
        return json(res, 200, await importar(((await leerCuerpo(req)) || {}).contactos, u));
      }
      if (url === '/api/contactos/vaciar' && req.method === 'POST') {
        if (!configura) return json(res, 403, { error: 'No tienes permiso.' });
        return json(res, 200, await vaciar(u));
      }
      return json(res, 404, { error: 'No existe esa ruta.' });
    } catch (e) { return json(res, e.codigo || 500, { error: e.codigo ? e.message : 'No se pudo completar: ' + e.message }); }
  }
  return { manejar, textos, contactos, importar, guardarTextos, recordar, _probar: { partir, correoValido } };
}

module.exports = { crearCorreoExtras, TEXTO_ENTREGA };
