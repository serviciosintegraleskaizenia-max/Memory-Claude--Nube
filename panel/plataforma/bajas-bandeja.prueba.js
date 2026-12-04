// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// «BAJA» desde la Bandeja (Chatwoot) (4 dic): el último mensaje del cliente es BAJA → se anota por su teléfono, se le confirma
// (si la IA está encendida en esa bandeja), queda una nota privada para el equipo y la IA no contesta. Chatwoot simulado; base meta_prueba.
const http = require('http');
const { Client } = require('pg');
const crearRedes = require('./redes.js');
const crearBajas = require('./bajas.js');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c && x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const enviados = []; let ultimo = 'BAJA', idUltimo = 3;
const srv = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => {
  const env = (d, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
  const ruta = req.url.replace(/^\/api\/v1\/accounts\/5/, '').split('?')[0];
  if (ruta === '/conversations/21' && req.method === 'GET') return env({ id: 21, meta: { sender: { id: 301, name: 'Ana', phone_number: '+51 987 000 111' } } });
  if (ruta === '/conversations/21/messages' && req.method === 'GET') return env({ payload: [
    { id: 1, message_type: 0, content: 'Hola, ¿precio del tour?', private: false },
    { id: 2, message_type: 1, content: 'Cuesta 50', private: false },
    { id: idUltimo, message_type: 0, content: ultimo, private: false }] });
  if (ruta === '/conversations/21/messages' && req.method === 'POST') { enviados.push(JSON.parse(b)); return env({ id: 900 + enviados.length }); }
  env({ message: 'no simulado ' + ruta }, 404);
}); }).listen(3993, '127.0.0.1');
(async () => {
  const client = new Client({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: 'meta_prueba' }); await client.connect();
  await client.query('DROP TABLE IF EXISTS empresas CASCADE'); await client.query('DROP TABLE IF EXISTS whatsapp_bajas');
  await client.query('CREATE TABLE empresas (id INT PRIMARY KEY, nombre TEXT, slug TEXT, base_datos TEXT, chatwoot JSONB, conocimiento_sedes TEXT)');
  const cw = modo => JSON.stringify({ url: 'http://127.0.0.1:3993', cuenta: 5, token: 'TOKEN-CW', bandejas: { 7: { modo, sede: '' } } });
  await client.query("INSERT INTO empresas VALUES (40, 'Agencia Prueba', 'agencia-prueba', NULL, $1, '')", [cw('responder')]);
  const bajas = crearBajas({ client });
  let iaLlamada = 0;
  const redes = crearRedes({ client, registrar: async () => {}, central: { activo: true, bajas }, conocimiento: { responder: async () => { iaLlamada++; return { respuesta: 'IA', tokens: {}, pasar_a_asesor: false, idioma: 'es' }; } } });
  await redes.preparar().catch(() => {});
  await redes._probar.atender(40, 7, 21);
  ok('BAJA desde la Bandeja: queda anotado con el teléfono del contacto', !!(await bajas.tiene('agencia-prueba', '51987000111')), await bajas.lista('agencia-prueba'));
  ok('… se le confirma al cliente (IA encendida) y queda nota privada para el equipo', enviados.some(m => !m.private && /ya no te enviaremos mensajes automáticos/.test(m.content)) && enviados.some(m => m.private && /pidió BAJA/.test(m.content)), enviados);
  ok('… y la IA no contesta ese mensaje', iaLlamada === 0, iaLlamada);
  // Bandeja con la IA apagada: igual se anota y queda la nota, pero no se responde solo
  await client.query('DELETE FROM whatsapp_bajas'); enviados.length = 0; idUltimo++;
  await client.query('UPDATE empresas SET chatwoot = $1 WHERE id = 40', [cw('apagado')]);
  await redes._probar.atender(40, 7, 21);
  ok('IA apagada: igual se anota la BAJA y el equipo ve la nota (sin respuesta automática)', !!(await bajas.tiene('agencia-prueba', '987000111')) && enviados.length === 1 && enviados[0].private, enviados);
  // ALTA
  ultimo = 'ALTA'; enviados.length = 0; idUltimo++;
  await client.query('UPDATE empresas SET chatwoot = $1 WHERE id = 40', [cw('responder')]);
  await redes._probar.atender(40, 7, 21);
  ok('ALTA desde la Bandeja: sale de la lista y se le confirma', !(await bajas.tiene('agencia-prueba', '51987000111')) && enviados.some(m => !m.private && /volverás a recibir/.test(m.content)), enviados);
  // Un mensaje normal sigue yendo a la IA
  ultimo = '¿Tienen tours mañana?'; enviados.length = 0; idUltimo++;
  await redes._probar.atender(40, 7, 21);
  ok('un mensaje normal sigue yendo a la IA', iaLlamada === 1, iaLlamada);
  await client.query('DROP TABLE IF EXISTS empresas CASCADE'); await client.query('DROP TABLE IF EXISTS whatsapp_bajas');
  await client.end(); srv.close();
  console.log(pasos.join('\n'));
  const todo = pasos.every(p => p.startsWith('OK'));
  console.log(todo ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(todo ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1); });
