// Uso: PGPASSWORD=... node panel/plataforma/correo-extras.prueba.js (base «panel_prueba»; necesita el módulo pg).
// Prueba de las plantillas, los contactos que se aprenden al enviar y los contactos de Outlook (flujo de n8n simulado:
// se ejecuta el código real del nodo «Respuesta al panel» con respuestas de Microsoft 365 inventadas).
const { Client } = require('pg');
const fs = require('fs'), path = require('path');
const { crearCorreoExtras } = require('./correo-extras.js');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));

// n8n simulado: ejecuta el nodo de código del flujo con lo que «devolvería» Microsoft 365.
const flujo = JSON.parse(fs.readFileSync(path.join(__dirname, '../../n8n/contactos-outlook.json'), 'utf8'));
const codigo = flujo.nodes.find(n => n.name === 'Respuesta al panel').parameters.jsCode;
function n8n(graph) {
  return async (url, op) => {
    const body = JSON.parse(op.body);
    const g = graph[body.buzon] || {};
    const nodos = { 'Pedido del panel': { json: { body } }, 'Microsoft 365: contactos': { json: g.contactos } };
    const $ = n => ({ first: () => nodos[n] });
    const salida = new Function('$', '$input', codigo)($, { first: () => ({ json: g.enviados }) });
    return { ok: true, status: 200, json: async () => salida[0].json };
  };
}

(async () => {
  const client = new Client({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: process.env.PGDATABASE || 'panel_prueba' });
  await client.connect();
  await client.query('DROP TABLE IF EXISTS textos_rapidos, contactos_correo, correo_extras_config');
  const aud = []; const x = crearCorreoExtras({ client, registrar: async (...a) => aud.push(a) });
  const u = { usuario: 'prueba' };

  // Plantillas (varios pedidos a la vez al abrir Responder: no deben cargarse dos veces)
  let t = (await Promise.all([x.textos(), x.contactos(), x.textos()]))[0];
  ok('plantillas por defecto: entrega de documentos + 4 nuevas', t.length === 5 && t[0].nombre === '📎 Entrega de documentos' && t.some(p => p.nombre === '🧾 Pedir datos de pasajeros (PAX)'), t.map(p => p.nombre));
  await x.guardarTextos(t.filter(p => p.nombre !== '👋 Saludo'), u);
  const y = crearCorreoExtras({ client, registrar: async () => {} });
  ok('si la empresa borra una plantilla, no vuelve sola', !(await y.textos()).some(p => p.nombre === '👋 Saludo'));
  await client.query("INSERT INTO textos_rapidos (nombre, texto, orden) SELECT nombre, texto, orden FROM textos_rapidos WHERE nombre = '✅ Reserva recibida'");
  const z = crearCorreoExtras({ client, registrar: async () => {} });
  ok('limpia plantillas repetidas exactas que hayan quedado', (await z.textos()).filter(p => p.nombre === '✅ Reserva recibida').length === 1);
  const r1 = await x.agregarTexto({ nombre: 'Cambio de hora', texto: 'Le informamos el cambio de hora.' }, u);
  ok('guardar lo escrito como plantilla nueva', r1.textos.some(p => p.nombre === 'Cambio de hora'));
  let e = null; try { await x.agregarTexto({ nombre: 'cambio de hora', texto: 'otro' }, u); } catch (er) { e = er; }
  ok('no deja repetir el nombre', e && e.codigo === 400, e && e.message);
  e = null; try { await x.agregarTexto({ nombre: 'Vacía', texto: '  ' }, u); } catch (er) { e = er; }
  ok('no deja guardar una plantilla vacía', e && e.codigo === 400);

  // Contactos que se aprenden al enviar
  const n = await x.recordar(['Ana <ana@agencia.com>', 'operaciones@somosviajepuntacana.com', 'no-reply@x.com', 'malo'], ['operaciones@somosviajepuntacana.com']);
  let c = await x.contactos();
  ok('al enviar: guarda la dirección nueva y no el buzón propio ni noreply', n === 1 && c.contactos.some(k => k.c === 'ana@agencia.com') && !c.contactos.some(k => /operaciones@|no-reply/.test(k.c)), c.contactos);

  // Contactos de Outlook
  const graph = {
    'operaciones@somosviajepuntacana.com': {
      contactos: { value: [{ displayName: 'Lisbeth Contreras', companyName: 'Over Turismo', emailAddresses: [{ address: 'LisContreras@overturismo.com', name: 'Lisbeth' }] },
        { displayName: 'Ana Ruiz', companyName: 'Agencia Ana', emailAddresses: [{ address: 'ana@agencia.com' }, { address: 'ana.reservas@agencia.com' }] }] },
      enviados: { value: [{ toRecipients: [{ emailAddress: { address: 'juan@viajes.com', name: 'Juan Pérez' } }], ccRecipients: [{ emailAddress: { address: 'operaciones@somosviajepuntacana.com', name: 'Op' } }] },
        { toRecipients: [{ emailAddress: { address: 'JUAN@viajes.com', name: 'JUAN@viajes.com' } }], bccRecipients: [{ emailAddress: { address: 'jefe@viajes.com', name: 'jefe@viajes.com' } }] }] }
    },
    'bookings@somosviajepuntacana.com': {
      contactos: { error: { message: '403 - Access is denied. Check credentials and try again.' } },
      enviados: { value: [{ toRecipients: [{ emailAddress: { address: 'viator@partners.com', name: 'Viator' } }] }] }
    }
  };
  const buzones = ['operaciones@somosviajepuntacana.com', 'bookings@somosviajepuntacana.com'];
  const r = await x.traerDeOutlook({ url: 'http://n8n/webhook/contactos-outlook', buzones, u, fetch: n8n(graph) });
  c = await x.contactos();
  const k = m => c.contactos.find(z => z.c === m);
  ok('Outlook: trae los contactos guardados con nombre y empresa', k('liscontreras@overturismo.com') && k('liscontreras@overturismo.com').n === 'Lisbeth Contreras' && k('liscontreras@overturismo.com').e === 'Over Turismo');
  ok('Outlook: un contacto con 2 correos guarda los 2; el que ya existía toma el nombre de Outlook', k('ana.reservas@agencia.com') && k('ana@agencia.com').n === 'Ana Ruiz');
  ok('Outlook: trae las direcciones de Enviados (Para, CC, CCO) sin repetir ni el buzón propio', k('juan@viajes.com') && k('juan@viajes.com').n === 'Juan Pérez' && k('jefe@viajes.com') && k('jefe@viajes.com').n === '' && !k('operaciones@somosviajepuntacana.com'));
  const bk = r.buzones.find(b => b.buzon.startsWith('bookings'));
  ok('Outlook: si falta el permiso de contactos, avisa y trae igual los enviados', k('viator@partners.com') && bk.avisos.some(a => /Contacts\.Read/.test(a)) && !bk.error, bk);
  ok('Outlook: cuenta nuevos y queda la última vez', r.ok && r.nuevos === 5 && r.revisados === 6 && (await x.estadoOutlook()).nuevos === 5 && c.outlook && c.outlook.fecha, { nuevos: r.nuevos, revisados: r.revisados });
  const r2 = await x.traerDeOutlook({ url: 'u', buzones, fetch: n8n(graph) });
  ok('Outlook: la segunda vez no duplica', r2.nuevos === 0 && (await x.contactos()).importados === c.importados);
  const r3 = await x.traerDeOutlook({ url: 'u', buzones: ['operaciones@somosviajepuntacana.com'], fetch: async () => ({ ok: false, status: 404 }) });
  ok('Outlook: si el flujo no está en n8n, lo dice claro', !r3.ok && /Contactos de Outlook/.test(r3.buzones[0].error), r3.buzones[0]);

  console.log(pasos.join('\n'));
  const fallas = pasos.filter(p => p.startsWith('FALLA')).length;
  console.log(`\n${pasos.length - fallas} de ${pasos.length} pasos bien`);
  await client.query('DROP TABLE IF EXISTS textos_rapidos, contactos_correo, correo_extras_config');
  await client.end(); process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
