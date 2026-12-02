// Uso: con el panel en http://127.0.0.1:3120 (PANEL_CLIENTE_INTERNO=clave-interna-de-prueba-123, PANEL_CLIENTE_OPENROUTER=http://127.0.0.1:3399/chat,
// base vacía desk_prueba) y los servicios falsos de desk-falsos.prueba.js encendidos: node desk.prueba.js
// Prueba de la API de Zentralia Desk (servidor en 3120, Chatwoot falso 3398, IA falsa 3399).
const { Client } = require('pg');
const B = 'http://127.0.0.1:3120', INT = 'clave-interna-de-prueba-123';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined && !c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion() {
  let cookies = {};
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(B + ruta, { method: metodo, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined, redirect: 'manual' });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const [k, v] = kv.split('='); cookies[k] = v; }
    return { code: r.status, d: await r.json().catch(() => ({})), h: r.headers };
  };
}
const interno = async (ruta, cuerpo) => { const r = await fetch(B + ruta, { method: cuerpo ? 'POST' : 'GET', headers: { 'x-clave-interna': INT, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); return { code: r.status, d: await r.json() }; };
(async () => {
  const db = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await db.connect();
  let r = await interno('/api/interno/cuenta', { usuario: 'kaizen', clave: 'ClaveKaizen123', nombre: 'Kaizen Consulting' });
  ok('crear cuenta kaizen', r.code === 200, r.d);
  await interno('/api/interno/cuenta', { usuario: 'pex', clave: 'ClavePex12345', nombre: 'PEX' });
  r = await interno('/api/interno/configurar', { usuario: 'kaizen', ia: { clave: 'sk-falsa' }, desk: { activo: true, modelo: 'software', chatwoot: { url: 'http://127.0.0.1:3398', cuenta: 1, token: 'token-cw-prueba' } } });
  ok('Oficina enciende el Desk con modelo y Chatwoot', r.code === 200 && r.d.estado.desk.activo && r.d.estado.desk.chatwoot.conectado && r.d.estado.desk.modelo === 'software', r.d);
  const cfg = (await db.query("SELECT desk_config FROM cuentas WHERE usuario = 'kaizen'")).rows[0].desk_config;
  ok('el token de Chatwoot se guarda cifrado', cfg.chatwoot.token_enc && !JSON.stringify(cfg).includes('token-cw-prueba'), cfg);
  const prods = (await db.query("SELECT count(*)::int n FROM desk_datos d JOIN cuentas c ON c.id = d.cuenta_id WHERE c.usuario = 'kaizen' AND coleccion = 'productos'")).rows[0].n;
  ok('se carga el catálogo base del modelo (sin precios)', prods === 5, prods);
  // dueño
  const D = sesion();
  r = await D('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
  ok('el dueño entra y lo manda al Desk', r.code === 200 && r.d.desk === true, r.d);
  r = await D('GET', '/');
  ok('la página principal redirige a /desk', r.code === 302 && r.h.get('location') === '/desk', r.code);
  r = await D('GET', '/api/desk/yo');
  ok('yo: dueño gerente con todas las partes', r.code === 200 && r.d.yo.rol === 'gerente' && r.d.yo.es_dueno && r.d.chatwoot && r.d.ia_conectada && r.d.empresa.modelo.n === 'Venta de software', r.d);
  // PEX no tiene Desk: entra al panel de siempre
  const P = sesion(); r = await P('POST', '/api/login', { usuario: 'pex', clave: 'ClavePex12345' });
  ok('PEX entra al panel de siempre (sin Desk)', r.code === 200 && r.d.desk === false, r.d);
  r = await P('GET', '/api/desk/yo'); ok('PEX no puede usar el Desk', r.code === 401, r.code);
  // datos
  r = await D('PUT', '/api/desk/datos/clientes/c1', { n: 'Rosa Huamán', tel: '+51987654321', etapa: 1, canal: 'wa', creado: new Date().toISOString() });
  ok('guardar cliente', r.code === 200, r.d);
  r = await D('PUT', '/api/desk/datos/nomina/n1', { n: 'Zaida Paredes', pago: 650, costo: 708.5, frec: 'Mensual', dia: '30', cuentas: [{ tipo: 'Yape', dato: '987 111 222', titular: 'Zaida', pri: true }] });
  ok('guardar trabajador en nómina', r.code === 200, r.d);
  const nom = (await db.query("SELECT datos FROM desk_datos WHERE coleccion = 'nomina' AND id = 'n1'")).rows[0].datos;
  ok('las cuentas de la nómina se guardan cifradas', !JSON.stringify(nom).includes('987 111 222') && nom.cuentas_enc, nom);
  r = await D('GET', '/api/desk/datos');
  ok('el gerente lee la nómina con la cuenta', r.d.colecciones.nomina[0].cuentas[0].dato === '987 111 222', r.d.colecciones.nomina);
  r = await D('PUT', '/api/desk/datos/config/etapas', { valor: [{ n: 'Nuevo', c: '#fff' }] }); ok('guardar ajuste etapas', r.code === 200, r.d);
  r = await D('PUT', '/api/desk/datos/config/inventado', { valor: 1 }); ok('ajuste desconocido rechazado', r.code === 400, r.d);
  r = await D('PUT', '/api/desk/datos/hackeo/x', { a: 1 }); ok('colección desconocida rechazada', r.code === 403, r.d);
  r = await D('PUT', '/api/desk/datos/clientes/' + 'x'.repeat(5), { n: 'y'.repeat(500 * 1024) }); ok('registro gigante rechazado', r.code === 413, r.code);
  // trabajadores
  r = await D('POST', '/api/desk/usuarios', { n: 'Zaida Paredes', usuario: 'zaida.kaizen', clave: 'ZaidaClave123', rol: 'citas', cargo: 'Secretaria' });
  ok('crear trabajadora (rol citas)', r.code === 200 && r.d.usuario.mods.includes('agenda'), r.d);
  const zid = r.d.usuario.id;
  r = await D('POST', '/api/desk/usuarios', { n: 'Otra', usuario: 'kaizen', clave: 'ClaveClave123' }); ok('usuario repetido (choca con la cuenta) rechazado', r.code === 400, r.d);
  r = await D('POST', '/api/desk/usuarios', { n: 'Luis Pérez', usuario: 'luis.kaizen', clave: 'LuisClave1234', rol: 'admin' }); const lid = r.d.usuario.id;
  ok('crear administrativo', r.code === 200, r.d);
  const Z = sesion();
  r = await Z('POST', '/api/login', { usuario: 'zaida.kaizen', clave: 'mala' }); ok('clave mala rechazada', r.code === 401, r.d);
  r = await Z('POST', '/api/login', { usuario: 'zaida.kaizen', clave: 'ZaidaClave123' }); ok('la trabajadora entra al Desk', r.code === 200 && r.d.desk, r.d);
  r = await Z('GET', '/api/desk/datos');
  ok('la secretaria ve clientes y citas, no ventas ni nómina', r.d.colecciones.clientes && r.d.colecciones.citas && !r.d.colecciones.ventas && !r.d.colecciones.nomina && !r.d.colecciones.fichas, Object.keys(r.d.colecciones));
  r = await Z('PUT', '/api/desk/datos/ventas/v1', { n: 'V-0001', total: 10 }); ok('la secretaria no puede crear ventas', r.code === 403, r.code);
  r = await Z('PUT', '/api/desk/datos/citas/ci1', { f: '2026-12-10', t: '10:00', txt: 'Demo' }); ok('la secretaria guarda una cita', r.code === 200, r.d);
  r = await Z('PUT', '/api/desk/datos/config/empresa', { valor: { nombre: 'X' } }); ok('la secretaria no cambia los datos de la empresa', r.code === 403, r.code);
  r = await Z('POST', '/api/desk/usuarios', { n: 'X', usuario: 'xx.kaizen', clave: 'ClaveClave123' }); ok('la secretaria no crea usuarios', r.code === 403, r.code);
  r = await Z('GET', '/api/desk/bandeja'); ok('sin la Bandeja no ve conversaciones', r.code === 403, r.code);
  const L = sesion(); await L('POST', '/api/login', { usuario: 'luis.kaizen', clave: 'LuisClave1234' });
  r = await L('GET', '/api/desk/datos'); ok('administración ve la nómina', !!r.d.colecciones.nomina && r.d.colecciones.nomina[0].cuentas.length === 1 && !r.d.colecciones.fichas, Object.keys(r.d.colecciones));
  // permisos al vuelo
  r = await D('PUT', '/api/desk/usuarios/' + zid, { n: 'Zaida Paredes', rol: 'personal', mods: ['inicio', 'agenda', 'bandeja'] }); ok('el gerente le da la Bandeja', r.code === 200, r.d);
  r = await Z('GET', '/api/desk/bandeja'); ok('ahora ve la Bandeja (3 abiertas en el falso: 2)', r.code === 200 && r.d.conectado && r.d.conversaciones.length === 2, r.d);
  const c11 = r.d.conversaciones.find(c => c.id === 11), c12 = r.d.conversaciones.find(c => c.id === 12);
  ok('canales y estado de IA bien leídos', c11.canal === 'wa' && c12.canal === 'ig' && c11.ia === true && c12.ia === false && c11.sin_leer === 2 && c11.tel === '+51987654321', [c11, c12]);
  r = await Z('GET', '/api/desk/bandeja/11'); ok('mensajes de la conversación', r.code === 200 && r.d.mensajes.length === 3 && r.d.mensajes[0].quien === 'c' && r.d.mensajes[1].quien === 'y' && r.d.mensajes[2].adjuntos[0].tipo === 'image', r.d);
  r = await Z('POST', '/api/desk/bandeja/11/enviar', { texto: 'Hola Rosa, te paso la cotización' }); ok('responder', r.code === 200, r.d);
  r = await Z('POST', '/api/desk/bandeja/11/enviar', { texto: 'Nota para el equipo', privado: true }); ok('nota interna', r.code === 200, r.d);
  r = await Z('POST', '/api/desk/bandeja/11/enviar', { texto: 'Te mando el PDF', archivo: { nombre: 'cotizacion.pdf', datos: 'data:application/pdf;base64,JVBERi0xLjQK' } }); ok('enviar adjunto', r.code === 200, r.d);
  r = await Z('POST', '/api/desk/bandeja/11/ia', { encendida: false }); ok('apagar la IA en la conversación (etiqueta humano)', r.code === 200 && r.d.ia === false, r.d);
  r = await Z('POST', '/api/desk/bandeja/11/asignar', { agente: 7 }); ok('asignar', r.code === 200, r.d);
  r = await Z('POST', '/api/desk/bandeja/11/estado', { estado: 'resolved' }); ok('cerrar conversación', r.code === 200, r.d);
  r = await Z('POST', '/api/desk/bandeja-contacto/501', { nombre: 'Rosa H.', tel: '+51 987 654 321' }); ok('actualizar contacto', r.code === 200, r.d);
  const fx = await (await fetch('http://127.0.0.1:3398/__enviados')).json();
  ok('Chatwoot recibió todo', fx.enviados.length === 3 && fx.enviados[0].content === 'Hola Rosa, te paso la cotización' && fx.enviados[1].private === true && fx.enviados[2].multipart && fx.enviados[2].tieneArchivo && fx.estado.etiquetas11.includes('humano') && fx.estado.asignado11 === 7 && fx.estado.estado11 === 'resolved' && fx.estado.contacto501.phone_number === '+51987654321', fx);
  r = await D('GET', '/api/desk/metricas?dias=30'); ok('métricas del gerente', r.code === 200 && r.d.cuenta.conversations_count === 42, r.d);
  // chat del equipo
  r = await Z('POST', '/api/desk/chat/grupo', { texto: 'Hola equipo' }); ok('chat: mensaje al grupo', r.code === 200, r.d);
  const sala = 'dm:' + [zid, lid].sort((a, b) => a - b).join(':');
  r = await Z('POST', '/api/desk/chat/' + sala, { texto: 'Hola Luis' }); ok('chat: mensaje directo', r.code === 200, r.d);
  r = await D('GET', '/api/desk/chat/' + sala); ok('el gerente no lee mensajes directos ajenos', r.code === 403, r.code);
  r = await L('GET', '/api/desk/chat'); ok('Luis ve 2 salas sin leer', r.d.salas.length === 2 && r.d.salas.every(s => s.sin_leer === 1), r.d);
  r = await L('GET', '/api/desk/chat/' + sala); ok('Luis lee su mensaje', r.d.mensajes[0].texto === 'Hola Luis', r.d);
  r = await L('GET', '/api/desk/chat'); ok('y queda leído', r.d.salas.find(s => s.sala === sala).sin_leer === 0, r.d);
  r = await Z('POST', '/api/desk/archivos', { nombre: 'voz.webm', datos: 'data:audio/webm;base64,GkXfo0AgQoaBAUL3gQFC8oEEQvOBCEKCQAR3ZWJtQoeBAkKFgQIYU4BnQI0VSalmQCgq17FAAw9CQE2AQAZ3aGFtbXlXQUAGd2hhbW15', ambito: 'chat:' + sala });
  ok('subir nota de voz', r.code === 200 && r.d.id, r.d); const voz = r.d.id;
  r = await Z('POST', '/api/desk/chat/' + sala, { tipo: 'voz', archivo_id: voz }); ok('enviar nota de voz', r.code === 200, r.d);
  r = await Z('POST', '/api/desk/chat/grupo', { tipo: 'voz', archivo_id: voz }); ok('no se puede reusar un archivo de otra sala', r.code === 400, r.d);
  let rr = await fetch(B + '/api/desk/archivos/' + voz); ok('archivo sin sesión: no', rr.status === 401, rr.status);
  // ficha del trabajador y borrado
  r = await D('POST', '/api/desk/archivos', { nombre: 'dni.png', datos: 'data:image/png;base64,iVBORw0KGgo=', ambito: 'ficha:u' + zid }); const dni = r.d.id;
  r = await D('PUT', '/api/desk/datos/fichas/u' + zid, { tel: '999', docs: [{ k: 'docA', id: dni }] }); ok('ficha con documento', r.code === 200, r.d);
  r = await L('GET', '/api/desk/archivos/' + dni); ok('administración no ve el DNI', r.code === 404, r.code);
  r = await D('DELETE', '/api/desk/usuarios/' + zid); ok('quitar trabajadora', r.code === 200, r.d);
  const quedan = (await db.query("SELECT (SELECT count(*) FROM desk_datos WHERE coleccion='fichas' AND id=$1)::int f, (SELECT count(*) FROM desk_archivos WHERE id=$2)::int a", ['u' + zid, dni])).rows[0];
  ok('se borra su ficha y sus documentos', quedan.f === 0 && quedan.a === 0, quedan);
  r = await Z('GET', '/api/desk/yo'); ok('su sesión ya no sirve', r.code === 401, r.code);
  // IA
  r = await D('POST', '/api/desk/ia', { parte: 'impuestos', pregunta: '¿Cuánto IGV pago?', contexto: 'Cobrado 100' }); ok('IA responde con los datos', r.code === 200 && /con datos/.test(r.d.texto), r.d);
  r = await D('PUT', '/api/desk/datos/config/ia', { valor: { general: true, mods: { impuestos: false } } });
  r = await D('POST', '/api/desk/ia', { parte: 'impuestos', pregunta: 'hola' }); ok('IA apagada en una parte', r.code === 403, r.d);
  r = await D('POST', '/api/desk/ia/imagen', { descripcion: 'tomates' }); ok('crear imagen con IA', r.code === 200 && /^data:image\/png/.test(r.d.imagen), r.d);
  r = await L('POST', '/api/desk/fiscal', { proveedor: 'PSE Prueba', usuario: 'u', clave: 'secreto-fiscal', serie: 'B001' }); ok('administración guarda datos fiscales', r.code === 200, r.d);
  const cf = (await db.query("SELECT desk_config FROM cuentas WHERE usuario = 'kaizen'")).rows[0].desk_config;
  ok('clave fiscal cifrada', !JSON.stringify(cf).includes('secreto-fiscal'), cf.fiscal);
  // mantenimiento y Oficina
  r = await interno('/api/interno/desk-mantenimiento', { usuario: 'kaizen', mant_usuario: 'soporte.kaizen', clave: 'Mantenimiento123' }); ok('usuario de mantenimiento', r.code === 200, r.d);
  const M = sesion(); r = await M('POST', '/api/login', { usuario: 'soporte.kaizen', clave: 'Mantenimiento123' }); ok('mantenimiento entra', r.d.desk, r.d);
  r = await D('GET', '/api/desk/usuarios'); ok('mantenimiento no aparece en Equipo', !r.d.usuarios.some(u => u.usuario === 'soporte.kaizen'), r.d.usuarios.map(u => u.usuario));
  r = await interno('/api/interno/estado?usuario=kaizen'); ok('Oficina ve el estado del Desk', r.d.desk.activo && r.d.desk.usuarios === 2 && r.d.desk.ia_usos_mes >= 2, r.d.desk);
  r = await interno('/api/interno/configurar', { usuario: 'kaizen', desk: { activo: false } }); r = await D('GET', '/api/desk/yo'); ok('Oficina apaga el Desk y se cierran las sesiones', r.code === 401, r.code);
  await interno('/api/interno/configurar', { usuario: 'kaizen', desk: { activo: true } });
  r = await D('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' }); r = await D('POST', '/api/logout'); r = await D('GET', '/api/desk/yo'); ok('cerrar sesión cierra también el Desk', r.code === 401, r.code);
  console.log(pasos.join('\n')); console.log(pasos.filter(p => p.startsWith('FALLA')).length ? 'HAY FALLAS' : 'TODO OK ' + pasos.length);
  await db.end();
})().catch(e => { console.error(pasos.join('\n')); console.error(e); process.exit(1); });
