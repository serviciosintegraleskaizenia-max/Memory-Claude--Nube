// Uso: PGPASSWORD=... node panel/plataforma/redes-bandeja.prueba.js (bases «meta_prueba» y «sv_prueba»; necesita el módulo pg).
// Prueba de la Bandeja con ficha (redes.js + redes-crm.js) con un Chatwoot simulado: lista de conversaciones, mensajes,
// responder, nota privada, cerrar, y la ficha del CRM (buscar por teléfono, crear desde la bandeja). Nada sale a Chatwoot de verdad.
const http = require('http');
const { Client } = require('pg');
const crearRedes = require('./redes.js');
const crearRedesCrm = require('./redes-crm.js');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));

const enviados = [], estados = [];
const ahora = Math.floor(Date.now() / 1000);
http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => {
  const r = new URL(req.url, 'http://x'), ruta = r.pathname.replace('/api/v1/accounts/5', '');
  const env = (d, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
  if (req.headers.api_access_token !== 'TOKEN-CW') return env({ message: 'no autorizado' }, 401);
  if (ruta === '/inboxes') return env({ payload: [{ id: 1, name: 'Instagram Kaizen', channel_type: 'Channel::Instagram' }, { id: 2, name: 'WhatsApp PUJ', channel_type: 'Channel::Whatsapp' }] });
  if (ruta === '/conversations' && req.method === 'GET') return env({ data: { meta: {}, payload: [
    { id: 11, inbox_id: 1, status: 'open', unread_count: 2, labels: ['asesor'], last_activity_at: ahora - 60, meta: { sender: { id: 101, name: 'Luis Gómez', identifier: 'ig-luis' }, assignee: { name: 'Ana' } }, messages: [{ content: '¿Cuánto cuesta?', message_type: 0 }] },
    { id: 12, inbox_id: 2, status: 'open', unread_count: 0, labels: [], last_activity_at: ahora - 3600, meta: { sender: { id: 102, name: 'Marta Díaz', phone_number: '+1 809-555-1234' } }, messages: [{ content: 'Gracias', message_type: 1 }] }] } });
  if (ruta === '/conversations/11' && req.method === 'GET') return env({ id: 11, status: 'open', meta: { sender: { id: 101, name: 'Luis Gómez', identifier: 'ig-luis' } } });
  if (ruta === '/conversations/11/messages' && req.method === 'GET') return env({ payload: [
    { id: 1, content: 'Hola', message_type: 0, created_at: ahora - 30 * 3600, sender: { name: 'Luis' } },
    { id: 2, content: 'conversación asignada', message_type: 2, created_at: ahora - 29 * 3600 },
    { id: 3, content: 'Nota interna', message_type: 1, private: true, created_at: ahora - 28 * 3600, sender: { name: 'Ana' } },
    { id: 4, content: '', message_type: 0, created_at: ahora - 26 * 3600, attachments: [{ data_url: 'https://redes/foto.jpg', file_type: 'image' }] }] });
  if (ruta === '/conversations/11/messages' && req.method === 'POST') { const x = JSON.parse(b); enviados.push(x); return env({ id: 900 + enviados.length }); }
  if (ruta === '/conversations/11/toggle_status') { estados.push(JSON.parse(b)); return env({ ok: true }); }
  env({ message: 'no simulado ' + ruta }, 404);
}); }).listen(3992, '127.0.0.1');

(async () => {
  const cfg = db => ({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: db });
  const client = new Client(cfg(process.env.PGDATABASE || 'meta_prueba')); await client.connect();
  const sv = new Client(cfg('sv_prueba')); await sv.connect();
  const tablas = 'crm_historial, crm_mensajes, crm_seguimientos, crm_citas, crm_contactos, crm_etapas, crm_config';
  await client.query('DROP TABLE IF EXISTS empresas CASCADE'); await sv.query(`DROP TABLE IF EXISTS ${tablas} CASCADE`);
  await client.query('CREATE TABLE empresas (id INT PRIMARY KEY, nombre TEXT, slug TEXT, base_datos TEXT, chatwoot JSONB, conocimiento_sedes TEXT)');
  await client.query("INSERT INTO empresas VALUES (28, 'Somos Viajes', 'somosviajes', 'sv_prueba', $1, 'Punta Cana')", [JSON.stringify({ url: 'http://127.0.0.1:3992', cuenta: 5, token: 'TOKEN-CW', publico: 'https://redes.prueba' })]);
  await require('./crm.js')({ client: sv, cuenta: { tiene: async () => true }, registrar: async () => {}, chatwoot: () => null, claveIA: () => null, enviarPlantilla: async () => {} }).preparar();
  const auditoria = []; const registrar = async (...a) => auditoria.push(a);
  const redes = crearRedes({ client, registrar, central: { activo: true }, conocimiento: {} });
  const crm = crearRedesCrm({ client, registrar, A: { conEmpresa: async (e, fn) => fn(sv) } });
  const u = { usuario: 'kaizen', grupo: 'Programador' };
  const llamar = async (mod, metodo, ruta, cuerpo) => { const out = {}; try { await mod.manejarOficina({ method: metodo, url: ruta }, {}, ruta.split('?')[0], u, { json: (r, c, d) => { out.code = c; out.d = d; }, leerCuerpo: async () => cuerpo || {} }); } catch (e) { out.code = e.codigo || 500; out.d = { error: e.message }; } return out; };

  let r = await llamar(redes, 'GET', '/api/oficina/redes/conversaciones?empresa=28');
  const c11 = r.d.conversaciones.find(c => c.id === 11), c12 = r.d.conversaciones.find(c => c.id === 12);
  ok('lista: conversaciones abiertas con bandeja, canal, no leídos, asignado, etiquetas y último mensaje', r.code === 200 && c11.bandeja === 'Instagram Kaizen' && c11.canal === 'Instagram'
    && c11.no_leidos === 2 && c11.asignado === 'Ana' && c11.etiquetas[0] === 'asesor' && c11.ultimo.de === 'cliente' && c12.contacto.telefono === '+1 809-555-1234', r.d);
  r = await llamar(redes, 'GET', '/api/oficina/redes/conversaciones?empresa=28&q=marta');
  ok('búsqueda en la lista', r.d.conversaciones.length === 1 && r.d.conversaciones[0].id === 12);
  r = await llamar(redes, 'GET', '/api/oficina/redes/conversacion?empresa=28&id=11');
  ok('conversación: mensajes en orden, sin los avisos del sistema, con notas privadas y adjuntos', r.code === 200 && r.d.mensajes.length === 3 && r.d.mensajes[1].privado && r.d.mensajes[2].adjuntos[0].url === 'https://redes/foto.jpg', r.d.mensajes);
  ok('conversación: horas desde el último mensaje del cliente (para la regla de 24 h) y enlace a Chatwoot', r.d.horas_desde_cliente === 26 && /redes\.prueba\/app\/accounts\/5\/conversations\/11$/.test(r.d.enlace), r.d.horas_desde_cliente);
  r = await llamar(redes, 'POST', '/api/oficina/redes/responder', { empresa_id: 28, id: 11, texto: '' });
  ok('responder vacío: no', r.code === 400);
  r = await llamar(redes, 'POST', '/api/oficina/redes/responder', { empresa_id: 28, id: 11, texto: 'Hola Luis, cuesta USD 89.' });
  ok('responder: sale como mensaje al cliente', r.code === 200 && enviados[0].content === 'Hola Luis, cuesta USD 89.' && enviados[0].message_type === 'outgoing' && enviados[0].private === false);
  r = await llamar(redes, 'POST', '/api/oficina/redes/responder', { empresa_id: 28, id: 11, texto: 'Ojo: pidió descuento', privado: true });
  ok('nota privada: no le llega al cliente', r.code === 200 && enviados[1].private === true);
  r = await llamar(redes, 'POST', '/api/oficina/redes/conversacion/estado', { empresa_id: 28, id: 11, estado: 'resolved' });
  ok('cerrar la conversación', r.code === 200 && estados[0].status === 'resolved');
  ok('todo queda en la auditoría', ['redes_responder', 'redes_nota', 'redes_estado'].every(t => auditoria.some(a => a[1] === t)));

  // Ficha del CRM
  r = await llamar(crm, 'GET', '/api/oficina/redes-crm/ficha?empresa=28&conv=12&telefono=%2B1%20809-555-1234');
  ok('ficha: si no está en el CRM, lo dice y trae las etapas', r.code === 200 && r.d.contacto === null && r.d.etapas.length === 5, r.d);
  r = await llamar(crm, 'POST', '/api/oficina/redes-crm/crear', { empresa_id: 28, conv: 12, canal: 'Whatsapp', nombre: 'Marta Díaz', telefono: '+1 809-555-1234', bandeja: 'WhatsApp PUJ' });
  ok('crear desde la bandeja: entra al CRM con canal WhatsApp, teléfono y la conversación', r.code === 200 && (await sv.query("SELECT canal, telefono, conv_id FROM crm_contactos WHERE id = $1", [r.d.id])).rows[0].conv_id === '12');
  r = await llamar(crm, 'GET', '/api/oficina/redes-crm/ficha?empresa=28&telefono=18095551234');
  ok('ficha: lo encuentra por teléfono aunque tenga espacios y guiones', r.d.contacto && r.d.contacto.nombre === 'Marta Díaz' && r.d.contacto.origen === 'whatsapp' && r.d.historial.length >= 1, r.d.contacto);
  r = await llamar(crm, 'GET', '/api/oficina/redes-crm/ficha?empresa=28&conv=12');
  ok('ficha: lo encuentra por la conversación', r.d.contacto && r.d.contacto.nombre === 'Marta Díaz');

  console.log(pasos.join('\n'));
  const fallas = pasos.filter(p => p.startsWith('FALLA')).length;
  console.log(`\n${pasos.length - fallas} de ${pasos.length} pasos bien`);
  await client.query('DROP TABLE IF EXISTS empresas CASCADE'); await sv.query(`DROP TABLE IF EXISTS ${tablas} CASCADE`);
  await client.end(); await sv.end(); process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
