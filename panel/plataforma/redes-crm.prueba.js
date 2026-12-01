// Uso: PGPASSWORD=... node panel/plataforma/redes-crm.prueba.js (bases de prueba «meta_prueba» y «sv_prueba»; necesita el módulo pg).
// Prueba de Redes sociales → Clientes (CRM) por etapas, vendidos y reportes por semana (redes-crm.js), con datos de prueba.
const { Client } = require('pg');
const crearRedesCrm = require('./redes-crm.js');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));

(async () => {
  const cfg = db => ({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: db });
  const client = new Client(cfg(process.env.PGDATABASE || 'meta_prueba')); await client.connect();
  const sv = new Client(cfg('sv_prueba')); await sv.connect();
  const tablas = 'crm_historial, crm_mensajes, crm_seguimientos, crm_citas, crm_contactos, crm_etapas, crm_config';
  await client.query(`DROP TABLE IF EXISTS ${tablas}, empresas, meta_ads_diario, meta_ads_cuentas, meta_comentarios, meta_publicaciones, meta_cuentas CASCADE`);
  await sv.query(`DROP TABLE IF EXISTS ${tablas} CASCADE`);
  await client.query('CREATE TABLE empresas (id INT PRIMARY KEY, nombre TEXT, base_datos TEXT)');
  await client.query("INSERT INTO empresas VALUES (8, 'Kaizen', NULL), (28, 'Somos Viajes', 'sv_prueba'), (30, 'Sin CRM', NULL)");
  await client.query("CREATE TABLE meta_ads_cuentas (id SERIAL PRIMARY KEY, empresa_id INT, moneda TEXT)");
  await client.query("CREATE TABLE meta_ads_diario (cuenta INT, campana_id TEXT, fecha DATE, gasto NUMERIC, impresiones INT DEFAULT 0, alcance INT, clics INT DEFAULT 0, mensajes INT, clientes INT)");
  await client.query("CREATE TABLE meta_cuentas (id SERIAL PRIMARY KEY, empresa_id INT, red TEXT)");
  await client.query("CREATE TABLE meta_publicaciones (cuenta INT, publicacion_id TEXT, fecha TIMESTAMPTZ, me_gusta INT, comentarios INT)");
  await client.query("CREATE TABLE meta_comentarios (cuenta INT, estado TEXT, procesado TIMESTAMPTZ)");
  const crmDe = db => require('./crm.js')({ client: db, cuenta: { tiene: async () => true }, registrar: async () => {}, chatwoot: () => null, claveIA: () => null, enviarPlantilla: async () => {} });
  await crmDe(client).preparar(); await crmDe(sv).preparar();
  const A = { conEmpresa: async (e, fn) => { if (e.base_datos !== 'sv_prueba') throw new Error('base desconocida'); return fn(sv); } };
  const auditoria = []; const registrar = async (...a) => auditoria.push(a);
  const crm = crearRedesCrm({ client, registrar, A });
  const u = { usuario: 'kaizen', grupo: 'Programador' };
  const llamar = async (metodo, ruta, cuerpo) => { const out = {}; await crm.manejarOficina({ method: metodo, url: ruta }, { writeHead: (c, h) => { out.code = c; out.h = h; }, end: b => { out.body = b; } },
    ruta.split('?')[0], u, { json: (r, c, d) => { out.code = c; out.d = d; }, leerCuerpo: async () => cuerpo || {} }); return out; };

  // Datos: Somos Viajes (su propia base) con clientes de varios orígenes.
  const ins = (canal, id, nombre, etapa, etiquetas, dias) => sv.query(`INSERT INTO crm_contactos (canal, identificador, nombre, etapa, etiquetas, creado, actualizado) VALUES ($1, $2, $3, $4, $5::jsonb, NOW() - ($6 || ' days')::interval, NOW() - ($6 || ' days')::interval) RETURNING id`, [canal, id, nombre, etapa, JSON.stringify(etiquetas), String(dias)]);
  const a1 = (await ins('anuncio', 'ana@x.com', 'Ana', 'nuevo', ['cliente potencial', 'anuncio'], 2)).rows[0].id;
  await ins('instagram', 'ig-luis', 'Luis', 'interesado', ['comentario'], 5);
  await ins('whatsapp', '18095551234', 'Marta', 'cotizado', [], 10);
  await ins('messenger', 'fb-pedro', 'Pedro', 'nuevo', [], 40);
  let r = await llamar('GET', '/api/oficina/redes-crm?empresa=28');
  ok('tablero: etapas de la empresa con «Cerrado» mostrado como «Vendido»', r.code === 200 && r.d.etapas.map(e => e.clave).join() === 'nuevo,interesado,cotizado,cerrado,perdido' && r.d.etapas[3].nombre === 'Vendido', r.d.etapas);
  ok('tablero: el origen de cada cliente (anuncio, comentario por etiqueta, WhatsApp, Messenger)', r.d.contactos.find(c => c.nombre === 'Luis').origen === 'comentario' && r.d.contactos.find(c => c.nombre === 'Ana').origen === 'anuncio'
    && r.d.por_origen.anuncio === 1 && r.d.por_origen.comentario === 1 && r.d.por_origen.whatsapp === 1 && r.d.por_origen.messenger === 1, r.d.por_origen);
  ok('embudo de 30 días: los que llegaron en 30 días según su etapa (Pedro, de hace 40 días, no cuenta)', r.d.nuevos_30 === 3 && r.d.embudo.nuevo === 1 && r.d.embudo.interesado === 1 && r.d.embudo.cotizado === 1, r.d.embudo);
  r = await llamar('GET', '/api/oficina/redes-crm?empresa=28&origen=comentario');
  ok('filtro por origen', r.d.contactos.length === 1 && r.d.contactos[0].nombre === 'Luis');
  r = await llamar('GET', '/api/oficina/redes-crm?empresa=28&q=marta');
  ok('búsqueda por nombre', r.d.contactos.length === 1 && r.d.contactos[0].nombre === 'Marta');
  r = await llamar('POST', '/api/oficina/redes-crm/mover', { empresa_id: 28, id: a1, etapa: 'inventada' });
  ok('no deja mover a una etapa que no existe', r.code === 400);
  r = await llamar('POST', '/api/oficina/redes-crm/mover', { empresa_id: 28, id: a1, etapa: 'cerrado', venta: -5 });
  ok('monto de venta negativo: no', r.code === 400);
  r = await llamar('POST', '/api/oficina/redes-crm/mover', { empresa_id: 28, id: a1, etapa: 'cerrado', venta: 250.5 });
  const ana = (await sv.query('SELECT etapa, venta::float AS venta, vendido_en FROM crm_contactos WHERE id = $1', [a1])).rows[0];
  const hist = (await sv.query("SELECT detalle, quien FROM crm_historial WHERE contacto_id = $1 AND tipo = 'etapa'", [a1])).rows[0];
  ok('vendido con monto: etapa, venta, fecha y queda en el historial del cliente', r.code === 200 && ana.etapa === 'cerrado' && ana.venta === 250.5 && ana.vendido_en && /Vendido · venta 250.5/.test(hist.detalle) && hist.quien === 'kaizen', { ana, hist });
  r = await llamar('GET', '/api/oficina/redes-crm?empresa=28');
  ok('vendidos de 30 días con monto', r.d.vendidos_30.n === 1 && r.d.vendidos_30.monto === 250.5, r.d.vendidos_30);
  r = await llamar('POST', '/api/oficina/redes-crm/mover', { empresa_id: 28, id: a1, etapa: 'cotizado' });
  ok('si vuelve atrás, deja de contar como vendido', (await sv.query('SELECT vendido_en FROM crm_contactos WHERE id = $1', [a1])).rows[0].vendido_en === null);
  await llamar('POST', '/api/oficina/redes-crm/mover', { empresa_id: 28, id: a1, etapa: 'cerrado', venta: 250.5 });

  // Empresa sin panel (Kaizen): CRM del central. Y empresa sin CRM.
  r = await llamar('GET', '/api/oficina/redes-crm?empresa=8');
  ok('empresa sin panel: usa el CRM del central', r.code === 200 && !r.d.sin_crm && r.d.etapas.length === 5);
  await client.query('DROP TABLE IF EXISTS crm_historial, crm_mensajes, crm_seguimientos, crm_citas, crm_contactos CASCADE');
  r = await llamar('GET', '/api/oficina/redes-crm?empresa=8');
  ok('sin CRM: lo dice, sin error', r.code === 200 && r.d.sin_crm === true);
  await crmDe(client).preparar();

  // Comentario → CRM
  const idc = await crm.registrarContacto(28, { canal: 'instagram', identificador: 'ig-nueva', nombre: 'Rosa', origen: 'Comentario en publicación de Instagram', etiquetas: ['comentario'], nota: 'Comentó: «¿precio?»' });
  const idc2 = await crm.registrarContacto(28, { canal: 'instagram', identificador: 'ig-nueva', nombre: 'Rosa', origen: 'Comentario en publicación de Instagram', etiquetas: ['comentario'], nota: 'Comentó otra vez' });
  ok('comentario → CRM: entra con etapa Nuevo y origen comentario; si vuelve a comentar no se duplica', idc && idc === idc2 && (await sv.query("SELECT COUNT(*) AS n FROM crm_historial WHERE contacto_id = $1", [idc])).rows[0].n === '2');

  // Reporte por semana
  await client.query("INSERT INTO meta_ads_cuentas (empresa_id, moneda) VALUES (28, 'USD')");
  await client.query("INSERT INTO meta_ads_diario (cuenta, campana_id, fecha, gasto, alcance, mensajes, clientes) VALUES (1, 'c1', CURRENT_DATE, 10, 1000, 4, 1), (1, 'c1', CURRENT_DATE - 14, 6, 500, 2, 0)");
  await client.query("INSERT INTO meta_cuentas (empresa_id, red) VALUES (28, 'facebook')");
  await client.query("INSERT INTO meta_publicaciones VALUES (1, 'p1', NOW(), 30, 5), (1, 'p2', NOW() - interval '8 days', 10, 2)");
  await client.query("INSERT INTO meta_comentarios VALUES (1, 'respondido', NOW()), (1, 'error', NOW())");
  r = await llamar('GET', '/api/oficina/redes-crm/reporte?empresa=28&semanas=8');
  const ult = r.d.semanas[r.d.semanas.length - 1];
  ok('reporte: 8 semanas, la última con gasto, alcance, publicaciones, respondidos, nuevos por origen y vendidos', r.code === 200 && r.d.semanas.length === 8 && ult.gasto === 10 && ult.alcance === 1000
    && ult.publicaciones === 1 && ult.me_gusta === 30 && ult.respondidos === 1 && ult.vendidos === 1 && ult.monto === 250.5 && ult.nuevos >= 1, ult);
  ok('reporte: totales, costo por venta y moneda', r.d.totales.gasto === 16 && r.d.totales.vendidos === 1 && r.d.totales.costo_venta === 16 && r.d.moneda === 'USD', r.d.totales);
  r = await llamar('GET', '/api/oficina/redes-crm/reporte.csv?empresa=28&semanas=8');
  const lineas = String(r.body).split('\r\n');
  ok('CSV para Excel: cabecera en español, una fila por semana, separador «;»', r.code === 200 && /text\/csv/.test(r.h['Content-Type']) && /Semana desde;Gasto en anuncios/.test(lineas[0]) && lineas.length === 9, lineas[0]);
  ok('cambio de etapa queda en la auditoría', auditoria.some(a => a[1] === 'redes_crm_etapa'));

  console.log(pasos.join('\n'));
  const fallas = pasos.filter(p => p.startsWith('FALLA')).length;
  console.log(`\n${pasos.length - fallas} de ${pasos.length} pasos bien`);
  await client.query(`DROP TABLE IF EXISTS ${tablas}, empresas, meta_ads_diario, meta_ads_cuentas, meta_comentarios, meta_publicaciones, meta_cuentas CASCADE`);
  await sv.query(`DROP TABLE IF EXISTS ${tablas} CASCADE`);
  await client.end(); await sv.end(); process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
