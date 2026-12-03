// Tienda WooCommerce → Zentralia Desk (3 dic). Correr con la Oficina de prueba (3301, usuario prog) y el panel del cliente (3120)
// con la cuenta «kaizen» y su Desk encendido (después de desk.prueba.js). Simula los webhooks firmados como los manda WooCommerce.
const crypto = require('crypto');
const O = 'http://127.0.0.1:3301', P = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
let cookie = '';
const oficina = async (ruta, cuerpo) => { const r = await fetch(O + ruta, cuerpo === undefined ? { headers: { cookie } } : { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return { code: r.status, d: await r.json().catch(() => ({})) }; };
let secreto = '';
const aviso = async (tema, datos, firma) => {
  const cuerpo = JSON.stringify(datos);
  const f = firma !== undefined ? firma : crypto.createHmac('sha256', secreto).update(cuerpo).digest('base64');
  const r = await fetch(P + '/api/woocommerce/kaizen', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-WC-Webhook-Topic': tema, 'X-WC-Webhook-Signature': f }, body: cuerpo });
  return { code: r.status, d: await r.json().catch(() => ({})) };
};
const pedido = (estado, extra = {}) => ({ id: 9001, number: '1050', status: estado, currency: 'USD', date_created: '2026-12-03T10:00:00', date_paid: estado === 'processing' || estado === 'completed' ? '2026-12-03T10:05:00' : null,
  total: '57.50', shipping_total: '7.50', payment_method_title: 'Tarjeta (Stripe)', transaction_id: 'pi_prueba', customer_id: 77, customer_note: 'Dejar en portería',
  billing: { first_name: 'Lucía', last_name: 'Prueba', email: 'Lucia.Prueba@ejemplo.com', phone: '+1 809 555 0101', address_1: 'Calle 1', city: 'Punta Cana' },
  shipping: {}, shipping_lines: [{ method_title: 'Delivery' }],
  line_items: [{ product_id: 501, name: 'Aceite de coco orgánico', quantity: 2, price: 15, total: '30' }, { product_id: 502, name: 'Miel cruda', quantity: 1, price: 20, total: '20' }], ...extra });
(async () => {
  const { Client } = require('pg');
  const db = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await db.connect();
  const cid = (await db.query("SELECT id FROM cuentas WHERE usuario = 'kaizen'")).rows[0].id;
  await db.query("DELETE FROM desk_datos WHERE cuenta_id = $1 AND (id LIKE 'wc-%')", [cid]);
  await db.query('DELETE FROM desk_woo WHERE cuenta_id = $1', [cid]).catch(() => {});
  await oficina('/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  let r = await aviso('order.created', pedido('pending'), 'x');
  ok('apagada: no recibe nada', r.code === 404, r);
  r = await oficina('/api/central/panel-cliente/woocommerce', { slug: 'kaizen', activo: true, tienda: 'tienda-sin-https' });
  ok('dirección mal escrita se rechaza', r.code === 400, r.d);
  r = await oficina('/api/central/panel-cliente/woocommerce', { slug: 'kaizen', activo: true, tienda: 'https://tienda.ejemplo.com/' });
  secreto = r.d.secreto;
  ok('encender genera la clave (una vez) y da la URL', r.code === 200 && secreto.length >= 24 && /\/api\/woocommerce\/kaizen$/.test(r.d.url) && r.d.estado.woo.activo && r.d.estado.woo.tienda === 'https://tienda.ejemplo.com', r.d);
  r = await oficina('/api/central/panel-cliente/estado?slug=kaizen');
  ok('el estado no muestra la clave', !JSON.stringify(r.d).includes(secreto), r.d.estado && r.d.estado.woo);
  const ping = await fetch(P + '/api/woocommerce/kaizen', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'webhook_id=12' });
  ok('la prueba de WooCommerce (webhook_id) responde bien', ping.status === 200, ping.status);
  r = await aviso('order.created', pedido('pending'), 'firma-falsa-firma-falsa-firma-falsa-firma=');
  ok('firma falsa: rechazada', r.code === 401, r);
  r = await aviso('product.created', { id: 501, name: 'Aceite de coco orgánico', sku: 'COCO-500', price: '15', manage_stock: true, stock_quantity: 40, status: 'publish', categories: [{ name: 'Aceites' }], permalink: 'https://tienda.ejemplo.com/coco' });
  let prod = (await db.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'productos' AND id = 'wc-p-501'", [cid])).rows[0];
  ok('producto nuevo con precio y stock', r.code === 200 && prod && prod.datos.cod === 'COCO-500' && prod.datos.stock === 40 && prod.datos.precio === 15 && prod.datos.cat === 'Aceites', prod);
  await db.query("UPDATE desk_datos SET datos = datos || '{\"costo\": 9}' WHERE cuenta_id = $1 AND coleccion = 'productos' AND id = 'wc-p-501'", [cid]);
  r = await aviso('product.updated', { id: 501, name: 'Aceite de coco orgánico', sku: 'COCO-500', price: '16.5', manage_stock: true, stock_quantity: 38, status: 'publish', categories: [{ name: 'Aceites' }] });
  prod = (await db.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'productos' AND id = 'wc-p-501'", [cid])).rows[0];
  ok('producto actualizado (precio y stock de la tienda, el costo del Desk se respeta)', prod.datos.stock === 38 && prod.datos.precio === 16.5 && prod.datos.costo === 9, prod.datos);
  r = await aviso('order.created', pedido('pending'));
  let v = (await db.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'ventas' AND id = 'wc-9001'", [cid])).rows[0];
  ok('pedido pendiente: venta WEB-1050 sin pago (por cobrar)', r.code === 200 && v.datos.n === 'WEB-1050' && v.datos.total === 57.5 && v.datos.pagos.length === 0 && v.datos.estado === 'Pendiente de pago' && v.datos.items.length === 3, v && v.datos);
  const cli = (await db.query("SELECT id, datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'clientes' AND lower(datos->>'mail') = 'lucia.prueba@ejemplo.com'", [cid])).rows;
  ok('cliente creado una sola vez, «Tienda web»', cli.length === 1 && cli[0].datos.origen === 'Tienda web' && v.datos.cliId === cli[0].id, cli);
  r = await aviso('order.updated', pedido('processing'));
  v = (await db.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'ventas' AND id = 'wc-9001'", [cid])).rows[0];
  ok('pagado: la venta queda cobrada', v.datos.pagos.length === 1 && v.datos.pagos[0].monto === 57.5 && v.datos.pagos[0].forma === 'Tarjeta (Stripe)' && v.datos.estado === 'Pagado · en preparación', v.datos);
  await aviso('order.updated', pedido('completed'));
  const ventas = (await db.query("SELECT count(*)::int AS n FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'ventas' AND id = 'wc-9001'", [cid])).rows[0].n;
  const clientes = (await db.query("SELECT count(*)::int AS n FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'clientes' AND lower(datos->>'mail') = 'lucia.prueba@ejemplo.com'", [cid])).rows[0].n;
  ok('los cambios no duplican la venta ni el cliente', ventas === 1 && clientes === 1, { ventas, clientes });
  await aviso('order.updated', pedido('refunded'));
  v = (await db.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'ventas' AND id = 'wc-9001'", [cid])).rows[0];
  ok('devuelto: no suma ni queda por cobrar', v.datos.total === 0 && v.datos.pagos.length === 0 && v.datos.total_tienda === 57.5 && v.datos.estado === 'Devuelto', v.datos);
  r = await aviso('product.deleted', { id: 501 });
  prod = (await db.query("SELECT 1 FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'productos' AND id = 'wc-p-501'", [cid])).rowCount;
  ok('producto borrado en la tienda sale del catálogo', r.code === 200 && prod === 0, prod);
  r = await oficina('/api/central/panel-cliente/estado?slug=kaizen');
  const w = r.d.estado.woo;
  ok('Oficina ve los avisos recibidos', w.recibidos >= 6 && w.ventas === 1 && !w.error, w);
  r = await oficina('/api/central/panel-cliente/woocommerce', { slug: 'kaizen', activo: true, tienda: 'https://tienda.ejemplo.com', nuevo_secreto: true });
  const viejo = secreto; secreto = r.d.secreto;
  ok('clave nueva: la vieja deja de servir', secreto && secreto !== viejo, r.d);
  const conVieja = await (async () => { const s = secreto; secreto = viejo; const x = await aviso('order.updated', pedido('completed')); secreto = s; return x; })();
  ok('aviso con la clave vieja: rechazado', conVieja.code === 401, conVieja);
  await oficina('/api/central/panel-cliente/woocommerce', { slug: 'kaizen', activo: false, tienda: 'https://tienda.ejemplo.com' });
  r = await aviso('order.updated', pedido('completed'));
  ok('apagada: deja de recibir', r.code === 404, r);
  await db.end();
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.message); });
