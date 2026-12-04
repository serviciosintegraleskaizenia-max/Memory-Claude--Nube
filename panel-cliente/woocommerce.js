// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Tienda WooCommerce → Zentralia Desk (3 dic). Sin plugins de pago: se usan los webhooks que trae WooCommerce
// (WooCommerce → Ajustes → Avanzado → Webhooks). Cada aviso llega firmado con una clave secreta que genera Kaizen en Oficina.
//   Pedido creado / actualizado → cliente (se busca por correo o teléfono; si no existe se crea) + venta «WEB-<n.º>» con su estado.
//   Producto creado / actualizado → producto del catálogo con precio y stock de la tienda (la tienda manda en el stock).
//   Producto borrado → se quita del catálogo del Desk (las ventas guardan el nombre).
const crypto = require('crypto');

const MAX = 2 * 1024 * 1024;
const ESTADOS = {
  pending: 'Pendiente de pago', processing: 'Pagado · en preparación', 'on-hold': 'En espera', completed: 'Completado',
  cancelled: 'Cancelado', refunded: 'Devuelto', failed: 'Pago fallido', 'checkout-draft': 'Borrador'
};
const SIN_COBRO = ['cancelled', 'refunded', 'failed', 'checkout-draft'];
const PAGADO = ['processing', 'completed'];

module.exports = function instalarWoo({ ruta, pool, json, texto, cifrar, descifrar }) {
  async function preparar() {
    await pool.query(`CREATE TABLE IF NOT EXISTS desk_woo (
      cuenta_id INTEGER PRIMARY KEY REFERENCES cuentas(id) ON DELETE CASCADE, activo BOOLEAN NOT NULL DEFAULT FALSE,
      tienda TEXT NOT NULL DEFAULT '', secreto_enc TEXT NOT NULL DEFAULT '', recibidos INTEGER NOT NULL DEFAULT 0,
      ultimo TIMESTAMPTZ, ultimo_tema TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT now())`);
  }
  const listo = preparar().catch(e => console.error('WooCommerce: no pude preparar la tabla:', e.message));

  function leerCrudo(req) {
    return new Promise((ok, mal) => {
      const trozos = []; let total = 0;
      req.on('data', t => { total += t.length; if (total > MAX) { mal(new Error('grande')); req.destroy(); } else trozos.push(t); });
      req.on('end', () => ok(Buffer.concat(trozos)));
      req.on('error', mal);
    });
  }
  const num = v => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };
  const dia = v => String(v || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
  const limpioTel = t => String(t || '').replace(/[^\d+]/g, '');

  async function poner(cuentaId, col, id, datos) {
    await pool.query(`INSERT INTO desk_datos (cuenta_id, coleccion, id, datos, actualizado) VALUES ($1, $2, $3, $4, now())
      ON CONFLICT (cuenta_id, coleccion, id) DO UPDATE SET datos = EXCLUDED.datos, actualizado = now()`, [cuentaId, col, id, datos]);
  }
  async function leer(cuentaId, col, id) {
    return ((await pool.query('SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = $2 AND id = $3', [cuentaId, col, id])).rows[0] || {}).datos || null;
  }

  // Cliente del pedido: se busca por correo y luego por teléfono; si no está, se crea («Tienda web»).
  async function clienteDe(cuentaId, o) {
    const b = o.billing || {}, s = o.shipping || {};
    const mail = texto(b.email, 120).toLowerCase(), tel = texto(b.phone, 40);
    const nombre = texto([b.first_name, b.last_name].filter(Boolean).join(' ') || b.company || mail || 'Cliente de la tienda', 100);
    let fila = null;
    if (mail) fila = (await pool.query("SELECT id, datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'clientes' AND lower(datos->>'mail') = $2 LIMIT 1", [cuentaId, mail])).rows[0];
    if (!fila && limpioTel(tel).length >= 6) {
      const cand = (await pool.query("SELECT id, datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'clientes' AND datos->>'tel' <> ''", [cuentaId])).rows;
      fila = cand.find(c => limpioTel(c.datos.tel).endsWith(limpioTel(tel).slice(-8))) || null;
    }
    const dir = texto([s.address_1 || b.address_1, s.city || b.city, s.state || b.state].filter(Boolean).join(', '), 200);
    if (fila) {
      const d = fila.datos;
      const nuevo = { ...d, mail: d.mail || mail, tel: d.tel || tel, dir: d.dir || dir };
      if (JSON.stringify(nuevo) !== JSON.stringify(d)) await poner(cuentaId, 'clientes', fila.id, nuevo);
      return { id: fila.id, n: d.n || nombre };
    }
    const id = 'wc-c-' + (Number(o.customer_id) || crypto.createHash('sha1').update(mail || tel || nombre).digest('hex').slice(0, 10));
    const ya = await leer(cuentaId, 'clientes', id);
    await poner(cuentaId, 'clientes', id, { ...(ya || {}), n: (ya && ya.n) || nombre, emp: texto(b.company, 100), tel, mail, dir, doc: '', cumple: '', origen: 'Tienda web', canal: 'web',
      etapa: (ya && ya.etapa) || 0, notas: (ya && ya.notas) || '', campos: (ya && ya.campos) || [], chatwoot: null });
    return { id, n: (ya && ya.n) || nombre };
  }

  async function pedido(cuentaId, o) {
    if (!o || !o.id) return 'sin pedido';
    const estado = String(o.status || 'pending');
    const cli = await clienteDe(cuentaId, o);
    const items = (Array.isArray(o.line_items) ? o.line_items : []).slice(0, 200).map(i => {
      const cant = num(i.quantity) || 1;
      return { prodId: i.product_id ? 'wc-p-' + i.product_id : '', n: texto(i.name, 160) || 'Producto', cant, precio: num(i.price) || num(num(i.total) / cant) };
    });
    const envio = num(o.shipping_total);
    if (envio) items.push({ prodId: '', n: 'Envío' + (o.shipping_lines && o.shipping_lines[0] ? ' · ' + texto(o.shipping_lines[0].method_title, 60) : ''), cant: 1, precio: envio });
    const totalTienda = num(o.total);
    const anulado = SIN_COBRO.includes(estado);
    const pagado = PAGADO.includes(estado) || Boolean(o.date_paid);
    const id = 'wc-' + o.id, antes = await leer(cuentaId, 'ventas', id);
    const doc = {
      ...(antes || {}),
      n: 'WEB-' + texto(o.number || o.id, 20), f: dia(o.date_created), cli: cli.n, cliId: cli.id, items,
      det: items.filter(i => i.n.indexOf('Envío') !== 0).map(i => (i.cant !== 1 ? i.cant + ' x ' : '') + i.n).join(', ').slice(0, 300),
      // Pedidos cancelados, devueltos o fallidos no suman ni quedan «por cobrar».
      total: anulado ? 0 : totalTienda, total_tienda: totalTienda, moneda: texto(o.currency, 5),
      estado: ESTADOS[estado] || estado, canal: 'web', vend: (antes && antes.vend) || 0, desde: 'Tienda web',
      pagos: !anulado && pagado ? [{ f: dia(o.date_paid || o.date_created), monto: totalTienda, forma: texto(o.payment_method_title, 60) || 'Tienda web', banco: '', op: texto(o.transaction_id, 80), comprobante: '' }] : [],
      woo: { id: o.id, estado, nota: texto(o.customer_note, 500), actualizado: new Date().toISOString() }
    };
    await poner(cuentaId, 'ventas', id, doc);
    return `pedido ${doc.n} (${doc.estado})`;
  }

  async function producto(cuentaId, p, borrar) {
    if (!p || !p.id) return 'sin producto';
    const id = 'wc-p-' + p.id;
    if (borrar || p.status === 'trash') { await pool.query("DELETE FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'productos' AND id = $2", [cuentaId, id]); return 'producto borrado ' + p.id; }
    const antes = await leer(cuentaId, 'productos', id) || {};
    const controla = p.manage_stock === true || p.manage_stock === 'parent';
    const cat = texto(((p.categories || [])[0] || {}).name, 60) || 'Tienda web';
    const doc = {
      ...antes, cod: texto(p.sku, 40) || antes.cod || 'WEB-' + p.id, n: texto(p.name, 160) || 'Producto', cat,
      tipoVenta: p.virtual ? 'Servicio' : 'Por unidad', precio: num(p.price), stock: controla ? num(p.stock_quantity) : (p.stock_status === 'outofstock' ? 0 : null),
      min: antes.min ?? 0, costo: antes.costo || 0, ingreso: antes.ingreso || dia(p.date_created), vence: antes.vence || '', foto: antes.foto || '🛒',
      woo: { id: p.id, estado: p.status, url: texto(p.permalink, 300), actualizado: new Date().toISOString() }
    };
    await poner(cuentaId, 'productos', id, doc);
    return `producto ${doc.n}`;
  }

  // Aviso de la tienda. La firma (X-WC-Webhook-Signature) es HMAC-SHA256 del cuerpo con la clave secreta, en base64.
  ruta('POST', '/api/woocommerce/:usuario', async (req, res, [usuario]) => {
    await listo;
    let crudo;
    try { crudo = await leerCrudo(req); } catch (e) { return json(res, 413, { error: 'Demasiado grande.' }); }
    const c = (await pool.query(`SELECT c.id, w.activo, w.secreto_enc FROM cuentas c JOIN desk_woo w ON w.cuenta_id = c.id WHERE c.usuario = $1`, [String(usuario || '').toLowerCase()])).rows[0];
    if (!c || !c.activo) return json(res, 404, { error: 'No encontrado' });
    // Al guardar el webhook, WooCommerce manda una prueba «webhook_id=N»: se contesta bien para que quede activo.
    if (/^webhook_id=\d+$/.test(crudo.toString('utf8').trim())) return json(res, 200, { ok: true });
    const secreto = descifrar(c.secreto_enc);
    const firma = String(req.headers['x-wc-webhook-signature'] || '');
    const esperada = secreto ? crypto.createHmac('sha256', secreto).update(crudo).digest('base64') : '';
    if (!esperada || firma.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) {
      await pool.query("UPDATE desk_woo SET error = $2 WHERE cuenta_id = $1", [c.id, 'Llegó un aviso con la firma equivocada (' + new Date().toISOString().slice(0, 16).replace('T', ' ') + '). Revisa la clave secreta del webhook.']);
      return json(res, 401, { error: 'Firma no válida' });
    }
    const tema = String(req.headers['x-wc-webhook-topic'] || '');
    let datos; try { datos = JSON.parse(crudo.toString('utf8') || '{}'); } catch (e) { return json(res, 400, { error: 'JSON no válido' }); }
    let hecho = 'ignorado';
    try {
      if (/^order\.(created|updated|restored)$/.test(tema)) hecho = await pedido(c.id, datos);
      else if (tema === 'order.deleted') { await pool.query("UPDATE desk_datos SET datos = datos || jsonb_build_object('estado', 'Borrado en la tienda', 'total', 0, 'pagos', '[]'::jsonb) WHERE cuenta_id = $1 AND coleccion = 'ventas' AND id = $2", [c.id, 'wc-' + datos.id]); hecho = 'pedido borrado'; }
      else if (/^product\.(created|updated|restored)$/.test(tema)) hecho = await producto(c.id, datos, false);
      else if (tema === 'product.deleted') hecho = await producto(c.id, datos, true);
    } catch (e) {
      await pool.query('UPDATE desk_woo SET error = $2 WHERE cuenta_id = $1', [c.id, ('No se pudo guardar ' + tema + ': ' + e.message).slice(0, 300)]);
      return json(res, 500, { error: 'No se pudo guardar' });
    }
    await pool.query("UPDATE desk_woo SET recibidos = recibidos + 1, ultimo = now(), ultimo_tema = $2, error = '' WHERE cuenta_id = $1", [c.id, (tema + ' · ' + hecho).slice(0, 200)]);
    if (hecho !== 'ignorado') await pool.query("INSERT INTO desk_auditoria (cuenta_id, usuario_id, accion, detalle) VALUES ($1, NULL, 'tienda_web', $2)", [c.id, hecho.slice(0, 200)]);
    return json(res, 200, { ok: true });
  });

  // Desde Oficina (puente interno): encender, cambiar la dirección de la tienda, generar una clave nueva o apagar.
  async function configurar(c, f) {
    await listo;
    await pool.query('INSERT INTO desk_woo (cuenta_id) VALUES ($1) ON CONFLICT DO NOTHING', [c.id]);
    const w = (await pool.query('SELECT * FROM desk_woo WHERE cuenta_id = $1', [c.id])).rows[0];
    let secreto = '';
    if (f.nuevo_secreto || (f.activo && !w.secreto_enc)) secreto = crypto.randomBytes(24).toString('base64url');
    const tienda = typeof f.tienda === 'string' ? texto(f.tienda, 200).trim().replace(/\/+$/, '') : w.tienda;
    if (tienda && !/^https?:\/\/[^\s/]+/.test(tienda)) throw Object.assign(new Error('La dirección de la tienda debe empezar con https://'), { codigo: 400 });
    await pool.query('UPDATE desk_woo SET activo = $2, tienda = $3, secreto_enc = CASE WHEN $4 = \'\' THEN secreto_enc ELSE $4 END WHERE cuenta_id = $1',
      [c.id, typeof f.activo === 'boolean' ? f.activo : w.activo, tienda, secreto ? cifrar(secreto) : '']);
    return secreto; // solo se muestra una vez, al generarla
  }
  async function estado(c) {
    await listo;
    const w = (await pool.query('SELECT activo, tienda, recibidos, ultimo, ultimo_tema, error, (secreto_enc <> \'\') AS tiene_clave FROM desk_woo WHERE cuenta_id = $1', [c.id])).rows[0];
    const ventas = (await pool.query("SELECT count(*)::int AS n FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'ventas' AND id LIKE 'wc-%'", [c.id])).rows[0].n;
    const productos = (await pool.query("SELECT count(*)::int AS n FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'productos' AND id LIKE 'wc-p-%'", [c.id])).rows[0].n;
    return { ...(w || { activo: false, tienda: '', recibidos: 0, ultimo: null, ultimo_tema: '', error: '', tiene_clave: false }), ruta: '/api/woocommerce/' + c.usuario, ventas, productos };
  }
  return { configurar, estado };
};
