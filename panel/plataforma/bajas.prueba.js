// «BAJA» en WhatsApp (4 dic): quien responde BAJA deja de recibir mensajes automáticos y plantillas; con ALTA vuelve.
// Correr con la Oficina de prueba en 3301 (base oficina_prueba, usuario prog). No sale ningún WhatsApp de verdad (no hay token en la prueba).
const crypto = require('crypto');
const { Client } = require('pg');
const crearBajas = require('./bajas');
const { esBaja, esAlta } = crearBajas;
const crearWhatsappAuto = require('./whatsapp-auto');
const B = 'http://127.0.0.1:3301';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
let cookie = '';
const api = async (ruta, cuerpo, cab = {}) => {
  const r = await fetch(B + ruta, { method: cuerpo === undefined ? 'GET' : 'POST', headers: { cookie, ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...cab }, body: cuerpo === undefined ? undefined : (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { code: r.status, d: await r.json().catch(() => ({})) };
};
(async () => {
  // 1) Palabras
  ok('reconoce BAJA, STOP, «Darme de baja», «No me escriban más»', ['BAJA', 'baja.', ' Stop ', 'Darme de baja', 'No me escriban más', 'ya no quiero recibir más mensajes'].every(esBaja));
  ok('… y ALTA / START para volver', ['ALTA', 'alta', 'Start'].every(esAlta));
  ok('no confunde «cancelar», «para», «baja el precio» ni una consulta', !['Cancelar', 'para', 'baja el precio', 'Quiero la baja de precio del tour', 'hola, quiero reservar'].some(t => esBaja(t) || esAlta(t)));

  const db = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await db.connect();
  const secretoAntes = (await db.query("SELECT valor FROM automatizacion_config WHERE clave = 'app_secret_whatsapp_enc'")).rows[0];
  const limpiar = async () => {
    await db.query("DELETE FROM whatsapp_bajas WHERE slug = 'baja-prueba'").catch(() => {});
    await db.query("DELETE FROM whatsapp_entrantes WHERE slug = 'baja-prueba'").catch(() => {});
    await db.query("DELETE FROM automatizacion_clientes WHERE slug = 'baja-prueba'");
    await db.query("DELETE FROM empresas WHERE slug = 'baja-prueba'");
  };
  await limpiar();
  await db.query(`INSERT INTO automatizacion_clientes (slug, nombre, perfil, estado) VALUES ('baja-prueba', 'Baja Prueba', '{"redes":{"whatsapp":{"numero_id":"999000111"}}}', 'activo')`);
  const emp = (await db.query("INSERT INTO empresas (slug, nombre, base_datos, puerto, sin_panel, administracion) VALUES ('baja-prueba', 'Baja Prueba', NULL, NULL, TRUE, 'kaizen') RETURNING id")).rows[0].id;
  let r = await api('/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  const SECRETO = 'abcdef0123456789abcdef0123456789';
  r = await api('/api/central/whatsapp/config/guardar', { app_secret: SECRETO });
  ok('se guarda la clave de la app (para firmar los avisos de prueba)', r.code === 200, r);

  // 2) Llega «BAJA» por el aviso de Meta (firmado)
  const aviso = async (id, de, textoMsg) => {
    const cuerpo = JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: '999000111' }, contacts: [{ wa_id: de, profile: { name: 'Ana' } }], messages: [{ id, from: de, type: 'text', text: { body: textoMsg } }] } }] }] });
    const firma = 'sha256=' + crypto.createHmac('sha256', SECRETO).update(cuerpo).digest('hex');
    const c = cookie; cookie = '';
    const out = await api('/api/whatsapp/webhook', cuerpo, { 'x-hub-signature-256': firma });
    cookie = c; return out;
  };
  r = await aviso('wamid.baja1', '51987654321', 'BAJA');
  let fila = (await db.query("SELECT telefono, canal, texto FROM whatsapp_bajas WHERE slug = 'baja-prueba'")).rows[0];
  ok('un «BAJA» que llega por WhatsApp queda anotado para esa empresa', r.code === 200 && fila && fila.telefono === '51987654321' && fila.canal === 'whatsapp', { r, fila });
  r = await aviso('wamid.normal1', '51911111111', 'Hola, ¿tienen tours mañana?');
  ok('un mensaje normal no da de baja a nadie', !(await db.query("SELECT 1 FROM whatsapp_bajas WHERE slug = 'baja-prueba' AND telefono = '51911111111'")).rowCount);
  const aud = (await db.query("SELECT accion FROM auditoria WHERE accion = 'wa_baja' AND fecha > NOW() - INTERVAL '1 minute'").catch(() => ({ rows: [] }))).rows;
  ok('queda en la auditoría', aud.length >= 1, aud);

  // 3) Ninguna plantilla sale a quien pidió BAJA (aunque se escriba sin el 51)
  r = await api('/api/central/whatsapp/enviar', { numero_id: '999000111', destino: '987654321', plantilla: 'encuesta_servicio', variables: ['Ana', 'tour'] });
  ok('enviar una plantilla a quien pidió BAJA → no (409, con el motivo)', r.code === 409 && /pidió BAJA/.test(r.d.error), r);
  r = await api('/api/central/whatsapp/enviar', { numero_id: '999000111', destino: '51911111111', plantilla: 'encuesta_servicio', variables: ['Luis', 'tour'] });
  ok('a otro cliente sí se intenta (aquí falla solo por no tener token de prueba)', r.code !== 409, r);

  // 4) WhatsApp automático (bienvenidas, recordatorios, encuestas, envíos a mano) también lo salta
  const bajas = crearBajas({ client: db });
  const envios = [];
  const wa = crearWhatsappAuto({ client: db, registrar: async () => {}, A: null, enviarPlantilla: async f => { envios.push(f); return { ok: true }; }, bajas });
  await wa.preparar();
  await db.query("INSERT INTO wa_auto (empresa_id, activo, numero_id) VALUES ($1, TRUE, '999000111') ON CONFLICT (empresa_id) DO UPDATE SET activo = TRUE, numero_id = '999000111'", [emp]).catch(() => {});
  const a = { numero_id: '999000111', idioma: 'es_PE' };
  const enviar = wa._probar && wa._probar.enviar;
  if (enviar) {
    const x = await enviar(emp, a, { tipo: 'encuesta', ref: 'prueba-baja', destino: '+51 987 654 321', plantilla: 'encuesta_servicio', variables: ['Ana', 'tour'] });
    ok('WhatsApp automático: a quien pidió BAJA no le sale (saltado)', x.saltado && /BAJA/.test(x.saltado) && envios.length === 0, x);
  } else {
    const pant = await wa.datosPantalla(emp);
    ok('WhatsApp automático: la pantalla lista a quien pidió BAJA (sin mostrar el número completo)', (pant.bajas || []).length === 1 && /…/.test(pant.bajas[0].telefono), pant.bajas);
  }
  const pant = await wa.datosPantalla(emp);
  ok('pantalla de Oficina: lista de BAJA con el número tapado', (pant.bajas || []).length === 1 && pant.bajas[0].telefono === '5198…321', pant.bajas);

  // 5) ALTA lo vuelve a dejar recibir
  r = await aviso('wamid.alta1', '51987654321', 'ALTA');
  ok('«ALTA» lo quita de la lista', !(await bajas.tiene('baja-prueba', '51987654321')), null);
  r = await api('/api/central/whatsapp/enviar', { numero_id: '999000111', destino: '51987654321', plantilla: 'encuesta_servicio', variables: ['Ana', 'tour'] });
  ok('… y ya no se bloquea por BAJA', r.code !== 409, r);

  await db.query("DELETE FROM wa_auto WHERE empresa_id = $1", [emp]).catch(() => {});
  await limpiar();
  if (secretoAntes) await db.query("UPDATE automatizacion_config SET valor = $1 WHERE clave = 'app_secret_whatsapp_enc'", [secretoAntes.valor]);
  else await db.query("DELETE FROM automatizacion_config WHERE clave = 'app_secret_whatsapp_enc'");
  await db.end();
  console.log(pasos.join('\n'));
  const todo = pasos.every(p => p.startsWith('OK'));
  console.log(todo ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(todo ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1); });
