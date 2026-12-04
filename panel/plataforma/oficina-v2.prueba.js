// Oficina v2 (3 dic): catálogo de programas, programas por empresa, correo de lectura, chat con documentos/fotos/voz y prompt maestro.
// Correr con la Oficina de prueba en 3301 (usuario prog) y el panel del cliente de prueba en 3120.
const B = 'http://127.0.0.1:3301';
let cookie = '';
const pide = async (ruta, cuerpo) => { const r = await fetch(B + ruta, cuerpo === undefined ? { headers: { cookie } } : { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return { code: r.status, d: await r.json().catch(() => ({})) }; };
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 400) : ''));
(async () => {
  await pide('/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  let r = await pide('/api/oficina/programas');
  ok('catálogo con los 4 programas de fábrica', r.code === 200 && ['correo', 'operaciones', 'desk', 'wb'].every(c => r.d.programas.some(x => x.clave === c)), r.d);
  ok('operaciones necesita correo', (r.d.programas.find(x => x.clave === 'operaciones') || {}).requiere.includes('correo'), r.d);
  r = await pide('/api/oficina/programas/guardar', { nombre: 'Zentralia Peluquería', icono: '💇', descripcion: 'Citas y ventas', precio_creacion: 300, precio_mensual: 49.5, moneda: 'US$', configura: ['desk', 'ia', 'malo'], requiere: ['noexiste'] });
  ok('crear programa futuro', r.code === 200 && r.d.clave === 'zentralia-peluqueria', r.d);
  r = await pide('/api/oficina/programas');
  const pel = r.d.programas.find(x => x.clave === 'zentralia-peluqueria');
  ok('guarda precio y limpia lo inválido', pel && pel.precio_mensual === 49.5 && JSON.stringify(pel.configura) === '["desk","ia"]' && pel.requiere.length === 0, pel);
  r = await pide('/api/oficina/programas/guardar', { clave: 'desk', nombre: 'Zentralia Desk', icono: '🖥️', precio_creacion: 500, precio_mensual: 80, configura: ['desk', 'redes', 'ia'] });
  ok('editar precio base del Desk', r.code === 200, r.d);
  const datos = await pide('/api/oficina/datos');
  const emp = datos.d.empresas && datos.d.empresas[0];
  ok('hay una empresa de prueba', Boolean(emp), datos.d);
  r = await pide('/api/oficina/empresa-programas', { empresa_id: emp.id, programas: [{ clave: 'operaciones' }] });
  ok('no deja operaciones sin correo', r.code === 400 && /necesita/.test(r.d.error), r.d);
  r = await pide('/api/oficina/empresa-programas', { empresa_id: emp.id, programas: [{ clave: 'desk', precio_mensual: 65 }, { clave: 'zentralia-peluqueria' }], rubro: 'construccion', ia_cfg: { paga: 'empresa', tope: 20, usos: { chatbot: true, imagenes: true } } });
  ok('guardar programas de la empresa con precio propio', r.code === 200 && r.d.programas[0].precio_mensual === 65 && r.d.programas[0].precio_creacion === 500 && r.d.programas[1].precio_mensual === 49.5 && r.d.ia_cfg.paga === 'empresa', r.d);
  const d2 = await pide('/api/oficina/datos');
  const e2 = d2.d.empresas.find(x => x.id === emp.id);
  ok('la empresa muestra programas, rubro e IA', e2.programas.length === 2 && e2.rubro === 'construccion' && e2.ia_cfg.tope === 20, e2);
  r = await pide('/api/oficina/programas/borrar', { clave: 'zentralia-peluqueria' });
  ok('no borra un programa en uso', r.code === 400, r.d);
  await pide('/api/oficina/empresa-programas', { empresa_id: emp.id, programas: [] });
  r = await pide('/api/oficina/programas/borrar', { clave: 'zentralia-peluqueria' });
  ok('borra cuando nadie lo usa', r.code === 200, r.d);
  // Correo de lectura
  r = await pide('/api/oficina/correo-lectura?empresa=' + emp.id);
  ok('leer correo de lectura', r.code === 200 && 'tieneCorreo' in r.d, r.d);
  r = await pide('/api/oficina/correo-lectura', { empresa_id: emp.id, correo_usuario: 'malo', correo_clave: 'x' });
  ok('rechaza correo mal escrito', r.code === 400, r.d);
  r = await pide('/api/oficina/correo-lectura', { empresa_id: emp.id, correo_usuario: 'prueba@yahoo.com', correo_host: 'imap.mail.yahoo.com', correo_clave: 'clave-de-app-prueba' });
  ok('guardar correo de lectura', r.code === 200, r.d);
  r = await pide('/api/oficina/correo-lectura?empresa=' + emp.id);
  ok('queda guardado (sin mostrar la clave)', r.d.correo_lectura === 'prueba@yahoo.com' && r.d.tieneCorreo && !JSON.stringify(r.d).includes('clave-de-app'), r.d);
  r = await pide('/api/oficina/correo-lectura', { empresa_id: emp.id, borrar: true });
  r = await pide('/api/oficina/correo-lectura?empresa=' + emp.id);
  ok('quitar correo de lectura', !r.d.tieneCorreo && !r.d.correo_lectura, r.d);
  // Chat con adjuntos
  const c = await pide('/api/oficina/chat/contactos');
  // La persona del chat no puede ser el «panel del cliente» (a ese solo se le manda texto).
  const ce = (c.d.empresas || []).find(x => x.yo && (x.gente || []).some(g => !String(g.usuario).startsWith('__')));
  if (!ce) { ok('hay un negocio con gente para chatear', false, c.d); }
  else {
    const para = ce.gente.find(g => !String(g.usuario).startsWith('__')).usuario;
    const pdf = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 prueba').toString('base64');
    r = await pide('/api/oficina/chat/enviar', { empresa: ce.id, para, texto: 'Te mando el documento https://kaizenia.app/ayuda', archivo: pdf, archivoNombre: 'Proforma "obra".pdf' });
    ok('enviar documento', r.code === 200, r.d);
    r = await pide('/api/oficina/chat/enviar', { empresa: ce.id, para, archivo: 'data:application/x-msdownload;base64,TVqQ', archivoNombre: 'virus.exe' });
    ok('rechaza tipos peligrosos', r.code === 400, r.d);
    const png = 'data:image/png;base64,' + Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64');
    r = await pide('/api/oficina/chat/enviar', { empresa: ce.id, para, imagen: png });
    ok('enviar foto', r.code === 200, r.d);
    r = await pide('/api/oficina/chat/enviar', { empresa: ce.id, para, audio: 'data:audio/webm;codecs=opus;base64,' + Buffer.alloc(3000, 1).toString('base64'), audioSeg: 4 });
    ok('enviar nota de voz', r.code === 200, r.d);
    r = await pide('/api/oficina/chat/mensajes?empresa=' + ce.id + '&con=' + encodeURIComponent(para));
    const ult = r.d.mensajes.slice(-3);
    ok('los mensajes traen documento, foto y voz', ult[0].tieneArchivo && ult[0].archivoNombre === 'Proforma  obra .pdf' && ult[1].tieneImagen && ult[2].tieneAudio && ult[2].audioSeg === 4, ult);
    const rd = await fetch(B + `/api/oficina/chat/adjunto?empresa=${ce.id}&id=${ult[0].id}&tipo=archivo`, { headers: { cookie } });
    ok('descargar el documento', rd.status === 200 && rd.headers.get('content-type') === 'application/pdf' && /attachment/.test(rd.headers.get('content-disposition')) && (await rd.text()).startsWith('%PDF'), rd.status);
    const ra = await fetch(B + `/api/oficina/chat/adjunto?empresa=${ce.id}&id=${ult[2].id}&tipo=audio`, { headers: { cookie, range: 'bytes=0-99' } });
    ok('la nota de voz se sirve por partes', ra.status === 206 && (await ra.arrayBuffer()).byteLength === 100, ra.status);
  }
  // Panel del cliente: prompt maestro
  r = await pide('/api/central/panel-cliente/prompt-maestro', { slug: 'kaizen', texto: 'Siempre saluda como PEX Solutions. Cotiza solo con la lista de precios.' });
  ok('guardar prompt maestro', r.code === 200 && r.d.estado.prompt_maestro.startsWith('Siempre saluda'), r.d);
  console.log(pasos.join('\n'));
})();
