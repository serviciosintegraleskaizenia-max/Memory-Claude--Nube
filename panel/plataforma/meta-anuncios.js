// Anuncios de Meta de cada empresa (pedido del dueño, 1 dic) · parte 1: conexión y reporte.
//   - «Conectar anuncios»: inicio de sesión de Facebook (misma app Zentralia WB y misma dirección de vuelta que las páginas),
//     se guarda el token de usuario cifrado y se eligen las cuentas publicitarias de la empresa.
//   - Cada hora se leen de Meta la cuenta, sus campañas y sus números por día (gasto, alcance, clics, mensajes, clientes).
//   - Reporte en Oficina: últimos 7 días contra los 7 anteriores, por campaña, y el texto del reporte semanal.
//   - Contador de llamadas a la API de anuncios (Meta pide 500 en 15 días con 85 % de éxito para el acceso avanzado).
// Esta parte solo LEE: no crea, no cambia ni gasta nada. Crear anuncios (en pausa), clientes potenciales → CRM y reglas
// automáticas van en las partes siguientes (por eso ya se piden esos permisos al conectar).
'use strict';

const REVISAR_MS = 60 * 60 * 1000;
const PERMISOS = ['ads_read', 'ads_management', 'business_management', 'leads_retrieval', 'pages_manage_ads', 'pages_show_list', 'pages_read_engagement'];
const ACC_MENSAJES = ['onsite_conversion.messaging_conversation_started_7d'];
const ACC_CLIENTES = ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead'];
const ESTADO_CUENTA = { 1: 'Activa', 2: 'Desactivada', 3: 'Pago pendiente', 7: 'En revisión de riesgo', 8: 'Pago pendiente de liquidar', 9: 'En periodo de gracia', 100: 'Cierre pendiente', 101: 'Cerrada', 201: 'Activa (otra)', 202: 'Cerrada (otra)' };

const numero = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
// Meta devuelve las acciones como lista [{action_type, value}]. Se toma la primera que exista (no se suman: se repiten).
function accion(lista, tipos) {
  for (const t of tipos) { const a = (lista || []).find(x => x.action_type === t); if (a) return Math.round(numero(a.value)); }
  return 0;
}
const actId = id => 'act_' + String(id || '').replace(/^act_/, '');

module.exports = function crearMetaAnuncios({ client, registrar, A, social }) {
  const activo = Boolean(A && social);

  async function preparar() {
    if (!activo) return;
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_conexion (empresa_id INTEGER PRIMARY KEY, usuario TEXT NOT NULL DEFAULT '',
      token_enc TEXT NOT NULL DEFAULT '', vence TIMESTAMPTZ, error TEXT NOT NULL DEFAULT '', disponibles TEXT NOT NULL DEFAULT '',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_cuentas (
      id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, cuenta_id TEXT NOT NULL, nombre TEXT NOT NULL DEFAULT '', moneda TEXT NOT NULL DEFAULT '',
      estado INTEGER NOT NULL DEFAULT 0, gastado_total NUMERIC NOT NULL DEFAULT 0, ultimo TIMESTAMPTZ, error TEXT NOT NULL DEFAULT '',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (empresa_id, cuenta_id))`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_campanas (
      cuenta INTEGER NOT NULL REFERENCES meta_ads_cuentas(id) ON DELETE CASCADE, campana_id TEXT NOT NULL, nombre TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT '', objetivo TEXT NOT NULL DEFAULT '', presupuesto_diario NUMERIC, presupuesto_total NUMERIC,
      actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (cuenta, campana_id))`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_diario (
      cuenta INTEGER NOT NULL REFERENCES meta_ads_cuentas(id) ON DELETE CASCADE, campana_id TEXT NOT NULL, fecha DATE NOT NULL,
      gasto NUMERIC NOT NULL DEFAULT 0, impresiones INTEGER NOT NULL DEFAULT 0, alcance INTEGER NOT NULL DEFAULT 0, clics INTEGER NOT NULL DEFAULT 0,
      mensajes INTEGER NOT NULL DEFAULT 0, clientes INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (cuenta, campana_id, fecha))`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_llamadas (fecha DATE PRIMARY KEY, ok INTEGER NOT NULL DEFAULT 0, error INTEGER NOT NULL DEFAULT 0)`);
    social.alVolverAnuncios(alVolver);
    setTimeout(() => revisarTodo().catch(e => console.log('Anuncios de Meta:', e.message)), 60 * 1000).unref();
    setInterval(() => revisarTodo().catch(e => console.log('Anuncios de Meta:', e.message)), REVISAR_MS).unref();
  }

  // Cada llamada a la API de anuncios se cuenta (bien o con error) para ver el avance hacia las 500 de Meta.
  async function contar(bien) {
    await client.query(`INSERT INTO meta_ads_llamadas (fecha, ok, error) VALUES (CURRENT_DATE, $1, $2)
      ON CONFLICT (fecha) DO UPDATE SET ok = meta_ads_llamadas.ok + $1, error = meta_ads_llamadas.error + $2`, [bien ? 1 : 0, bien ? 0 : 1]).catch(() => {});
  }
  async function graph(ruta, params, token) {
    try { const d = await social.graph('GET', ruta, params, token); await contar(true); return d; }
    catch (e) { await contar(false); throw e; }
  }

  // ---------- Vuelta de Facebook (la recibe meta-social.js y la pasa aquí) ----------
  async function alVolver({ empresa, usuario, token, vence_seg }) {
    const d = await graph('me/adaccounts', { fields: 'id,account_id,name,account_status,currency', limit: 100 }, token);
    const lista = (d.data || []).map(c => ({ id: String(c.account_id || String(c.id).replace(/^act_/, '')), nombre: c.name || '', estado: numero(c.account_status), moneda: c.currency || '' }));
    await client.query(`INSERT INTO meta_ads_conexion (empresa_id, usuario, token_enc, vence, error, disponibles, creado)
      VALUES ($1, $2, $3, $4, '', $5, NOW()) ON CONFLICT (empresa_id) DO UPDATE SET usuario = EXCLUDED.usuario, token_enc = EXCLUDED.token_enc,
      vence = EXCLUDED.vence, error = '', disponibles = EXCLUDED.disponibles, creado = NOW()`,
      [empresa, usuario, A.cifrarAuto(token), vence_seg ? new Date(Date.now() + vence_seg * 1000) : null, JSON.stringify(lista)]);
    await registrar({ usuario, nombre: usuario }, 'meta_ads_vuelta', 'meta_anuncios', empresa, '', '', lista.length + ' cuenta(s) publicitaria(s) devueltas por Facebook').catch(() => {});
    return lista.length;
  }

  // ---------- Lectura de cada cuenta publicitaria ----------
  async function revisarCuenta(cuenta, token) {
    const act = actId(cuenta.cuenta_id);
    const info = await graph(act, { fields: 'name,account_status,currency,amount_spent' }, token);
    await client.query('UPDATE meta_ads_cuentas SET nombre = $2, estado = $3, moneda = $4, gastado_total = $5 WHERE id = $1',
      [cuenta.id, info.name || cuenta.nombre, numero(info.account_status), info.currency || cuenta.moneda, numero(info.amount_spent) / 100]);
    const camps = await graph(`${act}/campaigns`, { fields: 'id,name,status,effective_status,objective,daily_budget,lifetime_budget', limit: 100 }, token);
    for (const c of camps.data || []) {
      await client.query(`INSERT INTO meta_ads_campanas (cuenta, campana_id, nombre, estado, objetivo, presupuesto_diario, presupuesto_total, actualizado)
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) ON CONFLICT (cuenta, campana_id) DO UPDATE SET nombre = EXCLUDED.nombre, estado = EXCLUDED.estado,
        objetivo = EXCLUDED.objetivo, presupuesto_diario = EXCLUDED.presupuesto_diario, presupuesto_total = EXCLUDED.presupuesto_total, actualizado = NOW()`,
        [cuenta.id, String(c.id), c.name || '', c.effective_status || c.status || '', c.objective || '',
          c.daily_budget ? numero(c.daily_budget) / 100 : null, c.lifetime_budget ? numero(c.lifetime_budget) / 100 : null]);
    }
    // Números por campaña y por día, últimos 30 días (Meta corrige los de días pasados: se vuelven a escribir).
    let pagina = await graph(`${act}/insights`, { level: 'campaign', time_increment: 1, date_preset: 'last_30d', limit: 500,
      fields: 'campaign_id,campaign_name,spend,impressions,reach,clicks,actions' }, token);
    for (let vueltas = 0; pagina && vueltas < 5; vueltas++) {
      for (const f of pagina.data || []) {
        await client.query(`INSERT INTO meta_ads_diario (cuenta, campana_id, fecha, gasto, impresiones, alcance, clics, mensajes, clientes)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (cuenta, campana_id, fecha) DO UPDATE SET gasto = EXCLUDED.gasto,
          impresiones = EXCLUDED.impresiones, alcance = EXCLUDED.alcance, clics = EXCLUDED.clics, mensajes = EXCLUDED.mensajes, clientes = EXCLUDED.clientes`,
          [cuenta.id, String(f.campaign_id), f.date_start, numero(f.spend), Math.round(numero(f.impressions)), Math.round(numero(f.reach)),
            Math.round(numero(f.clicks)), accion(f.actions, ACC_MENSAJES), accion(f.actions, ACC_CLIENTES)]);
      }
      const sig = pagina.paging && pagina.paging.cursors && pagina.paging.next ? pagina.paging.cursors.after : '';
      pagina = sig ? await graph(`${act}/insights`, { level: 'campaign', time_increment: 1, date_preset: 'last_30d', limit: 500,
        fields: 'campaign_id,campaign_name,spend,impressions,reach,clicks,actions', after: sig }, token) : null;
    }
  }

  let revisando = false;
  async function revisarTodo(empresaId) {
    if (revisando) return { ocupado: true };
    revisando = true;
    try {
      const conexiones = (await client.query(`SELECT * FROM meta_ads_conexion WHERE token_enc <> '' ${empresaId ? 'AND empresa_id = $1' : ''}`, empresaId ? [empresaId] : [])).rows;
      let revisadas = 0;
      for (const con of conexiones) {
        const token = A.descifrarAuto(con.token_enc);
        const cuentas = (await client.query('SELECT * FROM meta_ads_cuentas WHERE empresa_id = $1 ORDER BY id', [con.empresa_id])).rows;
        let vencido = false;
        for (const c of cuentas) {
          try { await revisarCuenta(c, token); revisadas++; await client.query("UPDATE meta_ads_cuentas SET ultimo = NOW(), error = '' WHERE id = $1", [c.id]); }
          catch (e) {
            if (e.meta && Number(e.meta.code) === 190) vencido = true;
            await client.query('UPDATE meta_ads_cuentas SET ultimo = NOW(), error = $2 WHERE id = $1', [c.id, String(e.message).slice(0, 300)]);
          }
        }
        await client.query('UPDATE meta_ads_conexion SET error = $2 WHERE empresa_id = $1',
          [con.empresa_id, vencido ? 'Facebook cerró el permiso (venció o se cambió la contraseña). Presiona «Volver a conectar».' : '']);
      }
      return { revisadas };
    } finally { revisando = false; }
  }

  // ---------- Reporte ----------
  async function datosPantalla(empresaId) {
    const con = (await client.query('SELECT usuario, vence, error, disponibles, creado, token_enc <> \'\' AS conectado FROM meta_ads_conexion WHERE empresa_id = $1', [empresaId])).rows[0];
    const cuentas = (await client.query('SELECT id, cuenta_id, nombre, moneda, estado, gastado_total, ultimo, error FROM meta_ads_cuentas WHERE empresa_id = $1 ORDER BY nombre', [empresaId])).rows
      .map(c => ({ ...c, gastado_total: numero(c.gastado_total), estado_texto: ESTADO_CUENTA[c.estado] || ('Estado ' + c.estado) }));
    const ids = cuentas.map(c => c.id);
    const sumas = async (desde, hasta) => {
      const r = ids.length ? (await client.query(`SELECT COALESCE(SUM(gasto),0) AS gasto, COALESCE(SUM(impresiones),0) AS impresiones, COALESCE(SUM(alcance),0) AS alcance,
        COALESCE(SUM(clics),0) AS clics, COALESCE(SUM(mensajes),0) AS mensajes, COALESCE(SUM(clientes),0) AS clientes
        FROM meta_ads_diario WHERE cuenta = ANY($1::int[]) AND fecha > CURRENT_DATE - $2::int AND fecha <= CURRENT_DATE - $3::int`, [ids, desde, hasta])).rows[0] : {};
      const t = { gasto: Math.round(numero(r.gasto) * 100) / 100, impresiones: numero(r.impresiones), alcance: numero(r.alcance), clics: numero(r.clics), mensajes: numero(r.mensajes), clientes: numero(r.clientes) };
      t.costo_mensaje = t.mensajes ? Math.round(t.gasto / t.mensajes * 100) / 100 : null;
      t.costo_cliente = t.clientes ? Math.round(t.gasto / t.clientes * 100) / 100 : null;
      return t;
    };
    const semana = await sumas(7, 0), anterior = await sumas(14, 7);
    const campanas = ids.length ? (await client.query(`SELECT c.cuenta, c.campana_id, c.nombre, c.estado, c.objetivo, c.presupuesto_diario, c.presupuesto_total,
        COALESCE(SUM(d.gasto),0) AS gasto, COALESCE(SUM(d.impresiones),0) AS impresiones, COALESCE(SUM(d.clics),0) AS clics,
        COALESCE(SUM(d.mensajes),0) AS mensajes, COALESCE(SUM(d.clientes),0) AS clientes
      FROM meta_ads_campanas c LEFT JOIN meta_ads_diario d ON d.cuenta = c.cuenta AND d.campana_id = c.campana_id AND d.fecha > CURRENT_DATE - 7
      WHERE c.cuenta = ANY($1::int[]) GROUP BY c.cuenta, c.campana_id ORDER BY gasto DESC, c.nombre LIMIT 50`, [ids])).rows
      .map(c => ({ ...c, gasto: Math.round(numero(c.gasto) * 100) / 100, impresiones: numero(c.impresiones), clics: numero(c.clics), mensajes: numero(c.mensajes), clientes: numero(c.clientes),
        presupuesto_diario: c.presupuesto_diario === null ? null : numero(c.presupuesto_diario), presupuesto_total: c.presupuesto_total === null ? null : numero(c.presupuesto_total) })) : [];
    const ll = (await client.query('SELECT COALESCE(SUM(ok),0) AS ok, COALESCE(SUM(error),0) AS error FROM meta_ads_llamadas WHERE fecha > CURRENT_DATE - 15')).rows[0];
    const llOk = numero(ll.ok), llErr = numero(ll.error);
    let porElegir = null;
    if (con && con.disponibles) { try { porElegir = JSON.parse(con.disponibles); } catch (e) { porElegir = null; } }
    const moneda = (cuentas[0] && cuentas[0].moneda) || '';
    return {
      conexion: con ? { conectado: con.conectado, usuario: con.usuario, vence: con.vence, error: con.error,
        dias_restantes: con.vence ? Math.floor((new Date(con.vence).getTime() - Date.now()) / 86400000) : null } : null,
      cuentas, campanas, semana, anterior, moneda, por_elegir: porElegir && porElegir.length ? porElegir : null,
      llamadas: { ok: llOk, error: llErr, total: llOk + llErr, exito: llOk + llErr ? Math.round(llOk / (llOk + llErr) * 100) : null, meta: 500 },
      texto_semanal: cuentas.length ? textoSemanal(semana, anterior, moneda, campanas) : ''
    };
  }

  // Texto del reporte semanal (para copiar; más adelante se manda solo por WhatsApp o correo).
  function textoSemanal(s, a, moneda, campanas) {
    const din = v => (moneda ? moneda + ' ' : '') + Number(v || 0).toFixed(2);
    const cambio = (x, y) => !y ? '' : x === y ? ' (igual que la semana anterior)' : ` (${x > y ? '▲' : '▼'} ${Math.abs(Math.round((x - y) / y * 100))} % vs. semana anterior)`;
    const lineas = [`📊 Anuncios de Meta · últimos 7 días`, `Gasto: ${din(s.gasto)}${cambio(s.gasto, a.gasto)}`,
      `Personas alcanzadas: ${s.alcance} · Clics: ${s.clics}`, `Mensajes recibidos: ${s.mensajes}${cambio(s.mensajes, a.mensajes)}`,
      `Clientes potenciales: ${s.clientes}${cambio(s.clientes, a.clientes)}`];
    if (s.costo_mensaje !== null) lineas.push(`Costo por mensaje: ${din(s.costo_mensaje)}`);
    if (s.costo_cliente !== null) lineas.push(`Costo por cliente: ${din(s.costo_cliente)}`);
    const top = campanas.filter(c => c.gasto > 0).slice(0, 3);
    if (top.length) lineas.push('', 'Campañas con más gasto:', ...top.map(c => `• ${c.nombre}: ${din(c.gasto)} · ${c.mensajes} mensajes · ${c.clientes} clientes`));
    if (!s.gasto && !s.impresiones) lineas.push('', 'Esta semana no hubo anuncios activos.');
    return lineas.join('\n');
  }

  // ---------- Rutas de Oficina (/api/oficina/meta/anuncios...) ----------
  async function manejarOficina(req, res, url, u, { json, leerCuerpo }) {
    const q = new URL(req.url, 'http://x').searchParams;
    const esProg = u.grupo === 'Programador';
    const f = req.method === 'POST' ? (await leerCuerpo(req)) || {} : {};
    const empresaId = Number(q.get('empresa') || f.empresa_id) || 0;
    if (!empresaId) return json(res, 400, { error: 'Elige la empresa.' });
    try {
      if (req.method === 'GET' && url === '/api/oficina/meta/anuncios') return json(res, 200, await datosPantalla(empresaId));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/revisar') return json(res, 200, await revisarTodo(empresaId));
      if (!esProg) return json(res, 403, { error: 'Solo el programador conecta o cambia las cuentas de anuncios.' });
      if (req.method === 'GET' && url === '/api/oficina/meta/anuncios/conectar') {
        const appId = await social.ajuste('app_id');
        if (!appId) return json(res, 400, { error: 'Falta el identificador de la app de Meta (⚙️ Ajustes de Meta, arriba).' });
        if (!(await A.secretoAppMeta())) return json(res, 400, { error: 'Falta la clave secreta de la app de Meta (Conexión con WhatsApp → clave secreta de la app).' });
        const p = new URLSearchParams({ client_id: appId, redirect_uri: await social.direccionVuelta(req), response_type: 'code',
          state: social.firmar({ e: empresaId, u: u.usuario, t: Date.now(), k: 'anuncios' }), scope: PERMISOS.join(',') });
        return json(res, 200, { url: `${social.DIALOGO()}/${social.VERSION}/dialog/oauth?${p.toString()}` });
      }
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/elegir') {
        const con = (await client.query('SELECT disponibles FROM meta_ads_conexion WHERE empresa_id = $1', [empresaId])).rows[0];
        let lista = []; try { lista = JSON.parse((con && con.disponibles) || '[]'); } catch (e) { lista = []; }
        const ids = (Array.isArray(f.ids) ? f.ids : []).map(String);
        const elegidas = lista.filter(c => ids.includes(String(c.id)));
        if (!elegidas.length) return json(res, 400, { error: 'Marca al menos una cuenta publicitaria.' });
        for (const c of elegidas) {
          await client.query(`INSERT INTO meta_ads_cuentas (empresa_id, cuenta_id, nombre, moneda, estado) VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (empresa_id, cuenta_id) DO UPDATE SET nombre = EXCLUDED.nombre, moneda = EXCLUDED.moneda, estado = EXCLUDED.estado, error = ''`,
            [empresaId, c.id, c.nombre, c.moneda, c.estado]);
        }
        await client.query("UPDATE meta_ads_conexion SET disponibles = '' WHERE empresa_id = $1", [empresaId]);
        await registrar(u, 'meta_ads_elegir', 'meta_anuncios', empresaId, '', '', elegidas.map(c => `${c.nombre} (act_${c.id})`).join(', '));
        revisarTodo(empresaId).catch(() => {});
        return json(res, 200, { ok: true, conectadas: elegidas.length });
      }
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/cuenta') {
        const c = (await client.query('SELECT * FROM meta_ads_cuentas WHERE id = $1', [Number(f.id) || 0])).rows[0];
        if (!c || c.empresa_id !== empresaId) return json(res, 404, { error: 'Cuenta no encontrada.' });
        if (!f.quitar) return json(res, 400, { error: 'Nada que cambiar.' });
        await client.query('DELETE FROM meta_ads_cuentas WHERE id = $1', [c.id]);
        await registrar(u, 'meta_ads_quitar', 'meta_anuncios', c.id, c.nombre, '', 'act_' + c.cuenta_id);
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'No existe esa ruta.' });
    } catch (e) {
      return json(res, e.codigo || 500, { error: e.codigo ? e.message : 'No se pudo completar: ' + e.message });
    }
  }

  return { activo, preparar, manejarOficina, revisarTodo, _probar: { accion, textoSemanal } };
};
