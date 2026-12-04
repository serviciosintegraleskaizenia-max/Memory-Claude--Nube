// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Ingresos (3 dic, pedido del dueño): todo lo que entra en una administración, en un solo lugar.
//  · Base de clientes: las empresas de la administración y los «clientes de servicios» (no tienen programa ni panel; ej. alguien a quien le hiciste un logo).
//  · Catálogo de servicios con precio (Logo, Campaña Meta mensual…).
//  · Ingreso de una vez o mensual (con su día). El mensual crea solo su cobro cada mes, 5 días antes; el aviso de pago lo prepara Oficina (Avisos y proformas).
//  · Recordatorios: el aviso vuelve a «por enviar» el día del pago y, si se atrasa, cada 3 días hasta que pague.
//  · El cliente sube el voucher desde su panel de correo o desde su Desk (4 dic): llega aquí como «voucher por revisar»; al aprobarlo se registra el pago con su recibo.
// Los cobros son los mismos de siempre (oficina_pagos): caja, recibos, abonos, estados de cuenta y avisos funcionan igual.
const DIAS_ANTES = 5;

module.exports = function crearIngresos({ client, registrar, A }) {
  const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  const monto = v => { const n = Number(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };
  const hoyLocal = () => new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10);
  const mesMas = (m, n) => { const [a, b] = m.split('-').map(Number); const d = new Date(Date.UTC(a, b - 1 + n, 1)); return d.toISOString().slice(0, 7); };

  const RE_MENSUALIDAD = 'mensualidad|zentralia|panel|desk|sistema|plan ';
  // Último mes de la mensualidad pagado SIN huecos: si falta pagar octubre, pagar noviembre no da por pagado octubre.
  // Cuenta la mensualidad automática de Empresas (auto_mes) y los ingresos mensuales marcados como mensualidad (rec_mes).
  async function mesPagadoSeguido(empresaId) {
    // También un cobro suelto llamado «Mensualidad …» (hecho a mano), con el mes de su fecha de pago.
    const r = await client.query(`WITH f AS (SELECT COALESCE(p.auto_mes, p.rec_mes, TO_CHAR(p.vence, 'YYYY-MM')) AS mes, p.pagado_el FROM oficina_pagos p
        LEFT JOIN oficina_recurrentes r ON r.id = p.recurrente_id
        WHERE p.empresa_id = $1 AND (p.auto_mes IS NOT NULL OR (p.rec_mes IS NOT NULL AND r.es_mensualidad IS TRUE)
          OR (p.recurrente_id IS NULL AND p.concepto ~* 'mensualidad')))
      SELECT MAX(mes) AS mes FROM f WHERE pagado_el IS NOT NULL AND mes < COALESCE((SELECT MIN(mes) FROM f WHERE pagado_el IS NULL), '9999-99')`, [empresaId]);
    return r.rows[0].mes || null;
  }
  // ¿Este cobro es de la mensualidad del sistema?
  async function esMensualidad(p) {
    if (!p) return false;
    if (p.auto_mes) return true;
    if (!p.recurrente_id) return /mensualidad/i.test(p.concepto || '');
    if (!p.rec_mes) return false;
    const r = await client.query('SELECT es_mensualidad FROM oficina_recurrentes WHERE id = $1', [p.recurrente_id]);
    return !!(r.rows[0] && r.rows[0].es_mensualidad);
  }

  async function preparar() {
    await client.query("ALTER TABLE empresas ADD COLUMN IF NOT EXISTS solo_cliente BOOLEAN NOT NULL DEFAULT FALSE");
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_servicios (
      id SERIAL PRIMARY KEY, administracion VARCHAR(20) NOT NULL, nombre TEXT NOT NULL, precio NUMERIC(12,2) NOT NULL DEFAULT 0,
      moneda VARCHAR(5) NOT NULL DEFAULT 'US$', frecuencia VARCHAR(10) NOT NULL DEFAULT 'unico', activo BOOLEAN NOT NULL DEFAULT TRUE, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_recurrentes (
      id SERIAL PRIMARY KEY, administracion VARCHAR(20) NOT NULL, empresa_id INTEGER NOT NULL, servicio_id INTEGER, concepto TEXT NOT NULL,
      monto NUMERIC(12,2) NOT NULL DEFAULT 0, moneda VARCHAR(5) NOT NULL DEFAULT 'US$', dia INTEGER NOT NULL DEFAULT 1, desde VARCHAR(7) NOT NULL,
      activo BOOLEAN NOT NULL DEFAULT TRUE, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    // ¿Este ingreso mensual es la mensualidad del sistema? Solo esos quitan el aviso «Pago vencido» del panel del cliente (4 dic, revisión:
    // antes cualquier ingreso mensual, ej. «Campaña Meta», daba por pagada la mensualidad). Los que ya existían se marcan por su nombre.
    await client.query('ALTER TABLE oficina_recurrentes ADD COLUMN IF NOT EXISTS es_mensualidad BOOLEAN');
    await client.query("UPDATE oficina_recurrentes SET es_mensualidad = (concepto ~* $1) WHERE es_mensualidad IS NULL", [RE_MENSUALIDAD]);
    await client.query('ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS recurrente_id INTEGER');
    await client.query('ALTER TABLE oficina_pagos ADD COLUMN IF NOT EXISTS rec_mes VARCHAR(7)');
    await client.query('CREATE UNIQUE INDEX IF NOT EXISTS oficina_pagos_recurrente ON oficina_pagos (recurrente_id, rec_mes) WHERE recurrente_id IS NOT NULL');
    await client.query(`CREATE TABLE IF NOT EXISTS oficina_vouchers (
      id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, origen VARCHAR(10) NOT NULL DEFAULT 'correo', ext_id INTEGER, pago_id INTEGER,
      usuario TEXT NOT NULL DEFAULT '', comprobante TEXT NOT NULL, comprobante_nombre TEXT NOT NULL DEFAULT '', monto NUMERIC(12,2), referencia TEXT NOT NULL DEFAULT '',
      metodo TEXT NOT NULL DEFAULT '', nota TEXT NOT NULL DEFAULT '', estado VARCHAR(12) NOT NULL DEFAULT 'pendiente', motivo TEXT NOT NULL DEFAULT '',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW(), revisado TIMESTAMPTZ, UNIQUE (empresa_id, origen, ext_id))`);
    await client.query('ALTER TABLE oficina_vouchers ADD COLUMN IF NOT EXISTS avisado BOOLEAN NOT NULL DEFAULT FALSE');
    await generarRecurrentes().catch(e => console.log('Ingresos mensuales:', e.message));
    setInterval(() => { generarRecurrentes().catch(e => console.log('Ingresos mensuales:', e.message)); sincronizarPaneles().catch(e => console.log('Vouchers de clientes:', e.message)); }, 2 * 60 * 1000).unref();
    setTimeout(() => sincronizarPaneles().catch(() => {}), 15000).unref();
  }

  // Cada ingreso mensual crea su cobro del mes 5 días antes del día de pago (una sola vez por mes).
  async function generarRecurrentes() {
    const hoy = hoyLocal(), mes = hoy.slice(0, 7);
    const lista = (await client.query('SELECT * FROM oficina_recurrentes WHERE activo')).rows;
    for (const r of lista) {
      for (const m of [mes, mesMas(mes, 1)]) {
        if (m < r.desde) continue;
        const vence = `${m}-${String(Math.min(28, Math.max(1, r.dia))).padStart(2, '0')}`;
        const avisar = new Date(vence + 'T12:00:00Z'); avisar.setUTCDate(avisar.getUTCDate() - DIAS_ANTES);
        if (hoy < avisar.toISOString().slice(0, 10)) continue;
        await client.query(`INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence, recurrente_id, rec_mes, nota)
          VALUES ($1, $2, $3, $4, $5, $6, $7, 'Ingreso mensual') ON CONFLICT DO NOTHING`, [r.empresa_id, `${r.concepto} · ${nombreMes(m)}`, r.monto, r.moneda, vence, r.id, m]);
      }
    }
    // Recordatorios del aviso de pago: vuelve a «por enviar» el día del pago y, si sigue sin pagar, cada 3 días.
    await client.query(`UPDATE oficina_documentos d SET estado = 'por_enviar', enviado = NULL, nota = CASE WHEN p.vence < $1::date THEN 'Recordatorio: pago vencido' ELSE 'Recordatorio: hoy vence' END
      FROM oficina_pagos p WHERE d.tipo = 'aviso' AND d.pago_id = p.id AND p.pagado_el IS NULL AND d.estado = 'enviado' AND d.enviado IS NOT NULL
        AND ((p.vence <= $1::date AND d.enviado::date < p.vence) OR (p.vence < $1::date AND d.enviado < NOW() - INTERVAL '3 days'))`, [hoy]);
  }
  const nombreMes = m => new Date(m + '-15T12:00:00Z').toLocaleDateString('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  function datosPara(adms, e) {
    const a = adms.get(e.administracion || 'kaizen') || {};
    let b = {}; try { b = typeof a.recibo_banco === 'string' ? JSON.parse(a.recibo_banco || '{}') : (a.recibo_banco || {}); } catch (err) { b = {}; }
    return [b.banco && 'Banco: ' + b.banco, b.tipo && 'Tipo: ' + b.tipo, b.cuenta && 'Cuenta: ' + b.cuenta, b.cci && 'CCI / interbancaria: ' + b.cci, b.titular && 'Titular: ' + b.titular, b.extra, a.recibo_condiciones].filter(Boolean).join('\n');
  }
  // Desk de cada empresa (4 dic): lo mismo, por el puente del panel del cliente.
  async function sincronizarDesks() {
    if (!A || !A.puente) return;
    const lista = (await client.query(`SELECT a.slug, e.* FROM automatizacion_clientes a JOIN empresas e ON e.id = a.empresa_id
      WHERE a.empresa_id IS NOT NULL AND NOT COALESCE(e.es_demo, FALSE)`).catch(() => ({ rows: [] }))).rows;
    if (!lista.length) return;
    const adms = new Map((await client.query('SELECT clave, nombre, recibo_banco, recibo_condiciones FROM oficina_administraciones')).rows.map(x => [x.clave, x]));
    for (const e of lista) {
      try {
        const vs = (await A.puente.vouchers(e.slug)).vouchers || [];
        for (const v of vs) {
          await client.query(`INSERT INTO oficina_vouchers (empresa_id, origen, ext_id, usuario, comprobante, comprobante_nombre, monto, referencia, metodo, nota, creado)
            VALUES ($1, 'desk', $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING`,
            [e.id, v.id, (v.nombre_usuario || v.usuario), v.comprobante, v.comprobante_nombre, v.monto, v.referencia, v.metodo, v.nota, v.creado]);
        }
        if (vs.length) await A.puente.vouchersImportados(e.slug, vs.map(v => v.id));
        for (const v of (await client.query("SELECT ext_id, estado, motivo FROM oficina_vouchers WHERE empresa_id = $1 AND origen = 'desk' AND estado <> 'pendiente' AND revisado > NOW() - INTERVAL '30 days' AND NOT COALESCE(avisado, FALSE)", [e.id])).rows) {
          await A.puente.voucherResultado(e.slug, v.ext_id, v.estado, v.motivo);
          await client.query("UPDATE oficina_vouchers SET avisado = TRUE WHERE empresa_id = $1 AND origen = 'desk' AND ext_id = $2", [e.id, v.ext_id]);
        }
        await A.puente.datosPago(e.slug, datosPara(adms, e));
      } catch (err) { /* Desk apagado o cuenta sin Desk: se intenta en la próxima vuelta */ }
    }
  }
  // Paneles de correo: traer los vouchers que subieron los clientes, devolverles el resultado y dejarles los datos para pagar.
  async function sincronizarPaneles() {
    await sincronizarDesks().catch(e => console.log('Vouchers del Desk:', e.message));
    if (!A) return;
    const empresas = (await client.query("SELECT * FROM empresas WHERE NOT COALESCE(sin_panel, FALSE) AND COALESCE(base_datos, '') <> '' AND NOT COALESCE(es_demo, FALSE)")).rows;
    const adms = new Map((await client.query('SELECT clave, nombre, recibo_banco, recibo_condiciones FROM oficina_administraciones')).rows.map(x => [x.clave, x]));
    for (const e of empresas) {
      try {
        await A.conEmpresa(e, async db => {
          await db.query(`CREATE TABLE IF NOT EXISTS zentralia_vouchers (id SERIAL PRIMARY KEY, usuario TEXT NOT NULL DEFAULT '', nombre_usuario TEXT NOT NULL DEFAULT '',
            comprobante TEXT NOT NULL, comprobante_nombre TEXT NOT NULL DEFAULT '', monto NUMERIC(12,2), referencia TEXT NOT NULL DEFAULT '', metodo TEXT NOT NULL DEFAULT '',
            nota TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT 'enviado', motivo TEXT NOT NULL DEFAULT '', importado BOOLEAN NOT NULL DEFAULT FALSE, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
          for (const v of (await db.query('SELECT * FROM zentralia_vouchers WHERE NOT importado ORDER BY id LIMIT 20')).rows) {
            await client.query(`INSERT INTO oficina_vouchers (empresa_id, origen, ext_id, usuario, comprobante, comprobante_nombre, monto, referencia, metodo, nota, creado)
              VALUES ($1, 'correo', $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING`,
              [e.id, v.id, (v.nombre_usuario || v.usuario), v.comprobante, v.comprobante_nombre, v.monto, v.referencia, v.metodo, v.nota, v.creado]);
            await db.query('UPDATE zentralia_vouchers SET importado = TRUE WHERE id = $1', [v.id]);
          }
          for (const v of (await client.query("SELECT ext_id, estado, motivo FROM oficina_vouchers WHERE empresa_id = $1 AND origen = 'correo' AND estado <> 'pendiente' AND revisado > NOW() - INTERVAL '30 days'", [e.id])).rows) {
            await db.query("UPDATE zentralia_vouchers SET estado = $2, motivo = $3 WHERE id = $1 AND estado = 'enviado'", [v.ext_id, v.estado === 'aprobado' ? 'aprobado' : 'rechazado', v.motivo]);
          }
          // Voucher aprobado en Oficina = ese mes está pagado: el panel quita el aviso «Pago vencido» (4 dic; también se pone al día con los ya aprobados).
          // (revisión 4 dic: solo la mensualidad y sin huecos; antes cualquier voucher aprobado, ej. de un logo, la daba por pagada)
          const ult = await mesPagadoSeguido(e.id);
          if (ult) await db.query(`UPDATE cuenta SET pagado = $1, pago = COALESCE(pago, '{}'::jsonb) - 'resta' - 'abonado', aviso_pago = '', actualizado = NOW()
            WHERE id = 1 AND COALESCE(pagado, '') < $1`, [ult]).catch(() => {});
          const datos = datosPara(adms, e);
          await db.query("CREATE TABLE IF NOT EXISTS zentralia_ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT '')");
          await db.query("INSERT INTO zentralia_ajustes (clave, valor) VALUES ('datos_pago', $1) ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor", [datos]);
        });
      } catch (err) { /* panel apagado: se intenta en la próxima vuelta */ }
    }
  }

  async function estado(adm) {
    const clientes = (await client.query(`SELECT id, nombre, COALESCE(nombre_oficina, '') AS nombre_oficina, telefono, correo_contacto, documento, notas, solo_cliente, sin_panel
      FROM empresas WHERE COALESCE(administracion, 'kaizen') = $1 AND NOT COALESCE(es_demo, FALSE) ORDER BY solo_cliente, lower(nombre)`, [adm])).rows;
    const servicios = (await client.query('SELECT *, precio::float AS precio FROM oficina_servicios WHERE administracion = $1 ORDER BY activo DESC, lower(nombre)', [adm])).rows;
    const recurrentes = (await client.query(`SELECT r.*, r.monto::float AS monto, e.nombre AS cliente FROM oficina_recurrentes r JOIN empresas e ON e.id = r.empresa_id
      WHERE r.administracion = $1 ORDER BY r.activo DESC, lower(e.nombre)`, [adm])).rows;
    const vouchers = (await client.query(`SELECT v.id, v.empresa_id, v.origen, v.pago_id, v.usuario, v.comprobante_nombre, v.monto::float AS monto, v.referencia, v.metodo, v.nota, v.estado, v.motivo,
        TO_CHAR(v.creado, 'YYYY-MM-DD HH24:MI') AS creado, e.nombre AS cliente FROM oficina_vouchers v JOIN empresas e ON e.id = v.empresa_id
      WHERE COALESCE(e.administracion, 'kaizen') = $1 AND (v.estado = 'pendiente' OR v.revisado > NOW() - INTERVAL '15 days') ORDER BY v.estado = 'pendiente' DESC, v.id DESC LIMIT 50`, [adm])).rows;
    return { clientes, servicios, recurrentes, vouchers };
  }

  let ultimaSync = 0;
  async function manejar(req, res, url, u, { json, leerCuerpo, puedeAdmin, permisos }) {
    const p = new URL(req.url, 'http://localhost').searchParams;
    if (req.method === 'GET' && url === '/api/oficina/ingresos') {
      const adm = p.get('administracion') || 'kaizen';
      if (!puedeAdmin(u, permisos, adm)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
      // Al abrir la pestaña se traen al momento los vouchers nuevos de los paneles (además de la vuelta cada 2 minutos).
      if (Date.now() - ultimaSync > 3000) { ultimaSync = Date.now(); sincronizarPaneles().catch(() => {}); }
      return json(res, 200, await estado(adm));
    }
    if (req.method === 'GET' && url === '/api/oficina/ingresos/voucher') {
      const v = (await client.query('SELECT v.comprobante, v.comprobante_nombre, COALESCE(e.administracion, \'kaizen\') AS adm FROM oficina_vouchers v JOIN empresas e ON e.id = v.empresa_id WHERE v.id = $1', [Number(p.get('id')) || 0])).rows[0];
      if (!v || !puedeAdmin(u, permisos, v.adm)) return json(res, 404, { error: 'No encontrado.' });
      if (p.get('datos')) return json(res, 200, { comprobante: v.comprobante, nombre: v.comprobante_nombre });
      const m = String(v.comprobante).match(/^data:([a-z/+.-]+);base64,(.+)$/);
      if (!m) return json(res, 404, { error: 'No encontrado.' });
      res.writeHead(200, { 'Content-Type': m[1], 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(v.comprobante_nombre || 'voucher')}`, 'X-Content-Type-Options': 'nosniff' });
      return res.end(Buffer.from(m[2], 'base64'));
    }
    if (req.method !== 'POST') return json(res, 404, { error: 'No encontrado.' });
    const f = await leerCuerpo(req);
    const adm = f.administracion === 'centralia' ? 'centralia' : 'kaizen';
    if (!puedeAdmin(u, permisos, adm)) return json(res, 403, { error: 'No tienes acceso a esta administración.' });
    // Cliente de servicios (no tiene programa ni panel): queda en la base de clientes de la administración.
    if (url === '/api/oficina/ingresos/cliente') {
      const nombre = texto(f.nombre, 120);
      if (!nombre) return json(res, 400, { error: 'Escribe el nombre del cliente.' });
      if (f.id) {
        const r = await client.query('UPDATE empresas SET nombre = $2, telefono = $3, correo_contacto = $4, documento = $5, notas = $6 WHERE id = $1 AND COALESCE(administracion, \'kaizen\') = $7 RETURNING id',
          [Number(f.id), nombre, texto(f.telefono, 40), texto(f.correo, 120), texto(f.documento, 40), texto(f.notas, 1000), adm]);
        if (!r.rowCount) return json(res, 404, { error: 'Ese cliente no existe.' });
        return json(res, 200, { ok: true, id: Number(f.id) });
      }
      const base = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 22) || 'cliente';
      let slug = 'cli-' + base, n = 2;
      while ((await client.query('SELECT 1 FROM empresas WHERE slug = $1', [slug])).rowCount) slug = `cli-${base}-${n++}`.slice(0, 30);
      const r = await client.query(`INSERT INTO empresas (slug, nombre, estado, sin_panel, solo_cliente, administracion, telefono, correo_contacto, documento, notas)
        VALUES ($1, $2, 'activa', TRUE, TRUE, $3, $4, $5, $6, $7) RETURNING id`, [slug, nombre, adm, texto(f.telefono, 40), texto(f.correo, 120), texto(f.documento, 40), texto(f.notas, 1000)]);
      await registrar(u, 'ingresos_cliente', 'empresa', slug, '', adm, nombre);
      return json(res, 200, { ok: true, id: r.rows[0].id });
    }
    if (url === '/api/oficina/ingresos/servicio') {
      if (f.borrar) { await client.query('DELETE FROM oficina_servicios WHERE id = $1 AND administracion = $2', [Number(f.id), adm]); return json(res, 200, { ok: true }); }
      const nombre = texto(f.nombre, 120);
      if (!nombre) return json(res, 400, { error: 'Escribe el nombre del servicio.' });
      const vals = [adm, nombre, Math.max(0, monto(f.precio)), texto(f.moneda, 5) || 'US$', f.frecuencia === 'mensual' ? 'mensual' : 'unico', f.activo !== false];
      if (f.id) await client.query('UPDATE oficina_servicios SET administracion = $1, nombre = $2, precio = $3, moneda = $4, frecuencia = $5, activo = $6 WHERE id = $7 AND administracion = $1', [...vals, Number(f.id)]);
      else await client.query('INSERT INTO oficina_servicios (administracion, nombre, precio, moneda, frecuencia, activo) VALUES ($1, $2, $3, $4, $5, $6)', vals);
      return json(res, 200, { ok: true });
    }
    // Nuevo ingreso: de una vez (un cobro con su fecha) o mensual (se crea solo cada mes).
    if (url === '/api/oficina/ingresos/nuevo') {
      const e = (await client.query("SELECT id, nombre FROM empresas WHERE id = $1 AND COALESCE(administracion, 'kaizen') = $2", [Number(f.empresa_id) || 0, adm])).rows[0];
      if (!e) return json(res, 400, { error: 'Elige el cliente (o créalo).' });
      const concepto = texto(f.concepto, 200), m = monto(f.monto), moneda = texto(f.moneda, 5) || 'US$';
      if (!concepto) return json(res, 400, { error: 'Escribe qué le cobras (ej.: Logo, Campaña Meta).' });
      if (!(m > 0)) return json(res, 400, { error: 'Escribe el monto.' });
      if (f.frecuencia === 'mensual') {
        const dia = Math.min(28, Math.max(1, Number(f.dia) || 1));
        const desde = /^\d{4}-\d{2}$/.test(f.desde || '') ? f.desde : hoyLocal().slice(0, 7);
        const esMen = typeof f.es_mensualidad === 'boolean' ? f.es_mensualidad : new RegExp(RE_MENSUALIDAD, 'i').test(concepto);
        const r = await client.query('INSERT INTO oficina_recurrentes (administracion, empresa_id, servicio_id, concepto, monto, moneda, dia, desde, es_mensualidad) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id',
          [adm, e.id, Number(f.servicio_id) || null, concepto, m, moneda, dia, desde, esMen]);
        await generarRecurrentes();
        // El primer mes queda creado ya (aunque falten más de 5 días), para poder cobrarlo o registrarlo.
        const vence = `${desde}-${String(dia).padStart(2, '0')}`;
        await client.query(`INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence, recurrente_id, rec_mes, nota) VALUES ($1, $2, $3, $4, $5, $6, $7, 'Ingreso mensual') ON CONFLICT DO NOTHING`,
          [e.id, `${concepto} · ${nombreMes(desde)}`, m, moneda, vence, r.rows[0].id, desde]);
        const pago = (await client.query('SELECT id FROM oficina_pagos WHERE recurrente_id = $1 AND rec_mes = $2', [r.rows[0].id, desde])).rows[0];
        await registrar(u, 'ingreso_mensual', 'empresa', e.nombre, '', `${moneda} ${m} el día ${dia}`, concepto);
        return json(res, 200, { ok: true, recurrente_id: r.rows[0].id, pago_id: pago && pago.id });
      }
      const vence = /^\d{4}-\d{2}-\d{2}$/.test(f.fecha || '') ? f.fecha : hoyLocal();
      const r = await client.query("INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence, nota) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id", [e.id, concepto, m, moneda, vence, texto(f.nota, 300) || 'Servicio']);
      await registrar(u, 'ingreso_unico', 'empresa', e.nombre, '', `${moneda} ${m}`, concepto);
      return json(res, 200, { ok: true, pago_id: r.rows[0].id });
    }
    if (url === '/api/oficina/ingresos/recurrente' && typeof f.es_mensualidad === 'boolean') {
      const r = await client.query('UPDATE oficina_recurrentes SET es_mensualidad = $2 WHERE id = $1 AND administracion = $3 RETURNING concepto', [Number(f.id), f.es_mensualidad, adm]);
      if (!r.rowCount) return json(res, 404, { error: 'No encontrado.' });
      await registrar(u, 'ingreso_mensual_tipo', 'recurrente', f.id, '', f.es_mensualidad ? 'mensualidad del sistema' : 'otro servicio', r.rows[0].concepto);
      return json(res, 200, { ok: true });
    }
    if (url === '/api/oficina/ingresos/recurrente') {
      const r = await client.query('UPDATE oficina_recurrentes SET activo = $2 WHERE id = $1 AND administracion = $3 RETURNING concepto', [Number(f.id), f.activo === true, adm]);
      if (!r.rowCount) return json(res, 404, { error: 'No encontrado.' });
      await registrar(u, 'ingreso_mensual_estado', 'recurrente', f.id, '', f.activo ? 'activo' : 'pausado', r.rows[0].concepto);
      return json(res, 200, { ok: true });
    }
    // Voucher del cliente: aprobado (con el cobro al que corresponde: el pago lo registra la pantalla con el voucher) o rechazado con motivo.
    if (url === '/api/oficina/ingresos/voucher') {
      const v = (await client.query("SELECT v.* FROM oficina_vouchers v JOIN empresas e ON e.id = v.empresa_id WHERE v.id = $1 AND COALESCE(e.administracion, 'kaizen') = $2", [Number(f.id), adm])).rows[0];
      if (!v) return json(res, 404, { error: 'Voucher no encontrado.' });
      if (f.accion === 'rechazar') {
        await client.query("UPDATE oficina_vouchers SET estado = 'rechazado', motivo = $2, revisado = NOW() WHERE id = $1", [v.id, texto(f.motivo, 300) || 'No se pudo verificar el pago.']);
        await registrar(u, 'voucher_rechazado', 'voucher', v.id, '', '', texto(f.motivo, 300));
      } else {
        const pago = (await client.query('SELECT pagado_el FROM oficina_pagos WHERE id = $1 AND empresa_id = $2', [Number(f.pago_id) || 0, v.empresa_id])).rows[0];
        if (!pago || !pago.pagado_el) return json(res, 400, { error: 'Primero registra el pago del cobro con este voucher.' });
        await client.query("UPDATE oficina_vouchers SET estado = 'aprobado', pago_id = $2, revisado = NOW() WHERE id = $1", [v.id, Number(f.pago_id)]);
        await registrar(u, 'voucher_aprobado', 'voucher', v.id, '', String(f.pago_id), '');
      }
      sincronizarPaneles().catch(() => {});
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'No encontrado.' });
  }
  async function porRevisar() { return Number((await client.query("SELECT COUNT(*) AS n FROM oficina_vouchers WHERE estado = 'pendiente'")).rows[0].n); }
  return { preparar, manejar, generarRecurrentes, sincronizarPaneles, porRevisar, mesPagadoSeguido, esMensualidad };
};
