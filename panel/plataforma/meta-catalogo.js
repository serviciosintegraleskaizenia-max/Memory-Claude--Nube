// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Catálogo de tours y servicios de cada empresa en Meta (decisión del dueño, 1 dic): se crea y se llena desde Oficina,
// para mostrarlo en WhatsApp e Instagram cuando Meta apruebe, y para poder pedir el permiso catalog_management.
//   - Usa la misma conexión de «Continuar con Facebook · anuncios» (token de usuario cifrado en meta_ads_conexion),
//     que ahora pide también catalog_management.
//   - El catálogo vive en un portafolio comercial de Meta (el de la empresa si lo compartió con Kaizen como socio, o el de Kaizen).
//   - Cada producto: nombre, descripción, precio, moneda, enlace y foto. Meta descarga la foto desde una dirección pública
//     de Oficina (/catalogo-img/…), sin sesión, que solo entrega la imagen de ese producto.
//   - Se lee el estado de revisión de Meta de cada producto (aprobado, rechazado, pendiente).
'use strict';
const crypto = require('crypto');

const MONEDAS = ['USD', 'PEN', 'DOP', 'CRC', 'MXN', 'COP', 'EUR'];
const numero = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const error = (msg, codigo = 400) => Object.assign(new Error(msg), { codigo });

module.exports = function crearMetaCatalogo({ client, registrar, A, social }) {
  const activo = Boolean(A && social);

  async function preparar() {
    if (!activo) return;
    await client.query(`CREATE TABLE IF NOT EXISTS meta_catalogos (id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, catalogo_id TEXT NOT NULL,
      nombre TEXT NOT NULL DEFAULT '', negocio_id TEXT NOT NULL DEFAULT '', ultimo TIMESTAMPTZ, error TEXT NOT NULL DEFAULT '',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (empresa_id, catalogo_id))`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_productos (id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, catalogo INTEGER NOT NULL REFERENCES meta_catalogos(id) ON DELETE CASCADE,
      retailer_id TEXT NOT NULL, producto_id TEXT NOT NULL DEFAULT '', nombre TEXT NOT NULL DEFAULT '', descripcion TEXT NOT NULL DEFAULT '',
      precio NUMERIC NOT NULL DEFAULT 0, moneda TEXT NOT NULL DEFAULT 'USD', enlace TEXT NOT NULL DEFAULT '', disponible BOOLEAN NOT NULL DEFAULT TRUE,
      imagen BYTEA, imagen_tipo TEXT NOT NULL DEFAULT '', imagen_clave TEXT NOT NULL DEFAULT '', estado_meta TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '',
      actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (catalogo, retailer_id))`);
  }

  async function tokenDe(empresaId) {
    const con = (await client.query('SELECT token_enc FROM meta_ads_conexion WHERE empresa_id = $1', [empresaId]).catch(() => ({ rows: [] }))).rows[0];
    const token = con && A.descifrarAuto(con.token_enc);
    if (!token) throw error('Primero pulsa «Continuar con Facebook · anuncios» en la pestaña Conexiones (la misma conexión sirve para el catálogo).');
    return token;
  }
  const graph = (metodo, ruta, params, token) => social.graph(metodo, ruta, params, token);
  const origenDe = async req => new URL(await social.direccionVuelta(req)).origin;

  async function datosPantalla(empresaId) {
    const con = (await client.query("SELECT token_enc <> '' AS conectado FROM meta_ads_conexion WHERE empresa_id = $1", [empresaId]).catch(() => ({ rows: [] }))).rows[0];
    const catalogos = (await client.query('SELECT id, catalogo_id, nombre, negocio_id, ultimo, error FROM meta_catalogos WHERE empresa_id = $1 ORDER BY id', [empresaId])).rows;
    const productos = (await client.query(`SELECT id, catalogo, retailer_id, producto_id, nombre, descripcion, precio::float AS precio, moneda, enlace, disponible,
      imagen IS NOT NULL AS con_imagen, imagen_clave, estado_meta, error, actualizado FROM meta_productos WHERE empresa_id = $1 ORDER BY nombre`, [empresaId])).rows;
    return { conectado: Boolean(con && con.conectado), catalogos, productos, monedas: MONEDAS };
  }

  // Portafolios comerciales que ve la conexión (el de Kaizen y los de los clientes que lo compartieron como socio) y sus catálogos.
  async function negocios(empresaId) {
    const token = await tokenDe(empresaId);
    const d = await graph('GET', 'me/businesses', { fields: 'id,name', limit: 50 }, token);
    const lista = [];
    for (const b of d.data || []) {
      const cats = [];
      for (const ruta of ['owned_product_catalogs', 'client_product_catalogs']) {
        try { const c = await graph('GET', `${b.id}/${ruta}`, { fields: 'id,name,product_count', limit: 50 }, token); for (const x of c.data || []) if (!cats.some(y => y.id === String(x.id))) cats.push({ id: String(x.id), nombre: x.name || x.id, productos: numero(x.product_count) }); }
        catch (e) { /* sin permiso sobre ese tipo de catálogo */ }
      }
      lista.push({ id: String(b.id), nombre: b.name || b.id, catalogos: cats });
    }
    return { negocios: lista };
  }

  async function crearCatalogo(empresaId, f, u) {
    const negocio = texto(f.negocio_id, 30), nombre = texto(f.nombre, 100);
    if (!/^\d+$/.test(negocio)) throw error('Elige el portafolio comercial donde se crea el catálogo.');
    if (!nombre) throw error('Ponle nombre al catálogo (ej.: «Tours Somos Viajes»).');
    const r = await graph('POST', `${negocio}/owned_product_catalogs`, { name: nombre, vertical: 'commerce' }, await tokenDe(empresaId));
    await client.query(`INSERT INTO meta_catalogos (empresa_id, catalogo_id, nombre, negocio_id) VALUES ($1, $2, $3, $4) ON CONFLICT (empresa_id, catalogo_id) DO NOTHING`, [empresaId, String(r.id), nombre, negocio]);
    await registrar(u, 'meta_catalogo_crear', 'meta_catalogo', String(r.id), nombre, '', 'portafolio ' + negocio);
    return { ok: true, catalogo_id: String(r.id) };
  }
  async function vincularCatalogo(empresaId, f, u) {
    const id = texto(f.catalogo_id, 30), nombre = texto(f.nombre, 100) || id;
    if (!/^\d+$/.test(id)) throw error('Elige el catálogo.');
    const d = await graph('GET', id, { fields: 'id,name' }, await tokenDe(empresaId));
    await client.query(`INSERT INTO meta_catalogos (empresa_id, catalogo_id, nombre, negocio_id) VALUES ($1, $2, $3, $4)
      ON CONFLICT (empresa_id, catalogo_id) DO UPDATE SET nombre = EXCLUDED.nombre`, [empresaId, id, d.name || nombre, texto(f.negocio_id, 30)]);
    await registrar(u, 'meta_catalogo_vincular', 'meta_catalogo', id, d.name || nombre, '', '');
    await leerProductos(empresaId, id).catch(() => {});
    return { ok: true };
  }

  // Revisa lo que llega del formulario de producto. La foto llega como data:image/…;base64 (ya achicada en el navegador).
  function validarProducto(f) {
    const nombre = texto(f.nombre, 150); if (!nombre) return { error: 'Escribe el nombre (ej.: «Tour Isla Saona»).' };
    const descripcion = texto(f.descripcion, 5000); if (!descripcion) return { error: 'Escribe una descripción corta (qué incluye).' };
    const precio = Math.round(Number(f.precio) * 100) / 100; if (!(precio > 0 && precio <= 1000000)) return { error: 'Escribe el precio (mayor que 0).' };
    const moneda = String(f.moneda || '').toUpperCase(); if (!MONEDAS.includes(moneda)) return { error: 'Elige la moneda.' };
    const enlace = texto(f.enlace, 500); if (!/^https:\/\/\S+$/.test(enlace)) return { error: 'Meta exige un enlace https del producto (la página del tour o de la empresa).' };
    let imagen = null, tipo = '';
    if (f.imagen) {
      const m = String(f.imagen).match(/^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return { error: 'La foto debe ser JPG o PNG.' };
      imagen = Buffer.from(m[2], 'base64'); tipo = m[1] === 'png' ? 'image/png' : 'image/jpeg';
      if (imagen.length > 8 * 1024 * 1024) return { error: 'La foto pesa más de 8 MB.' };
    }
    return { p: { nombre, descripcion, precio, moneda, enlace, imagen, tipo, disponible: f.disponible !== false } };
  }
  const datosMeta = (p, imagenUrl) => ({ name: p.nombre, description: p.descripcion, price: Math.round(p.precio * 100), currency: p.moneda,
    url: p.enlace, image_url: imagenUrl, availability: p.disponible ? 'in stock' : 'out of stock', condition: 'new' });

  async function guardarProducto(empresaId, f, u, req) {
    const cat = (await client.query('SELECT * FROM meta_catalogos WHERE id = $1 AND empresa_id = $2', [Number(f.catalogo) || 0, empresaId])).rows[0];
    if (!cat) throw error('Elige el catálogo.');
    const v = validarProducto(f); if (v.error) throw error(v.error);
    const p = v.p, token = await tokenDe(empresaId);
    let fila = f.id ? (await client.query('SELECT * FROM meta_productos WHERE id = $1 AND empresa_id = $2', [Number(f.id), empresaId])).rows[0] : null;
    if (f.id && !fila) throw error('Producto no encontrado.', 404);
    if (!fila && !p.imagen) throw error('Sube una foto del tour o servicio (JPG o PNG).');
    if (!fila) {
      const retailer = 'z' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
      fila = (await client.query(`INSERT INTO meta_productos (empresa_id, catalogo, retailer_id, nombre) VALUES ($1, $2, $3, $4) RETURNING *`, [empresaId, cat.id, retailer, p.nombre])).rows[0];
    }
    const clave = p.imagen ? crypto.createHash('sha256').update(p.imagen).digest('hex').slice(0, 16) : fila.imagen_clave;
    await client.query(`UPDATE meta_productos SET nombre = $2, descripcion = $3, precio = $4, moneda = $5, enlace = $6, disponible = $7,
      imagen = COALESCE($8, imagen), imagen_tipo = CASE WHEN $8::bytea IS NULL THEN imagen_tipo ELSE $9 END, imagen_clave = $10, actualizado = NOW() WHERE id = $1`,
      [fila.id, p.nombre, p.descripcion, p.precio, p.moneda, p.enlace, p.disponible, p.imagen, p.tipo, clave]);
    const imagenUrl = `${await origenDe(req)}/catalogo-img/${fila.id}-${clave}.${(p.tipo || fila.imagen_tipo) === 'image/png' ? 'png' : 'jpg'}`;
    try {
      if (fila.producto_id) await graph('POST', fila.producto_id, datosMeta(p, imagenUrl), token);
      else {
        const r = await graph('POST', `${cat.catalogo_id}/products`, { retailer_id: fila.retailer_id, ...datosMeta(p, imagenUrl) }, token);
        await client.query('UPDATE meta_productos SET producto_id = $2 WHERE id = $1', [fila.id, String(r.id)]);
      }
      await client.query("UPDATE meta_productos SET error = '', estado_meta = CASE WHEN estado_meta = '' THEN 'pending' ELSE estado_meta END WHERE id = $1", [fila.id]);
    } catch (e) {
      await client.query('UPDATE meta_productos SET error = $2 WHERE id = $1', [fila.id, String(e.message).slice(0, 400)]);
      throw error('Meta no lo aceptó: ' + e.message, 502);
    }
    await registrar(u, f.id ? 'meta_producto_cambiar' : 'meta_producto_crear', 'meta_catalogo', String(fila.id), p.nombre, '', `${p.moneda} ${p.precio}`);
    return { ok: true, id: fila.id };
  }
  async function borrarProducto(empresaId, f, u) {
    const fila = (await client.query('SELECT * FROM meta_productos WHERE id = $1 AND empresa_id = $2', [Number(f.id) || 0, empresaId])).rows[0];
    if (!fila) throw error('Producto no encontrado.', 404);
    if (fila.producto_id) await graph('DELETE', fila.producto_id, {}, await tokenDe(empresaId));
    await client.query('DELETE FROM meta_productos WHERE id = $1', [fila.id]);
    await registrar(u, 'meta_producto_borrar', 'meta_catalogo', String(fila.id), fila.nombre, '', '');
    return { ok: true };
  }
  // Estado de revisión de Meta de cada producto (y productos creados en Meta que no estaban aquí, solo para verlos).
  async function leerProductos(empresaId, catalogoId) {
    const cats = (await client.query(`SELECT * FROM meta_catalogos WHERE empresa_id = $1 ${catalogoId ? 'AND catalogo_id = $2' : ''}`, catalogoId ? [empresaId, catalogoId] : [empresaId])).rows;
    if (!cats.length) return { revisados: 0 };
    const token = await tokenDe(empresaId);
    let n = 0;
    for (const c of cats) {
      try {
        const d = await graph('GET', `${c.catalogo_id}/products`, { fields: 'id,retailer_id,name,price,currency,availability,review_status,url', limit: 200 }, token);
        for (const x of d.data || []) {
          const r = await client.query('UPDATE meta_productos SET producto_id = $3, estado_meta = $4 WHERE catalogo = $1 AND retailer_id = $2', [c.id, String(x.retailer_id || ''), String(x.id), String(x.review_status || 'pending')]);
          if (!r.rowCount) {
            await client.query(`INSERT INTO meta_productos (empresa_id, catalogo, retailer_id, producto_id, nombre, precio, moneda, enlace, estado_meta)
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (catalogo, retailer_id) DO NOTHING`,
              [empresaId, c.id, String(x.retailer_id || x.id), String(x.id), x.name || '', numero(String(x.price || '').replace(/[^\d.]/g, '')), x.currency || 'USD', x.url || '', String(x.review_status || 'pending')]);
          }
          n++;
        }
        await client.query("UPDATE meta_catalogos SET ultimo = NOW(), error = '' WHERE id = $1", [c.id]);
      } catch (e) { await client.query('UPDATE meta_catalogos SET ultimo = NOW(), error = $2 WHERE id = $1', [c.id, String(e.message).slice(0, 300)]); }
    }
    return { revisados: n };
  }

  // Foto pública del producto (Meta la descarga). Solo con el número y la huella exactos; sin sesión.
  async function servirImagen(req, res, url) {
    const m = url.match(/^\/catalogo-img\/(\d+)-([0-9a-f]{16})\.(jpg|png)$/);
    if (!m) { res.writeHead(404); return res.end(); }
    const r = (await client.query('SELECT imagen, imagen_tipo FROM meta_productos WHERE id = $1 AND imagen_clave = $2 AND imagen IS NOT NULL', [Number(m[1]), m[2]])).rows[0];
    if (!r) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': r.imagen_tipo || 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    return res.end(r.imagen);
  }

  async function manejarOficina(req, res, url, u, { json, leerCuerpo }) {
    const q = new URL(req.url, 'http://x').searchParams;
    const f = req.method === 'POST' ? (await leerCuerpo(req)) || {} : {};
    const empresaId = Number(q.get('empresa') || f.empresa_id) || 0;
    if (!empresaId) return json(res, 400, { error: 'Elige la empresa.' });
    try {
      if (req.method === 'GET' && url === '/api/oficina/meta/catalogo') return json(res, 200, await datosPantalla(empresaId));
      if (u.grupo !== 'Programador') return json(res, 403, { error: 'Solo el programador crea o cambia el catálogo.' });
      if (req.method === 'GET' && url === '/api/oficina/meta/catalogo/negocios') return json(res, 200, await negocios(empresaId));
      if (req.method === 'POST' && url === '/api/oficina/meta/catalogo/crear') return json(res, 200, await crearCatalogo(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/catalogo/vincular') return json(res, 200, await vincularCatalogo(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/catalogo/producto') return json(res, 200, await guardarProducto(empresaId, f, u, req));
      if (req.method === 'POST' && url === '/api/oficina/meta/catalogo/producto/borrar') return json(res, 200, await borrarProducto(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/catalogo/revisar') return json(res, 200, await leerProductos(empresaId));
      if (req.method === 'POST' && url === '/api/oficina/meta/catalogo/quitar') {
        const c = (await client.query('DELETE FROM meta_catalogos WHERE id = $1 AND empresa_id = $2 RETURNING catalogo_id, nombre', [Number(f.id) || 0, empresaId])).rows[0];
        if (!c) return json(res, 404, { error: 'Catálogo no encontrado.' });
        await registrar(u, 'meta_catalogo_quitar', 'meta_catalogo', c.catalogo_id, c.nombre, '', 'solo se quita de Oficina; en Meta sigue');
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'No existe esa ruta.' });
    } catch (e) {
      return json(res, e.codigo || 500, { error: e.codigo ? e.message : 'No se pudo completar: ' + e.message });
    }
  }

  return { activo, preparar, manejarOficina, servirImagen, leerProductos, _probar: { validarProducto } };
};
