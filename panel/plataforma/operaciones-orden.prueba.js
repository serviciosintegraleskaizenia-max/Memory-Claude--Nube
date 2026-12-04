// Operaciones ordenada (3 dic): reserva de cortesía, base de clientes con historial, buscar por número, archivo por cliente/agencia/fecha
// y editable, agencias con precios por tipo y país (Excel), y Configuración solo para el Programador.
// Correr con un panel de prueba en 3302 (base panel_prueba, usuario prog) con Operaciones encendido.
const { Client } = require('pg');
const B = 'http://127.0.0.1:3302';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion() {
  const cookies = {};
  return async (metodo, ruta, cuerpo, crudo) => {
    const r = await fetch(B + ruta, { method: metodo, redirect: 'manual', headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    if (crudo) return { code: r.status, tipo: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) };
    let d = {}; try { d = await r.json(); } catch (e) {}
    return { code: r.status, d };
  };
}
const dia = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Santo_Domingo' });
(async () => {
  const db = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/panel_prueba' }); await db.connect();
  const limpiar = async () => {
    const ids = (await db.query("SELECT id FROM clasificacion WHERE nombre_cliente IN ('Rosa Prueba Ops', 'Luis Prueba Ops')")).rows.map(x => x.id);
    if (ids.length) {
      await db.query('DELETE FROM op_eventos WHERE op_id IN (SELECT id FROM op_servicios WHERE servicio_id = ANY($1))', [ids]);
      await db.query('DELETE FROM op_servicios WHERE servicio_id = ANY($1)', [ids]);
      await db.query('DELETE FROM archivo_reservas_versiones WHERE reserva_id = ANY($1)', [ids]).catch(() => {});
      await db.query('DELETE FROM archivo_reservas WHERE reserva_id = ANY($1)', [ids]).catch(() => {});
      await db.query('DELETE FROM clasificacion WHERE id = ANY($1)', [ids]);
    }
    await db.query("DELETE FROM op_clientes WHERE nombre LIKE '%Prueba Ops%'").catch(() => {});
    await db.query("DELETE FROM op_tarifas WHERE tarifario_id IN (SELECT id FROM op_tarifarios WHERE nombre = 'Mayorista Perú (prueba)')");
    await db.query("DELETE FROM op_tarifarios WHERE nombre = 'Mayorista Perú (prueba)'");
    await db.query("DELETE FROM op_agencias WHERE nombre = 'Agencia Prueba Ops'");
    await db.query("DELETE FROM usuarios WHERE usuario = 'gerente.ops'");
  };
  await limpiar();
  const P = sesion();
  await P('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  // Agencia con país y tipo, y un tarifario Mayorista Perú
  let r = await P('POST', '/api/op/admin/agencia', { nombre: 'Agencia Prueba Ops', mercado: 'Perú', tipo_agencia: 'mayorista', activo: true });
  ok('crear agencia', r.code === 200 && r.d.id, r.d);
  const agId = r.d.id;
  r = await P('POST', '/api/op/admin/agencia', { id: agId, telefono: '+51 999 000 111' });
  ok('editar una celda de la agencia (teléfono) sin tocar lo demás', r.code === 200, r.d);
  let fila = (await db.query('SELECT * FROM op_agencias WHERE id = $1', [agId])).rows[0];
  ok('… queda el teléfono y siguen país y tipo', fila.telefono === '+51 999 000 111' && fila.mercado === 'Perú' && fila.tipo_agencia === 'mayorista', fila);
  r = await P('POST', '/api/op/admin/precios/tarifario', { nombre: 'Mayorista Perú (prueba)', tipo_agencia: 'mayorista', mercado: 'Perú', moneda: 'US$', activo: true });
  ok('crear tarifario Mayorista Perú', r.code === 200 && r.d.id, r.d);
  const tfId = r.d.id;
  r = await P('POST', '/api/op/admin/precios/tarifario', { nombre: 'Malo', tipo_agencia: 'otro' });
  ok('tipo de agencia inválido: no', r.code === 400, r.d);
  r = await P('POST', '/api/op/admin/precios/tarifa', { tarifario_id: tfId, servicio: 'IN', nombre: 'Traslado privado', aeropuerto: 'PUJ', zona: '', cobro: 'vehiculo', pax_desde: 1, pax_hasta: 6, precio_vehiculo: 45 });
  ok('agregar fila de precio', r.code === 200 && r.d.id, r.d);
  const tarifaId = r.d.id;
  r = await P('POST', '/api/op/admin/precios/tarifa', { id: tarifaId, precio_vehiculo: 50 });
  ok('editar el precio en la tabla', r.code === 200 && Number((await db.query('SELECT precio_vehiculo FROM op_tarifas WHERE id = $1', [tarifaId])).rows[0].precio_vehiculo) === 50, r.d);
  r = await P('GET', '/api/op/admin/precios');
  ok('la pestaña Precios trae tarifarios y precios de venta', r.code === 200 && r.d.tarifarios.some(t => t.id === tfId) && r.d.tarifas.some(t => t.id === tarifaId), r.code);
  const xl = await P('GET', '/api/op/admin/precios/excel?tarifario=' + tfId, undefined, true);
  ok('bajar el Excel del tarifario', xl.code === 200 && /spreadsheetml/.test(xl.tipo) && xl.buf.slice(0, 2).toString() === 'PK', { code: xl.code, tipo: xl.tipo });
  r = await P('POST', '/api/op/admin/precios/importar', { tarifario_id: tfId, base64: xl.buf.toString('base64'), reemplazar: true });
  ok('subir el mismo Excel (mismo formato) lo vuelve a cargar', r.code === 200 && r.d.importadas === 1, r.d);
  const ag = await P('GET', '/api/op/admin/agencias');
  ok('directorio de agencias responde (y trae las que no tienen ficha)', ag.code === 200 && Array.isArray(ag.d.sin_ficha), ag.code);

  // Reserva manual con 2 servicios
  r = await P('POST', '/api/op/reserva', { canal: 'WhatsApp', agencia: 'Agencia Prueba Ops', cliente: 'Rosa Prueba Ops', telefono: '+51 900 111 222', adultos: 2, ninos: 0, infantes: 0, hotel: 'Hotel Prueba Bávaro', referencia: 'AGP-7788', nota: '',
    servicios: [{ tipo: 'IN', fecha: dia(5), hora: '14:30', vuelo: 'LA 2470', aeropuerto: 'PUJ' }, { tipo: 'OUT', fecha: dia(9), hora: '16:00', vuelo: 'LA 2471', aeropuerto: 'PUJ' }] });
  ok('reserva manual creada', r.code === 200 && r.d.reserva, r.d);
  const numero = r.d.reserva;
  r = await P('GET', '/api/op/reservas?q=' + numero);
  const rv = (r.d.reservas || []).find(x => String(x.numero) === String(numero));
  ok('buscar por número de reserva', rv && rv.clientes.includes('Rosa Prueba Ops'), r.d.reservas && r.d.reservas.map(x => x.numero));
  const opId = rv.op_id;
  // Cortesía
  let det = (await P('GET', '/api/op/reserva-detalle?id=' + opId)).d;
  const ventaAntes = det.servicios.reduce((a, x) => a + (x.precio || 0), 0);
  r = await P('POST', '/api/op/reserva/cortesia', { id: opId, cortesia: true });
  ok('marcar la reserva como cortesía', r.code === 200 && r.d.servicios === 2, r.d);
  det = (await P('GET', '/api/op/reserva-detalle?id=' + opId)).d;
  ok('… todos los servicios quedan en cortesía con cobro 0', det.servicios.every(x => x.es_cortesia && x.precio === 0 && x.extras === 0), det.servicios.map(x => [x.es_cortesia, x.precio]));
  r = await P('GET', '/api/op/reservas?q=' + numero);
  ok('… y en la lista sale «Cortesía»', (r.d.reservas || []).some(x => x.cortesia), r.d.reservas);
  const doc = (await P('GET', '/api/op/documentos?id=' + opId)).d;
  ok('el voucher/proforma sabe que es cortesía (para no mandar proforma)', (doc.servicios || []).some(x => x.es_cortesia), Object.keys(doc));
  r = await P('GET', `/api/op/admin/ganancias?desde=${dia(0)}&hasta=${dia(30)}`);
  ok('ganancias cuentan las cortesías', r.code === 200 && r.d.total.cortesias >= 2, r.d.total);
  r = await P('POST', '/api/op/reserva/cortesia', { id: opId, cortesia: false });
  det = (await P('GET', '/api/op/reserva-detalle?id=' + opId)).d;
  ok('quitar la cortesía devuelve el precio de antes', r.code === 200 && det.servicios.every(x => !x.es_cortesia) && det.servicios.reduce((a, x) => a + (x.precio || 0), 0) === ventaAntes, det.servicios.map(x => x.precio));
  // Base de clientes
  r = await P('POST', '/api/op/reserva', { canal: 'Oficina', agencia: '', cliente: 'Rosa Prueba Ops', adultos: 1, servicios: [{ tipo: 'ACTIVIDAD', fecha: dia(12), hora: '08:00', actividad: 'Isla Saona' }] });
  ok('la misma persona, sin agencia (directo)', r.code === 200, r.d);
  r = await P('GET', '/api/op/clientes?q=rosa prueba');
  const cs = (r.d || []).filter(x => x.nombre === 'Rosa Prueba Ops');
  ok('en Clientes sale 2 veces: con la agencia y directo (son clientes distintos)', cs.length === 2, r.d);
  const conAg = cs.find(x => x.agencia === 'Agencia Prueba Ops');
  ok('… el de la agencia toma el país de la agencia (Perú)', conAg && conAg.pais === 'Perú' && conAg.tipo_agencia === 'mayorista', conAg);
  r = await P('GET', '/api/op/clientes/historial?nombre=' + encodeURIComponent('rosa prueba ops') + '&agencia=' + encodeURIComponent('Agencia Prueba Ops'));
  ok('historial del cliente: su reserva con sus 2 servicios', r.code === 200 && r.d.length === 1 && r.d[0].servicios.length === 2, r.d);
  r = await P('GET', '/api/op/clientes/historial?nombre=' + encodeURIComponent('Rosa Prueba Ops') + '&agencia=*');
  ok('historial en todas las agencias: 2 reservas', r.code === 200 && r.d.length === 2, r.d.length);
  r = await P('POST', '/api/op/clientes', { clave: conAg.clave, nombre: 'Rosa Prueba Ops', agencia: 'Agencia Prueba Ops', pais: 'Chile', email: 'rosa@prueba.test', notas: 'VIP' });
  const cs2 = (await P('GET', '/api/op/clientes?q=rosa prueba')).d.find(x => x.clave === conAg.clave);
  ok('corregir país y notas del cliente', r.code === 200 && cs2.pais === 'Chile' && cs2.notas === 'VIP', cs2);
  // Archivo: se arma solo; por cliente / agencia / fecha; calendario; datos para editar
  await P('GET', '/api/op/servicios?fecha=' + dia(5));
  r = await P('GET', '/api/op/archivo?por=cliente&q=rosa');
  ok('archivo por cliente', r.code === 200 && r.d.por === 'cliente' && r.d.reservas.some(x => x.cliente === 'Rosa Prueba Ops'), r.d);
  r = await P('GET', `/api/op/archivo?por=fecha&mes=${dia(5).slice(0, 7)}`);
  ok('archivo por fecha (mes)', r.code === 200 && r.d.por === 'fecha', r.code);
  r = await P('GET', '/api/op/archivo/calendario?mes=' + dia(5).slice(0, 7));
  ok('calendario del archivo', r.code === 200 && Array.isArray(r.d.dias), r.d);
  const clId = (await db.query("SELECT id FROM clasificacion WHERE nombre_cliente = 'Rosa Prueba Ops' AND tipo_servicio = 'IN'")).rows[0].id;
  r = await P('GET', '/api/op/reserva/datos?id=' + clId);
  ok('datos de la reserva para editar desde el archivo', r.code === 200 && r.d.servicios.length === 2 && r.d.puede_editar, r.d);
  const s0 = r.d.servicios.find(x => x.id === clId);
  r = await P('POST', '/api/reserva/editar-ia', { id: clId, general: { nombre_cliente: 'Rosa Prueba Ops', telefono: '+51 900 333 444' }, servicios: [{ id: clId, tipo_servicio: 'IN', hotel: 'Hotel Prueba Uvero', aeropuerto: 'PUJ', fecha_servicio: s0.fecha_servicio, hora_servicio: '15:00' }] });
  ok('editar desde el archivo (hotel, hora, teléfono)', r.code === 200 && r.d.cambios >= 3, r.d);
  // Configuración solo Programador
  const hash = (await db.query("SELECT password_hash FROM usuarios WHERE usuario = 'prog'")).rows[0].password_hash;
  await db.query("INSERT INTO usuarios (usuario, nombre, grupo, password_hash, activo, permisos) VALUES ('gerente.ops', 'Gerente Ops', 'Gerente de operaciones', $1, TRUE, '{\"configurar_operaciones\": true, \"ver_operaciones\": true, \"ver_reservas_op\": true}')", [hash]);
  const G = sesion();
  await G('POST', '/api/login', { usuario: 'gerente.ops', password: 'ClaveDePrueba123' });
  r = await G('GET', '/api/op/config');
  ok('Configuración: otro usuario (aunque tenga el permiso) no entra', r.code === 403, r);
  r = await P('GET', '/api/op/config');
  ok('… el Programador sí', r.code === 200 && r.d.programador, r.code);
  const xl2 = await P('GET', '/api/op/config/excel?tarifario=' + tfId, undefined, true);
  ok('bajar Excel desde Configuración → Tarifarios', xl2.code === 200 && xl2.buf.slice(0, 2).toString() === 'PK', xl2.code);
  r = await P('POST', '/api/op/config/plantillas', { general: { color: '#7c3aed', papel: 'a4', letra: 'grande', logo: true, datos: false, marca_agua: 'COPIA', firma: 'Operaciones', contacto: 'WhatsApp +1 809' } });
  const ini = (await P('GET', '/api/op/inicio')).d;
  ok('plantillas: opciones para todos los documentos', r.code === 200 && ini.plantillas.general.papel === 'a4' && ini.plantillas.general.marca_agua === 'COPIA', ini.plantillas && ini.plantillas.general);
  await P('POST', '/api/op/config/plantillas', { general: { color: '#0b4f8a', papel: 'carta', letra: 'normal', logo: true, datos: true, marca_agua: '', firma: '', contacto: '' } });

  await limpiar();
  await db.end();
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})().then(() => process.exit(0)).catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
