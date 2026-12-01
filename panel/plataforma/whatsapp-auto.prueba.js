// Uso: PGPASSWORD=... node panel/plataforma/whatsapp-auto.prueba.js (bases «meta_prueba» y «sv_prueba»; necesita el módulo pg).
// Prueba de WhatsApp automático (whatsapp-auto.js) con un envío SIMULADO: no sale ningún WhatsApp de verdad.
// Apagado por defecto → plantillas sin aprobar no envían → clientes potenciales, recordatorio del día antes, encuesta del día después,
// reporte de los lunes, sin repetir, fuera de horario nada, y envíos a mano desde la Bandeja (enlace de pago).
const { Client } = require('pg');
const crearWhatsappAuto = require('./whatsapp-auto.js');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));

(async () => {
  const cfg = db => ({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: db });
  const client = new Client(cfg(process.env.PGDATABASE || 'meta_prueba')); await client.connect();
  const sv = new Client(cfg('sv_prueba')); await sv.connect();
  await client.query('DROP TABLE IF EXISTS wa_auto, wa_auto_envios, plantillas_wa, empresas, meta_ads_leads, automatizacion_clientes CASCADE');
  await sv.query('DROP TABLE IF EXISTS clasificacion CASCADE');
  await client.query("CREATE TABLE plantillas_wa (id SERIAL PRIMARY KEY, nombre TEXT UNIQUE NOT NULL, categoria TEXT NOT NULL DEFAULT 'utilidad', cuerpo TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'borrador', meta_estado TEXT NOT NULL DEFAULT '')");
  await client.query('CREATE TABLE empresas (id INT PRIMARY KEY, nombre TEXT, base_datos TEXT)');
  await client.query("INSERT INTO empresas VALUES (28, 'Somos Viajes', 'sv_prueba'), (8, 'Kaizen', NULL)");
  await client.query("CREATE TABLE meta_ads_leads (lead_id TEXT PRIMARY KEY, empresa_id INT, nombre TEXT, telefono TEXT, creado_en TIMESTAMPTZ, recibido TIMESTAMPTZ DEFAULT NOW())");
  await client.query("CREATE TABLE automatizacion_clientes (slug TEXT, empresa_id INT, perfil JSONB)");
  await client.query(`INSERT INTO automatizacion_clientes VALUES ('kaizen', 8, '{"redes":{"whatsapp":{"numero_id":"555000111"}}}')`);
  await sv.query('CREATE TABLE clasificacion (id SERIAL PRIMARY KEY, message_id TEXT, nombre_cliente TEXT, telefono TEXT, tipo_servicio TEXT, fecha_servicio TEXT, hora_servicio TEXT, hotel TEXT, punto_partida TEXT, categoria TEXT, estado TEXT)');
  const envios = []; let falla = false;
  const reloj = { hora: 10, dia: 1, fecha: '2026-12-07' };
  const auditoria = []; const registrar = async (...a) => auditoria.push(a);
  const wa = crearWhatsappAuto({ client, registrar, A: { conEmpresa: async (e, fn) => fn(sv) },
    enviarPlantilla: async f => { if (falla) throw new Error('Meta no envió: número no registrado'); envios.push(f); return { ok: true }; },
    resumenAnuncios: async () => ({ moneda: 'USD', semana: { gasto: 42.5, mensajes: 12, clientes: 6 } }), reloj: () => ({ ...reloj }) });
  await wa.preparar();
  const prog = { usuario: 'kaizen', grupo: 'Programador' }, socio = { usuario: 'jose', grupo: 'Socio' };
  const llamar = async (u, metodo, ruta, cuerpo) => { const out = {}; await wa.manejarOficina({ method: metodo, url: ruta }, {}, ruta.split('?')[0], u, { json: (r, c, d) => { out.code = c; out.d = d; }, leerCuerpo: async () => cuerpo || {} }); return out; };

  const pl = (await client.query('SELECT nombre, estado FROM plantillas_wa ORDER BY nombre')).rows;
  ok('plantillas recomendadas cargadas como BORRADOR (no van a Meta solas)', pl.length === 7 && pl.every(p => p.estado === 'borrador'), pl.map(p => p.nombre));
  ok('fechas de reservas: AAAA-MM-DD, DD/MM/AAAA y DD-MM-AAAA', wa._probar.fechaISO('2026-12-08') === '2026-12-08' && wa._probar.fechaISO('8/12/2026') === '2026-12-08' && wa._probar.fechaISO('08-12-2026') === '2026-12-08' && wa._probar.fechaISO('mañana') === '');
  let r = await llamar(prog, 'GET', '/api/oficina/wa-auto?empresa=8');
  ok('pantalla: apagado por defecto y toma el número del perfil de la empresa', r.code === 200 && r.d.ajustes.activo === false && r.d.ajustes.numero_id === '555000111' && r.d.plantillas.length === 7, r.d.ajustes);
  r = await llamar(socio, 'POST', '/api/oficina/wa-auto', { empresa_id: 28, activo: true });
  ok('el socio no puede encenderlo', r.code === 403);
  r = await llamar(prog, 'POST', '/api/oficina/wa-auto', { empresa_id: 28, activo: true, numero_id: '' });
  ok('para encender pide el número', r.code === 400 && /número/.test(r.d.error));
  r = await llamar(prog, 'POST', '/api/oficina/wa-auto', { empresa_id: 28, activo: true, numero_id: '777888999', leads: true, recordatorio: true, encuesta: true, reporte: true, reporte_telefonos: '18095550000, 51999111222' });
  ok('guardar ajustes', r.code === 200);

  // Datos: un cliente potencial de hoy, una reserva de mañana, una de ayer, una cancelada y una sin teléfono.
  await client.query("INSERT INTO meta_ads_leads (lead_id, empresa_id, nombre, telefono, creado_en) VALUES ('L1', 28, 'Rosa Vega', '+51 911 222 333', NOW() - interval '2 hours'), ('L2', 28, 'Viejo', '51900000000', NOW() - interval '3 days')");
  await sv.query(`INSERT INTO clasificacion (message_id, nombre_cliente, telefono, tipo_servicio, fecha_servicio, hora_servicio, hotel, categoria, estado) VALUES
    ('M1', 'Juan Pérez Gómez', '1-809-555-1234', 'traslado al aeropuerto', '08/12/2026', '13:00', 'Hotel Playa Bávaro', 'RESERVA', 'registrada'),
    ('M2', 'Ana Ruiz', '18095559999', 'tour Isla Saona', '2026-12-06', '07:30', 'Hotel Riu', 'RESERVA', 'registrada'),
    ('M3', 'Cancelado', '18095558888', 'traslado', '2026-12-08', '10:00', 'Hotel X', 'RESERVA', 'cancelada'),
    ('M4', 'Sin teléfono', '', 'traslado', '2026-12-08', '10:00', 'Hotel X', 'RESERVA', 'registrada')`);
  r = await wa.revisarEmpresa(28);
  ok('sin plantillas aprobadas por Meta: no sale NADA', envios.length === 0, r);
  await client.query("UPDATE plantillas_wa SET meta_estado = 'APPROVED'");
  reloj.hora = 22; r = await wa.revisarEmpresa(28);
  ok('fuera de horario (22:00): no sale nada', envios.length === 0 && r.fuera_de_horario);
  reloj.hora = 10; r = await wa.revisarEmpresa(28);
  const de = p => envios.filter(e => e.plantilla === p);
  ok('cliente potencial de hoy: bienvenida con su primer nombre y la empresa (el de hace 3 días no)', de('bienvenida_cliente_potencial').length === 1 && de('bienvenida_cliente_potencial')[0].destino === '51911222333'
    && de('bienvenida_cliente_potencial')[0].variables.join('|') === 'Rosa|Somos Viajes' && de('bienvenida_cliente_potencial')[0].numero_id === '777888999', de('bienvenida_cliente_potencial'));
  const rec = de('recordatorio_traslado');
  ok('recordatorio del día antes: solo la reserva de mañana, con servicio, fecha, hora y hotel (no la cancelada ni la sin teléfono)', rec.length === 1 && rec[0].destino === '18095551234'
    && rec[0].variables.join('|') === 'Juan|traslado al aeropuerto|08/12/2026|13:00|Hotel Playa Bávaro', rec);
  ok('encuesta del día después: la reserva de ayer', de('encuesta_servicio').length === 1 && de('encuesta_servicio')[0].variables.join('|') === 'Ana|tour Isla Saona');
  ok('reporte de los lunes: a los 2 teléfonos con gasto, mensajes y clientes', de('reporte_anuncios_semanal').length === 2 && de('reporte_anuncios_semanal')[0].variables.join('|') === 'Somos Viajes|USD 42.50|12|6', de('reporte_anuncios_semanal'));
  const antes = envios.length; await wa.revisarEmpresa(28);
  ok('la siguiente revisión no repite nada', envios.length === antes);
  reloj.dia = 2; reloj.fecha = '2026-12-08'; await wa.revisarEmpresa(28);
  ok('el martes no hay reporte', de('reporte_anuncios_semanal').length === 2);

  // Envío a mano desde la Bandeja
  r = await llamar(socio, 'POST', '/api/oficina/wa-auto/enviar', { empresa_id: 28, plantilla: 'enlace_pago', telefono: '18095551234', nombre: 'Juan Pérez', concepto: 'tu tour a Saona, USD 89', enlace: 'http://sin-https' });
  ok('enlace de pago: exige https', r.code === 400 && /https/.test(r.d.error));
  r = await llamar(socio, 'POST', '/api/oficina/wa-auto/enviar', { empresa_id: 28, plantilla: 'enlace_pago', telefono: '18095551234', nombre: 'Juan Pérez', concepto: 'tu tour a Saona, USD 89', enlace: 'https://pagos.ejemplo.com/abc' });
  ok('enlace de pago a mano (lo puede mandar cualquier usuario de Oficina): nombre, concepto y enlace', r.code === 200 && de('enlace_pago')[0].variables.join('|') === 'Juan|tu tour a Saona, USD 89|https://pagos.ejemplo.com/abc');
  falla = true;
  r = await llamar(prog, 'POST', '/api/oficina/wa-auto/enviar', { empresa_id: 28, plantilla: 'retomar_conversacion', telefono: '18095551234', nombre: 'Juan' });
  ok('si Meta no lo envía: lo dice y queda anotado el error', r.code === 502 && /no registrado/.test(r.d.error) && (await client.query("SELECT COUNT(*) AS n FROM wa_auto_envios WHERE estado = 'error'")).rows[0].n === '1');
  falla = false;
  await client.query("UPDATE plantillas_wa SET meta_estado = 'PENDING' WHERE nombre = 'encuesta_servicio'");
  r = await llamar(prog, 'POST', '/api/oficina/wa-auto/enviar', { empresa_id: 28, plantilla: 'encuesta_servicio', telefono: '18095551234', nombre: 'Juan' });
  ok('plantilla sin aprobar: no la envía y dice cuál falta', r.code === 409 && /encuesta_servicio/.test(r.d.error));
  r = await llamar(prog, 'GET', '/api/oficina/wa-auto?empresa=28');
  ok('pantalla: últimos envíos con el teléfono tapado', r.d.envios.length >= 6 && r.d.envios.every(e => /…/.test(e.destino)), r.d.envios.slice(0, 2));
  ok('todo queda en la auditoría', auditoria.some(a => a[1] === 'wa_auto_ajustes') && auditoria.some(a => a[1] === 'wa_auto_recordatorio') && auditoria.some(a => a[1] === 'wa_auto_mano'));

  console.log(pasos.join('\n'));
  const fallas = pasos.filter(p => p.startsWith('FALLA')).length;
  console.log(`\n${pasos.length - fallas} de ${pasos.length} pasos bien`);
  await client.query('DROP TABLE IF EXISTS wa_auto, wa_auto_envios, plantillas_wa, empresas, meta_ads_leads, automatizacion_clientes CASCADE'); await sv.query('DROP TABLE IF EXISTS clasificacion CASCADE');
  await client.end(); await sv.end(); process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
