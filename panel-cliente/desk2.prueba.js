// Paquete 2 de Zentralia Desk (3 dic): modelos de negocio desde Oficina, documentos de la IA por parte, foto de fondo,
// avisos de la mañana y encuestas. Correr después de desk.prueba.js, con el mismo panel (3120) y los falsos encendidos.
const { Client } = require('pg');
const fs = require('fs'), path = require('path');
const B = 'http://127.0.0.1:3120', INT = 'clave-interna-de-prueba-123';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined && !c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion() {
  let cookies = {};
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(B + ruta, { method: metodo, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined, redirect: 'manual' });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const [k, v] = kv.split('='); cookies[k] = v; }
    return { code: r.status, d: await r.json().catch(() => ({})) };
  };
}
const interno = async (ruta, cuerpo) => { const r = await fetch(B + ruta, { method: cuerpo ? 'POST' : 'GET', headers: { 'x-clave-interna': INT, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); return { code: r.status, d: await r.json() }; };
const b64 = t => 'data:text/plain;base64,' + Buffer.from(t).toString('base64');
(async () => {
  const db = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await db.connect();
  // Modelos de negocio
  let r = await interno('/api/interno/desk-modelos'); ok('Oficina ve los 10 modelos de fábrica', Object.keys(r.d.modelos).length === 10 && r.d.modelos.construccion.n === 'Construcción y obras' && r.d.modelos.farmacia.productos.length === 7, Object.keys(r.d.modelos || {}));
  r = await interno('/api/interno/desk-modelos', { n: 'Gimnasio', d: 'Membresías y clases', mods: ['catalogo', 'ventas', 'gastos'], categorias: [{ ico: '🏋️', n: 'Membresías', p: 'M', subs: 'Mensual, Anual' }, { ico: '🧘', n: 'Clases', p: 'C' }], productos: [{ n: 'Membresía mensual', cat: 'Membresías', tipoVenta: 'Servicio' }, { n: 'Clase de yoga', cat: 'Clases', tipoVenta: 'Servicio' }, { n: 'Botella de agua', cat: 'Membresías', tipoVenta: 'Raro' }] });
  ok('crear el modelo Gimnasio', r.code === 200 && r.d.clave === 'gimnasio', r.d);
  r = await interno('/api/interno/desk-modelos', { n: 'Sin categorías', categorias: [] }); ok('modelo sin categorías: no', r.code === 400, r.d);
  const far = (await interno('/api/interno/desk-modelos')).d.modelos.farmacia;
  r = await interno('/api/interno/desk-modelos', { ...far, clave: 'farmacia', productos: [...far.productos, { n: 'Suero oral (sobre)', cat: 'Medicamentos', tipoVenta: 'Por unidad' }] });
  r = await interno('/api/interno/desk-modelos'); ok('ampliar Farmacia (8 productos, marcado como propio)', r.d.modelos.farmacia.productos.length === 8 && r.d.modelos.farmacia.propio && r.d.modelos.gimnasio.productos[2].tipoVenta === 'Por unidad', r.d.modelos.farmacia);
  r = await interno('/api/interno/configurar', { usuario: 'kaizen', desk: { activo: true, modelo: 'gimnasio' } });
  ok('poner a Kaizen en Gimnasio', r.d.estado.desk.modelo === 'gimnasio' && r.d.estado.desk.modelos.gimnasio === 'Gimnasio', r.d.estado && r.d.estado.desk);
  r = await interno('/api/interno/desk-catalogo-base', { usuario: 'kaizen' }); ok('cargar los productos base que faltan', r.code === 200 && r.d.nuevos === 5, r.d);
  r = await interno('/api/interno/desk-catalogo-base', { usuario: 'kaizen' }); ok('la segunda vez no repite', r.d.nuevos === 0, r.d);
  const codigos = (await db.query("SELECT d.id FROM desk_datos d JOIN cuentas c ON c.id = d.cuenta_id WHERE c.usuario = 'kaizen' AND coleccion = 'productos'")).rows.map(x => x.id);
  ok('sin códigos repetidos', new Set(codigos).size === codigos.length && codigos.includes('M-001'), codigos);
  r = await interno('/api/interno/desk-modelos/borrar', { clave: 'gimnasio' }); ok('no se borra un modelo en uso', r.code === 400, r.d);
  r = await interno('/api/interno/desk-modelos/borrar', { clave: 'farmacia' }); r = await interno('/api/interno/desk-modelos'); ok('borrar la ampliación de Farmacia vuelve al original', r.d.modelos.farmacia.productos.length === 7 && !r.d.modelos.farmacia.propio, r.d.modelos.farmacia);
  const D = sesion(); await D('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
  r = await D('GET', '/api/desk/yo'); ok('el Desk muestra el modelo nuevo y sus partes', r.d.empresa.modelo.n === 'Gimnasio' && r.d.empresa.modelo.mods.join() === 'catalogo,ventas,gastos', r.d.empresa);
  await interno('/api/interno/configurar', { usuario: 'kaizen', desk: { modelo: 'software' } });
  // Documentos de la IA
  r = await D('POST', '/api/desk/ia/docs', { parte: 'ventas', nombre: 'precios.txt', datos: b64('Lista de precios. HORARIO-LUNES: atendemos de 9 a 6. Plan Empresa US$ 250.') });
  ok('subir documento a la IA de Ventas', r.code === 200 && r.d.estado === 'Leído', r.d); const doc = r.d.id;
  r = await D('POST', '/api/desk/ia/docs', { parte: 'ventas', nombre: 'foto.png', datos: 'data:image/png;base64,iVBORw0KGgo=' }); ok('una foto avisa que no tiene texto', r.code === 200 && /Sin texto/.test(r.d.estado), r.d);
  r = await D('POST', '/api/desk/ia/docs', { parte: 'inventada', nombre: 'a.txt', datos: b64('x') }); ok('parte inventada: no', r.code === 400, r.d);
  r = await D('POST', '/api/desk/ia', { parte: 'ventas', pregunta: '¿Qué horario tienen?' }); ok('la IA de Ventas usa el documento', /con docs: HORARIO-LUNES/.test(r.d.texto), r.d);
  r = await D('POST', '/api/desk/ia', { parte: 'agenda', pregunta: '¿Horario?' }); ok('otra parte no recibe ese documento', !/con docs/.test(r.d.texto), r.d);
  await D('POST', '/api/desk/ia/docs', { parte: 'general', nombre: 'general.txt', datos: b64('Política general HORARIO-GENERAL') });
  r = await D('POST', '/api/desk/ia', { parte: 'agenda', pregunta: '¿Horario?' }); ok('los documentos generales llegan a todas las partes', /HORARIO-GENERAL/.test(r.d.texto), r.d);
  const L = sesion(); await L('POST', '/api/login', { usuario: 'luis.kaizen', clave: 'LuisClave1234' });
  r = await L('POST', '/api/desk/ia/docs', { parte: 'ventas', nombre: 'x.txt', datos: b64('x') }); ok('un trabajador no entrena la IA', r.code === 403, r.code);
  r = await D('GET', '/api/desk/ia/docs'); ok('lista de documentos', r.d.docs.length === 3, r.d);
  r = await D('DELETE', '/api/desk/ia/docs/' + doc); r = await D('GET', '/api/desk/ia/docs'); ok('quitar documento', r.d.docs.length === 2, r.d);
  // Foto de fondo
  r = await D('POST', '/api/desk/archivos', { nombre: 'local.png', datos: 'data:image/png;base64,iVBORw0KGgo=', ambito: 'portada' }); const foto = r.d.id;
  r = await D('PUT', '/api/desk/datos/config/portada', { valor: { archivo: foto } }); ok('el gerente pone la foto de fondo', r.code === 200, r.d);
  r = await L('PUT', '/api/desk/datos/config/portada', { valor: null }); ok('un trabajador no la cambia', r.code === 403, r.code);
  r = await L('GET', '/api/desk/datos'); ok('todos ven la foto de fondo', r.d.colecciones.config.portada.archivo === foto, r.d.colecciones.config);
  // Avisos de la mañana
  r = await D('POST', '/api/desk/ia/tarea-ahora', { parte: 'inventario' }); ok('probar el aviso de inventario', r.code === 200, r.d);
  r = await D('GET', '/api/desk/avisos-ia'); const av = r.d.avisos.find(a => a.parte === 'inventario');
  ok('el aviso lo escribe la IA con los datos', av && /\[aviso\]/.test(av.texto) && av.titulo.includes('Inventario') && !av.leido, r.d);
  r = await L('GET', '/api/desk/avisos-ia'); ok('administración (con inventario) también lo ve', r.d.avisos.some(a => a.parte === 'inventario'), r.d);
  await D('POST', `/api/desk/avisos-ia/${av.id}/leido`); r = await D('GET', '/api/desk/avisos-ia'); ok('marcar como leído', r.d.avisos.find(a => a.id === av.id).leido, r.d);
  r = await L('GET', '/api/desk/avisos-ia'); ok('para el otro sigue sin leer', !r.d.avisos.find(a => a.id === av.id).leido, r.d);
  r = await L('POST', '/api/desk/ia/tarea-ahora', { parte: 'ventas' }); ok('un trabajador no dispara tareas', r.code === 403, r.code);
  const ia = (await D('GET', '/api/desk/datos')).d.colecciones.config.ia || {};
  await D('PUT', '/api/desk/datos/config/ia', { valor: { ...ia, general: true, mods: {}, tareas: { agenda: { activa: true, hora: '00:00' }, ventas: { activa: false, hora: '00:00' } } } });
  await new Promise(ok2 => setTimeout(ok2, Number(process.env.ESPERA_TAREAS || 24000)));
  r = await D('GET', '/api/desk/avisos-ia'); ok('la tarea programada corre sola (citas del día)', r.d.avisos.some(a => a.parte === 'agenda') && !r.d.avisos.some(a => a.parte === 'ventas'), r.d.avisos.map(a => a.parte));
  // Encuestas
  let rr = await fetch(B + '/encuesta/kaizen'); ok('página pública de la encuesta', rr.status === 200 && (await rr.text()).includes('¿Cómo te atendimos?'), rr.status);
  r = await (await fetch(B + '/api/encuesta/kaizen')).json(); ok('la encuesta muestra el nombre de la empresa', !!r.empresa, r);
  const enviar = (u, c) => fetch(B + '/api/encuesta/' + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) });
  rr = await enviar('kaizen', { nota: 5, comentario: 'Muy buena atención', nombre: 'Rosa', ref: '11' }); ok('un cliente califica 5', rr.status === 200, rr.status);
  rr = await enviar('kaizen', { nota: 9 }); ok('nota fuera de 1 a 5: no', rr.status === 400, rr.status);
  rr = await enviar('pex', { nota: 4 }); ok('una empresa sin Desk no recibe encuestas', rr.status === 404, rr.status);
  r = await D('GET', '/api/desk/datos'); ok('el gerente ve la encuesta', r.d.colecciones.encuestas.length === 1 && r.d.colecciones.encuestas[0].comentario === 'Muy buena atención', r.d.colecciones.encuestas);
  r = await D('PUT', '/api/desk/datos/encuestas/falsa', { nota: 5 }); ok('nadie inventa encuestas desde el panel… salvo el gerente que puede corregir', r.code === 200, r.code);
  r = await L('PUT', '/api/desk/datos/encuestas/falsa2', { nota: 5 }); ok('un trabajador no escribe encuestas', r.code === 403, r.code);
  for (let i = 0; i < 9; i++) await enviar('kaizen', { nota: 4 });
  rr = await enviar('kaizen', { nota: 4 }); ok('más de 10 envíos por hora desde el mismo lugar: se frena', rr.status === 429, rr.status);
  // n8n
  const n8n = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'n8n', 'kaizen-consulting-automatizacion-redes.json'), 'utf8'));
  ok('el flujo de n8n no responde si la conversación tiene la etiqueta humano', JSON.stringify(n8n).includes("includes('humano')"));
  console.log(pasos.join('\n')); console.log(pasos.filter(p => p.startsWith('FALLA')).length ? 'HAY FALLAS' : 'TODO OK ' + pasos.length);
  await db.end();
})().catch(e => { console.error(pasos.join('\n')); console.error(e); process.exit(1); });
