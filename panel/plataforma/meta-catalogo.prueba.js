// Uso: PGPASSWORD=... node panel/plataforma/meta-catalogo.prueba.js (base de prueba «meta_prueba»; necesita el módulo pg).
// Prueba del catálogo (meta-catalogo.js) con un Meta simulado: portafolios → crear catálogo → producto con foto (la foto
// queda en una dirección pública que Meta descarga) → cambiar → estado de revisión → borrar. Nada sale a Meta de verdad.
process.env.META_GRAPH = 'http://127.0.0.1:3993';
const http = require('http');
const { Client } = require('pg');
const crearMetaSocial = require('./meta-social.js');
const crearMetaCatalogo = require('./meta-catalogo.js');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));

const llamadas = [], estado = { productos: [], falla: false };
const enviar = (res, code, d) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => {
  const u = new URL(req.url, 'http://x'), ruta = u.pathname.replace(/^\/v\d+\.\d+\//, '');
  const params = req.method === 'GET' ? Object.fromEntries(u.searchParams) : Object.fromEntries(new URLSearchParams(b));
  llamadas.push({ metodo: req.method, ruta, params });
  if (params.access_token !== 'USUARIO') return enviar(res, 400, { error: { message: 'token equivocado', code: 190 } });
  if (ruta === 'me/businesses') return enviar(res, 200, { data: [{ id: '1407345434652908', name: 'Kaizen Consulting' }, { id: '222', name: 'Somos Viajes' }] });
  if (ruta === '1407345434652908/owned_product_catalogs' && req.method === 'GET') return enviar(res, 200, { data: [] });
  if (ruta === '222/owned_product_catalogs') return enviar(res, 403, { error: { message: 'sin permiso' } });
  if (ruta === '222/client_product_catalogs') return enviar(res, 200, { data: [{ id: '9001', name: 'Tours SV', product_count: 4 }] });
  if (ruta.endsWith('/client_product_catalogs')) return enviar(res, 200, { data: [] });
  if (ruta === '1407345434652908/owned_product_catalogs' && req.method === 'POST') return enviar(res, 200, { id: '8001' });
  if (ruta === '9001' && req.method === 'GET') return enviar(res, 200, { id: '9001', name: 'Tours SV' });
  if (ruta === '8001/products' && req.method === 'POST') { if (estado.falla) return enviar(res, 400, { error: { message: 'Invalid image_url' } }); estado.productos.push({ id: 'p' + (estado.productos.length + 1), ...params }); return enviar(res, 200, { id: 'p' + estado.productos.length }); }
  if (ruta === '8001/products' && req.method === 'GET') return enviar(res, 200, { data: estado.productos.map(p => ({ id: p.id, retailer_id: p.retailer_id, name: p.name, price: '$' + (p.price / 100), currency: p.currency, review_status: 'approved' })).concat([{ id: 'p-meta', retailer_id: 'hecho-en-meta', name: 'Hecho en Meta', price: '$10.00', currency: 'USD', review_status: 'rejected' }]) });
  if (ruta === '9001/products') return enviar(res, 200, { data: [] });
  if (/^p\d+$/.test(ruta) && req.method === 'POST') { const p = estado.productos.find(x => x.id === ruta); Object.assign(p, params); return enviar(res, 200, { success: true }); }
  if (/^p\d+$/.test(ruta) && req.method === 'DELETE') { estado.productos = estado.productos.filter(x => x.id !== ruta); return enviar(res, 200, { success: true }); }
  enviar(res, 404, { error: { message: 'ruta simulada no existe: ' + ruta } });
}); }).listen(3993, '127.0.0.1');

(async () => {
  const client = new Client({ host: '127.0.0.1', user: 'postgres', password: process.env.PGPASSWORD || 'prueba123', database: process.env.PGDATABASE || 'meta_prueba' }); await client.connect();
  await client.query('DROP TABLE IF EXISTS meta_productos, meta_catalogos CASCADE');
  await client.query("CREATE TABLE IF NOT EXISTS meta_ads_conexion (empresa_id INTEGER PRIMARY KEY, usuario TEXT NOT NULL DEFAULT '', token_enc TEXT NOT NULL DEFAULT '', vence TIMESTAMPTZ, error TEXT NOT NULL DEFAULT '', disponibles TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT NOW())");
  await client.query('DELETE FROM meta_ads_conexion WHERE empresa_id IN (8, 9)');
  const cifrar = s => 'enc:' + Buffer.from(String(s)).toString('base64');
  const A = { cifrarAuto: cifrar, descifrarAuto: s => String(s || '').startsWith('enc:') ? Buffer.from(s.slice(4), 'base64').toString() : '', secretoAppMeta: async () => 'SECRETO' };
  const auditoria = []; const registrar = async (...a) => auditoria.push(a);
  const social = crearMetaSocial({ client, config: { sesion: { secreto: 'secreto-sesion' } }, registrar, A, conocimiento: {} });
  await social.preparar();
  const cat = crearMetaCatalogo({ client, registrar, A, social: social.interno });
  await cat.preparar();
  const prog = { usuario: 'kaizen', grupo: 'Programador' }, socio = { usuario: 'jose', grupo: 'Socio' };
  const req = (metodo, ruta) => ({ method: metodo, url: ruta, headers: { host: 'oficina.prueba', 'x-forwarded-proto': 'https' } });
  const llamar = async (u, metodo, ruta, cuerpo) => { const out = {}; await cat.manejarOficina(req(metodo, ruta), {}, ruta.split('?')[0], u, { json: (r, c, d) => { out.code = c; out.d = d; }, leerCuerpo: async () => cuerpo || {} }); return out; };

  let r = await llamar(prog, 'GET', '/api/oficina/meta/catalogo/negocios?empresa=8');
  ok('sin la conexión de anuncios: explica que hay que conectar', r.code === 400 && /Continuar con Facebook/.test(r.d.error), r.d);
  await client.query("INSERT INTO meta_ads_conexion (empresa_id, usuario, token_enc) VALUES (8, 'kaizen', $1)", [cifrar('USUARIO')]);
  r = await llamar(prog, 'GET', '/api/oficina/meta/catalogo?empresa=8');
  ok('pantalla: conectado y sin catálogos', r.code === 200 && r.d.conectado && r.d.catalogos.length === 0 && r.d.monedas.includes('PEN'), r.d);
  r = await llamar(socio, 'GET', '/api/oficina/meta/catalogo/negocios?empresa=8');
  ok('el socio solo ve, no crea', r.code === 403);
  r = await llamar(prog, 'GET', '/api/oficina/meta/catalogo/negocios?empresa=8');
  ok('portafolios: el de Kaizen y el de un cliente con su catálogo compartido', r.code === 200 && r.d.negocios.length === 2 && r.d.negocios[1].catalogos[0].id === '9001', r.d);
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/crear', { empresa_id: 8, negocio_id: '1407345434652908', nombre: '' });
  ok('crear: pide nombre', r.code === 400 && /nombre/.test(r.d.error));
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/crear', { empresa_id: 8, negocio_id: '1407345434652908', nombre: 'Tours Kaizen' });
  const crear = llamadas.find(l => l.metodo === 'POST' && l.ruta === '1407345434652908/owned_product_catalogs');
  ok('crear: catálogo de comercio en el portafolio elegido', r.code === 200 && r.d.catalogo_id === '8001' && crear.params.vertical === 'commerce' && crear.params.name === 'Tours Kaizen', crear);
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/vincular', { empresa_id: 8, catalogo_id: '9001', negocio_id: '222' });
  ok('vincular un catálogo que ya existe (compartido por el cliente)', r.code === 200);
  r = await llamar(prog, 'GET', '/api/oficina/meta/catalogo?empresa=8');
  const c1 = r.d.catalogos.find(c => c.catalogo_id === '8001');
  ok('pantalla: los dos catálogos', r.d.catalogos.length === 2 && c1, r.d.catalogos);

  const png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex').toString('base64');
  const base = { empresa_id: 8, catalogo: c1.id, nombre: 'Tour Isla Saona', descripcion: 'Día completo con almuerzo y bebidas.', precio: 89.5, moneda: 'USD', enlace: 'https://somosviajes.com/saona', imagen: png };
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/producto', { ...base, enlace: 'http://sin-https' });
  ok('producto: exige enlace https', r.code === 400 && /https/.test(r.d.error));
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/producto', { ...base, imagen: '' });
  ok('producto nuevo: exige la foto', r.code === 400 && /foto/.test(r.d.error));
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/producto', { ...base, precio: 0 });
  ok('producto: exige precio', r.code === 400 && /precio/.test(r.d.error));
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/producto', base);
  const pm = estado.productos[0];
  ok('producto: se crea en Meta con precio en centavos, moneda, enlace, disponible y foto en una dirección pública de Oficina', r.code === 200 && pm && pm.price === '8950' && pm.currency === 'USD'
    && pm.availability === 'in stock' && pm.condition === 'new' && /^https:\/\/oficina\.prueba\/catalogo-img\/\d+-[0-9a-f]{16}\.png$/.test(pm.image_url) && pm.retailer_id, pm);
  const idLocal = r.d.id;
  // La foto pública
  const servir = async ruta => { const out = { code: 0, body: null, h: {} }; await cat.servirImagen({ method: 'GET', url: ruta }, { writeHead: (c, h) => { out.code = c; out.h = h || {}; }, end: b => { out.body = b; } }, ruta); return out; };
  const rutaImg = new URL(pm.image_url).pathname;
  let img = await servir(rutaImg);
  ok('la foto se entrega sin sesión con su tipo', img.code === 200 && img.h['Content-Type'] === 'image/png' && img.body.length > 10, { code: img.code, h: img.h });
  img = await servir(rutaImg.replace(/-[0-9a-f]{16}\./, '-0000000000000000.'));
  ok('con otra huella no entrega nada', img.code === 404);
  img = await servir('/catalogo-img/../../etc/passwd');
  ok('rutas raras: nada', img.code === 404);
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/producto', { ...base, id: idLocal, precio: 95, imagen: '', disponible: false });
  ok('cambiar: actualiza el producto en Meta sin volver a subir la foto', r.code === 200 && estado.productos[0].price === '9500' && estado.productos[0].availability === 'out of stock' && estado.productos[0].image_url === pm.image_url, estado.productos[0]);
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/revisar', { empresa_id: 8 });
  r = await llamar(prog, 'GET', '/api/oficina/meta/catalogo?empresa=8');
  const prod = r.d.productos.find(p => p.id === idLocal), deMeta = r.d.productos.find(p => p.retailer_id === 'hecho-en-meta');
  ok('estado de revisión de Meta: aprobado; y se ven los productos hechos directo en Meta', prod.estado_meta === 'approved' && prod.precio === 95 && deMeta && deMeta.estado_meta === 'rejected', { prod, deMeta });
  estado.falla = true;
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/producto', { ...base, nombre: 'Tour Catalina' });
  ok('si Meta lo rechaza: muestra el motivo y queda anotado', r.code === 502 && /Invalid image_url/.test(r.d.error), r.d);
  estado.falla = false;
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/producto/borrar', { empresa_id: 9, id: idLocal });
  ok('no deja borrar productos de otra empresa', r.code === 404);
  r = await llamar(prog, 'POST', '/api/oficina/meta/catalogo/producto/borrar', { empresa_id: 8, id: idLocal });
  ok('borrar: se borra en Meta y aquí', r.code === 200 && !estado.productos.some(p => p.id === 'p1') && !(await client.query('SELECT 1 FROM meta_productos WHERE id = $1', [idLocal])).rows.length);
  ok('todo queda en la auditoría', ['meta_catalogo_crear', 'meta_catalogo_vincular', 'meta_producto_crear', 'meta_producto_cambiar', 'meta_producto_borrar'].every(t => auditoria.some(a => a[1] === t)), auditoria.map(a => a[1]));

  console.log(pasos.join('\n'));
  const fallas = pasos.filter(p => p.startsWith('FALLA')).length;
  console.log(`\n${pasos.length - fallas} de ${pasos.length} pasos bien`);
  await client.query('DROP TABLE IF EXISTS meta_productos, meta_catalogos CASCADE');
  await client.end(); process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
