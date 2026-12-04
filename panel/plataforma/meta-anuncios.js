// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Anuncios de Meta de cada empresa (pedido del dueño, 1 dic) · parte 1: conexión y reporte · parte 2: clientes potenciales → CRM
// · parte 3: crear anuncios desde Oficina, SIEMPRE en pausa (no gastan hasta que alguien los active en Meta)
// · parte 4: reglas automáticas por empresa (pausar campañas caras, subir presupuesto a las que rinden). Cada regla «solo avisa»
//   o «lo hace sola». Se revisan después de cada lectura (cada hora) con los números de los últimos 3 días.
// · impulsar publicaciones (1 dic): avisa cuando una publicación rinde y espera el OK; objetivos Reconocimiento e Interacción.
// · envío del reporte semanal por correo (el día elegido, desde las 8:00 de Rep. Dominicana). Por WhatsApp: cuando Meta apruebe WhatsApp.
//   - «Conectar anuncios»: inicio de sesión de Facebook (misma app Zentralia WB y misma dirección de vuelta que las páginas),
//     se guarda el token de usuario cifrado y se eligen las cuentas publicitarias de la empresa.
//   - Cada hora se leen de Meta la cuenta, sus campañas y sus números por día (gasto, alcance, clics, mensajes, clientes).
//   - Reporte en Oficina: últimos 7 días contra los 7 anteriores, por campaña, y el texto del reporte semanal.
//   - Contador de llamadas a la API de anuncios (Meta pide 500 en 15 días con 85 % de éxito para el acceso avanzado).
//   - Clientes potenciales: cada hora se leen los formularios de las páginas de la empresa (las conectadas en «Facebook e Instagram»)
//     y cada persona nueva entra sola al CRM de la empresa (canal «Anuncio de Meta», etapa Nuevo, etiqueta «cliente potencial»).
//     Empresa con panel propio → CRM de su panel; empresa sin panel (ej. Kaizen) → CRM del central. Escribirles por WhatsApp
//     queda para cuando Meta apruebe WhatsApp (plantillas).
// Las partes 1 y 2 solo LEEN de Meta. La parte 3 crea campaña + conjunto + anuncio con estado PAUSED: no gastan nada. Crear anuncios (en pausa), clientes potenciales → CRM y reglas
// automáticas van en las partes siguientes (por eso ya se piden esos permisos al conectar).
'use strict';

// Cada 30 min (lecturas reales que se usan en el reporte): así se llega antes a las 500 llamadas que pide Meta.
const REVISAR_MS = 30 * 60 * 1000;
// catalog_management (1 dic): la misma conexión sirve para el catálogo de tours y servicios (meta-catalogo.js).
const PERMISOS = ['ads_read', 'ads_management', 'business_management', 'leads_retrieval', 'pages_manage_ads', 'pages_show_list', 'pages_read_engagement', 'catalog_management'];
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

module.exports = function crearMetaAnuncios({ client, registrar, A, social, correo }) {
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
    await client.query("ALTER TABLE meta_ads_cuentas ADD COLUMN IF NOT EXISTS zona TEXT NOT NULL DEFAULT ''");
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_campanas (
      cuenta INTEGER NOT NULL REFERENCES meta_ads_cuentas(id) ON DELETE CASCADE, campana_id TEXT NOT NULL, nombre TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT '', objetivo TEXT NOT NULL DEFAULT '', presupuesto_diario NUMERIC, presupuesto_total NUMERIC,
      actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (cuenta, campana_id))`);
    // Árbol de cada campaña (como en el Administrador de anuncios): conjuntos y anuncios.
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_conjuntos (
      cuenta INTEGER NOT NULL REFERENCES meta_ads_cuentas(id) ON DELETE CASCADE, conjunto_id TEXT NOT NULL, campana_id TEXT NOT NULL DEFAULT '',
      nombre TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT '', presupuesto_diario NUMERIC, presupuesto_total NUMERIC,
      actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (cuenta, conjunto_id))`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_lista_anuncios (
      cuenta INTEGER NOT NULL REFERENCES meta_ads_cuentas(id) ON DELETE CASCADE, anuncio_id TEXT NOT NULL, conjunto_id TEXT NOT NULL DEFAULT '',
      campana_id TEXT NOT NULL DEFAULT '', nombre TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT '',
      actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (cuenta, anuncio_id))`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_diario (
      cuenta INTEGER NOT NULL REFERENCES meta_ads_cuentas(id) ON DELETE CASCADE, campana_id TEXT NOT NULL, fecha DATE NOT NULL,
      gasto NUMERIC NOT NULL DEFAULT 0, impresiones INTEGER NOT NULL DEFAULT 0, alcance INTEGER NOT NULL DEFAULT 0, clics INTEGER NOT NULL DEFAULT 0,
      mensajes INTEGER NOT NULL DEFAULT 0, clientes INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (cuenta, campana_id, fecha))`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_leads (
      lead_id TEXT PRIMARY KEY, empresa_id INTEGER NOT NULL, pagina_id TEXT NOT NULL DEFAULT '', form_id TEXT NOT NULL DEFAULT '',
      formulario TEXT NOT NULL DEFAULT '', campana TEXT NOT NULL DEFAULT '', anuncio TEXT NOT NULL DEFAULT '', creado_en TIMESTAMPTZ,
      nombre TEXT NOT NULL DEFAULT '', correo TEXT NOT NULL DEFAULT '', telefono TEXT NOT NULL DEFAULT '', datos JSONB NOT NULL DEFAULT '[]',
      crm_id INTEGER, crm_estado TEXT NOT NULL DEFAULT '', recibido TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_creados (
      id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, cuenta INTEGER, cuenta_id TEXT NOT NULL DEFAULT '', nombre TEXT NOT NULL DEFAULT '',
      objetivo TEXT NOT NULL DEFAULT '', campana_id TEXT NOT NULL DEFAULT '', conjunto_id TEXT NOT NULL DEFAULT '', creativo_id TEXT NOT NULL DEFAULT '',
      anuncio_id TEXT NOT NULL DEFAULT '', datos JSONB NOT NULL DEFAULT '{}', estado TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '',
      usuario TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_reglas (
      id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, tipo TEXT NOT NULL, metrica TEXT NOT NULL DEFAULT 'mensaje', umbral NUMERIC NOT NULL,
      minimo_gasto NUMERIC NOT NULL DEFAULT 5, porcentaje INTEGER NOT NULL DEFAULT 20, tope NUMERIC, modo TEXT NOT NULL DEFAULT 'avisar',
      activa BOOLEAN NOT NULL DEFAULT TRUE, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_avisos (
      id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, regla INTEGER, cuenta INTEGER, campana_id TEXT NOT NULL DEFAULT '', campana TEXT NOT NULL DEFAULT '',
      texto TEXT NOT NULL DEFAULT '', hecho TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_envio (empresa_id INTEGER PRIMARY KEY, correos TEXT NOT NULL DEFAULT '',
      dia INTEGER NOT NULL DEFAULT 1, activo BOOLEAN NOT NULL DEFAULT FALSE, ultimo DATE, error TEXT NOT NULL DEFAULT '')`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_llamadas (fecha DATE PRIMARY KEY, ok INTEGER NOT NULL DEFAULT 0, error INTEGER NOT NULL DEFAULT 0)`);
    // Impulsar publicaciones (decisión del dueño, 1 dic): solo AVISA y espera el OK. Nunca gasta sin que alguien lo acepte.
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_impulso (empresa_id INTEGER PRIMARY KEY, activo BOOLEAN NOT NULL DEFAULT FALSE,
      presupuesto NUMERIC NOT NULL DEFAULT 5, dias INTEGER NOT NULL DEFAULT 3, factor NUMERIC NOT NULL DEFAULT 2, minimo INTEGER NOT NULL DEFAULT 10,
      pais TEXT NOT NULL DEFAULT '')`);
    await client.query(`CREATE TABLE IF NOT EXISTS meta_ads_propuestas (id SERIAL PRIMARY KEY, empresa_id INTEGER NOT NULL, pagina_id TEXT NOT NULL DEFAULT '',
      publicacion_id TEXT NOT NULL, texto TEXT NOT NULL DEFAULT '', enlace TEXT NOT NULL DEFAULT '', fecha TIMESTAMPTZ, interacciones INTEGER NOT NULL DEFAULT 0,
      promedio NUMERIC NOT NULL DEFAULT 0, estado TEXT NOT NULL DEFAULT 'propuesta', campana_id TEXT NOT NULL DEFAULT '', error TEXT NOT NULL DEFAULT '',
      usuario TEXT NOT NULL DEFAULT '', creado TIMESTAMPTZ NOT NULL DEFAULT NOW(), resuelto TIMESTAMPTZ, UNIQUE (empresa_id, publicacion_id))`);
    social.alVolverAnuncios(alVolver);
    setTimeout(() => revisarTodo().catch(e => console.log('Anuncios de Meta:', e.message)), 60 * 1000).unref();
    setInterval(() => revisarTodo().catch(e => console.log('Anuncios de Meta:', e.message)), REVISAR_MS).unref();
  }

  // Cada llamada a la API de anuncios se cuenta (bien o con error) para ver el avance hacia las 500 de Meta.
  async function contar(bien) {
    await client.query(`INSERT INTO meta_ads_llamadas (fecha, ok, error) VALUES (CURRENT_DATE, $1, $2)
      ON CONFLICT (fecha) DO UPDATE SET ok = meta_ads_llamadas.ok + $1, error = meta_ads_llamadas.error + $2`, [bien ? 1 : 0, bien ? 0 : 1]).catch(() => {});
  }
  async function graph(ruta, params, token, metodo = 'GET') {
    try { const d = await social.graph(metodo, ruta, params, token); await contar(true); return d; }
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
    const info = await graph(act, { fields: 'name,account_status,currency,amount_spent,timezone_name' }, token);
    await client.query('UPDATE meta_ads_cuentas SET nombre = $2, estado = $3, moneda = $4, gastado_total = $5, zona = $6 WHERE id = $1',
      [cuenta.id, info.name || cuenta.nombre, numero(info.account_status), info.currency || cuenta.moneda, numero(info.amount_spent) / 100, zonaValida(info.timezone_name) ? info.timezone_name : (cuenta.zona || '')]);
    const camps = await graph(`${act}/campaigns`, { fields: 'id,name,status,effective_status,objective,daily_budget,lifetime_budget', limit: 100 }, token);
    for (const c of camps.data || []) {
      await client.query(`INSERT INTO meta_ads_campanas (cuenta, campana_id, nombre, estado, objetivo, presupuesto_diario, presupuesto_total, actualizado)
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) ON CONFLICT (cuenta, campana_id) DO UPDATE SET nombre = EXCLUDED.nombre, estado = EXCLUDED.estado,
        objetivo = EXCLUDED.objetivo, presupuesto_diario = EXCLUDED.presupuesto_diario, presupuesto_total = EXCLUDED.presupuesto_total, actualizado = NOW()`,
        [cuenta.id, String(c.id), c.name || '', c.effective_status || c.status || '', c.objective || '',
          c.daily_budget ? numero(c.daily_budget) / 100 : null, c.lifetime_budget ? numero(c.lifetime_budget) / 100 : null]);
    }
    // Conjuntos y anuncios de la cuenta (para ver cada campaña abierta como en Meta). Lo que ya no existe en Meta se borra.
    const conj = await graph(`${act}/adsets`, { fields: 'id,name,campaign_id,effective_status,daily_budget,lifetime_budget', limit: 200 }, token);
    await client.query('DELETE FROM meta_ads_conjuntos WHERE cuenta = $1 AND NOT (conjunto_id = ANY($2::text[]))', [cuenta.id, (conj.data || []).map(x => String(x.id))]);
    for (const x of conj.data || []) await client.query(`INSERT INTO meta_ads_conjuntos (cuenta, conjunto_id, campana_id, nombre, estado, presupuesto_diario, presupuesto_total, actualizado)
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) ON CONFLICT (cuenta, conjunto_id) DO UPDATE SET campana_id = EXCLUDED.campana_id, nombre = EXCLUDED.nombre, estado = EXCLUDED.estado,
      presupuesto_diario = EXCLUDED.presupuesto_diario, presupuesto_total = EXCLUDED.presupuesto_total, actualizado = NOW()`,
      [cuenta.id, String(x.id), String(x.campaign_id || ''), x.name || '', x.effective_status || '', x.daily_budget ? numero(x.daily_budget) / 100 : null, x.lifetime_budget ? numero(x.lifetime_budget) / 100 : null]);
    const ads = await graph(`${act}/ads`, { fields: 'id,name,adset_id,campaign_id,effective_status', limit: 300 }, token);
    await client.query('DELETE FROM meta_ads_lista_anuncios WHERE cuenta = $1 AND NOT (anuncio_id = ANY($2::text[]))', [cuenta.id, (ads.data || []).map(x => String(x.id))]);
    for (const x of ads.data || []) await client.query(`INSERT INTO meta_ads_lista_anuncios (cuenta, anuncio_id, conjunto_id, campana_id, nombre, estado, actualizado)
      VALUES ($1, $2, $3, $4, $5, $6, NOW()) ON CONFLICT (cuenta, anuncio_id) DO UPDATE SET conjunto_id = EXCLUDED.conjunto_id, campana_id = EXCLUDED.campana_id,
      nombre = EXCLUDED.nombre, estado = EXCLUDED.estado, actualizado = NOW()`, [cuenta.id, String(x.id), String(x.adset_id || ''), String(x.campaign_id || ''), x.name || '', x.effective_status || '']);
    await client.query('DELETE FROM meta_ads_campanas WHERE cuenta = $1 AND NOT (campana_id = ANY($2::text[]))', [cuenta.id, (camps.data || []).map(c => String(c.id))]);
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


  // ---------- Clientes potenciales (formularios de anuncios) → CRM ----------
  // Meta entrega cada respuesta como [{name, values}]. Se sacan nombre, correo y teléfono; lo demás va a las notas.
  function datosDeLead(campos) {
    const val = n => { const c = (campos || []).find(x => x.name === n); return c && c.values ? String(c.values[0] || '').trim() : ''; };
    const nombre = val('full_name') || [val('first_name'), val('last_name')].filter(Boolean).join(' ');
    const correo = val('email').toLowerCase(), telefono = val('phone_number');
    const otros = (campos || []).filter(c => !['full_name', 'first_name', 'last_name', 'email', 'phone_number'].includes(c.name))
      .map(c => `${c.name.replace(/_/g, ' ')}: ${(c.values || []).join(', ')}`);
    return { nombre, correo, telefono, otros };
  }
  async function alCRM(empresaId, lead) {
    const e = (await client.query('SELECT * FROM empresas WHERE id = $1', [empresaId])).rows[0];
    if (!e) throw new Error('La empresa no existe.');
    const guardar = async db => {
      const identificador = lead.correo || lead.telefono || ('lead ' + lead.lead_id);
      const origen = `Formulario «${lead.formulario}»${lead.campana ? ' · campaña ' + lead.campana : ''}`.slice(0, 120);
      const notas = [`Cliente potencial de un anuncio de Meta (${new Date(lead.creado_en || Date.now()).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo' })}).`,
        lead.anuncio ? 'Anuncio: ' + lead.anuncio : '', ...lead.otros].filter(Boolean).join('\n').slice(0, 2000);
      const previo = (await db.query("SELECT id FROM crm_contactos WHERE canal = 'anuncio' AND identificador = $1", [identificador])).rows[0];
      let id;
      if (previo) {
        id = previo.id;
        await db.query("UPDATE crm_contactos SET notas = LEFT(notas || E'\\n\\n' || $2, 2000), actualizado = NOW() WHERE id = $1", [id, notas]);
        await db.query("INSERT INTO crm_historial (contacto_id, tipo, detalle, quien) VALUES ($1, 'anuncio', $2, 'Anuncios de Meta')", [id, ('Volvió a llenar ' + origen).slice(0, 500)]);
      } else {
        id = (await db.query(`INSERT INTO crm_contactos (canal, identificador, nombre, telefono, correo, origen, etiquetas, etapa, notas)
          VALUES ('anuncio', $1, $2, $3, $4, $5, $6::jsonb, 'nuevo', $7) RETURNING id`,
          [identificador.slice(0, 120), lead.nombre.slice(0, 120), lead.telefono.slice(0, 40), lead.correo.slice(0, 120), origen, JSON.stringify(['cliente potencial', 'anuncio']), notas])).rows[0].id;
        await db.query("INSERT INTO crm_historial (contacto_id, tipo, detalle, quien) VALUES ($1, 'creado', $2, 'Anuncios de Meta')", [id, ('Persona creada (Anuncio de Meta) · ' + origen).slice(0, 500)]);
      }
      return id;
    };
    // Empresa con panel propio: su CRM. Sin panel (ej. Kaizen): el CRM del central.
    return e.base_datos ? await A.conEmpresa(e, guardar) : await guardar(client);
  }
  async function revisarLeads(empresaId, token) {
    const paginas = (await client.query("SELECT cuenta_id, nombre FROM meta_cuentas WHERE empresa_id = $1 AND red = 'facebook'", [empresaId]).catch(() => ({ rows: [] }))).rows;
    if (!paginas.length) return { nuevos: 0, paginas: 0 };
    const cuentas = await graph('me/accounts', { fields: 'id,access_token', limit: 100 }, token);
    let nuevos = 0, vistas = 0;
    for (const p of paginas) {
      const conToken = (cuentas.data || []).find(x => String(x.id) === String(p.cuenta_id));
      if (!conToken) continue;
      vistas++;
      const forms = await graph(`${p.cuenta_id}/leadgen_forms`, { fields: 'id,name,status', limit: 50 }, conToken.access_token);
      for (const f of forms.data || []) {
        const leads = await graph(`${f.id}/leads`, { fields: 'id,created_time,field_data,ad_name,campaign_name', limit: 50 }, conToken.access_token);
        for (const l of leads.data || []) {
          const d = datosDeLead(l.field_data);
          const lead = { lead_id: String(l.id), formulario: f.name || f.id, campana: l.campaign_name || '', anuncio: l.ad_name || '', creado_en: l.created_time || null, ...d };
          const nuevo = await client.query(`INSERT INTO meta_ads_leads (lead_id, empresa_id, pagina_id, form_id, formulario, campana, anuncio, creado_en, nombre, correo, telefono, datos, crm_estado)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, 'guardando') ON CONFLICT (lead_id) DO NOTHING`,
            [lead.lead_id, empresaId, p.cuenta_id, f.id, lead.formulario, lead.campana, lead.anuncio, lead.creado_en, d.nombre, d.correo, d.telefono, JSON.stringify(l.field_data || [])]);
          if (!nuevo.rowCount) continue;   // ya estaba
          nuevos++;
          try { const id = await alCRM(empresaId, lead); await client.query("UPDATE meta_ads_leads SET crm_id = $2, crm_estado = 'en_crm' WHERE lead_id = $1", [lead.lead_id, id]); }
          catch (e) { await client.query('UPDATE meta_ads_leads SET crm_estado = $2 WHERE lead_id = $1', [lead.lead_id, ('error: ' + e.message).slice(0, 300)]); }
        }
      }
    }
    return { nuevos, paginas: vistas };
  }
  // Reintenta los que no pudieron entrar al CRM (ej. la base de la empresa no respondió).
  async function reintentarCRM(empresaId) {
    const malos = (await client.query("SELECT * FROM meta_ads_leads WHERE empresa_id = $1 AND crm_estado <> 'en_crm' AND recibido > NOW() - INTERVAL '7 days' LIMIT 20", [empresaId])).rows;
    for (const m of malos) {
      const d = datosDeLead(m.datos);
      try { const id = await alCRM(empresaId, { ...m, otros: d.otros }); await client.query("UPDATE meta_ads_leads SET crm_id = $2, crm_estado = 'en_crm' WHERE lead_id = $1", [m.lead_id, id]); }
      catch (e) { await client.query('UPDATE meta_ads_leads SET crm_estado = $2 WHERE lead_id = $1', [m.lead_id, ('error: ' + e.message).slice(0, 300)]); }
    }
  }


  // Fecha y hora en la zona de la CUENTA PUBLICITARIA (Meta programa los anuncios con esa hora): Kaizen → Lima, Somos Viajes → la suya.
  const ZONA = 'America/Santo_Domingo';
  const zonaValida = z => { try { new Intl.DateTimeFormat('en-CA', { timeZone: z }); return Boolean(z); } catch (e) { return false; } };
  const ahoraEn = (zona = ZONA) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zonaValida(zona) ? zona : ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' })
    .formatToParts(new Date()).map(x => [x.type, x.value])); return { fecha: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) % 24, dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) }; };

  // ---------- Parte 3: crear anuncios (siempre en pausa) ----------
  // Objetivos de Meta (los nuevos «OUTCOME_*»). Cada uno con su optimización, destino y botón.
  const OBJETIVOS = {
    mensajes: { nombre: 'Mensajes', objective: 'OUTCOME_ENGAGEMENT', optimizacion: 'CONVERSATIONS' },
    visitas: { nombre: 'Visitas a la web', objective: 'OUTCOME_TRAFFIC', optimizacion: 'LINK_CLICKS' },
    clientes: { nombre: 'Clientes potenciales (formulario)', objective: 'OUTCOME_LEADS', optimizacion: 'LEAD_GENERATION' },
    // Decisión del dueño (1 dic): se suman Reconocimiento e Interacción. Ventas no (necesita el píxel en la web de cada empresa).
    reconocimiento: { nombre: 'Reconocimiento (que te vean)', objective: 'OUTCOME_AWARENESS', optimizacion: 'REACH' },
    interaccion: { nombre: 'Interacción (me gusta y comentarios)', objective: 'OUTCOME_ENGAGEMENT', optimizacion: 'POST_ENGAGEMENT' }
  };
  const PAISES = ['DO', 'US', 'PE', 'CR', 'MX', 'CO', 'ES', 'PR', 'PA', 'EC', 'CL', 'AR', 'VE', 'GT', 'HN', 'SV', 'NI', 'BO', 'PY', 'UY', 'CA'];
  const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

  // Revisa y ordena lo que llega del formulario de Oficina. Devuelve el plan (lo que se mandará a Meta) o un error en sencillo.
  const ahoraRD = () => ahoraEn(ZONA);
  function validarAnuncio(f, zona = ZONA) {
    const o = OBJETIVOS[f.objetivo];
    if (!o) return { error: 'Elige el objetivo del anuncio.' };
    const nombre = texto(f.nombre_campana || f.nombre, 120);
    if (!nombre) return { error: 'Ponle un nombre a la campaña (solo lo ves tú).' };
    const nombreConjunto = texto(f.nombre_conjunto, 120) || nombre + ' · conjunto', nombreAnuncio = texto(f.nombre_anuncio, 120) || nombre;
    const presupuesto = Math.round(Number(f.presupuesto_tipo === 'total' ? f.presupuesto_total : f.presupuesto_diario) * 100) / 100;
    if (f.presupuesto_tipo === 'total' ? !(presupuesto >= 1 && presupuesto <= 100000) : (!(presupuesto >= 1) || presupuesto > 1000)) return { error: f.presupuesto_tipo === 'total' ? 'El presupuesto total va de 1 a 100 000.' : 'El presupuesto diario va de 1 a 1000.' };
    const paises = (Array.isArray(f.paises) ? f.paises : String(f.paises || '').split(',')).map(x => String(x).trim().toUpperCase()).filter(x => /^[A-Z]{2}$/.test(x) && (PAISES.includes(x) || Array.isArray(f.lugares)));
    // Lugares del asistente: países, regiones, ciudades, distritos o códigos postales de la lista de Meta, y pines con radio.
    const lugares = (Array.isArray(f.lugares) ? f.lugares : []).slice(0, 50).map(l => ({ tipo: String(l.tipo || ''), key: texto(l.key, 40), nombre: texto(l.nombre, 120),
      lat: Number(l.lat), lng: Number(l.lng), radio: Math.round(Number(l.radio) || 0) })).filter(l => ['country', 'region', 'city', 'neighborhood', 'zip', 'pin'].includes(l.tipo));
    for (const l of lugares) {
      if (l.tipo === 'pin' && !(Math.abs(l.lat) <= 90 && Math.abs(l.lng) <= 180 && l.radio >= 1 && l.radio <= 80)) return { error: 'El pin del mapa necesita un radio de 1 a 80 km.' };
      if (l.tipo !== 'pin' && !l.key) return { error: 'Un lugar elegido no es válido; vuelve a buscarlo.' };
    }
    if (!paises.length && !lugares.length) return { error: 'Elige al menos un lugar (país, ciudad, distrito o un punto en el mapa).' };
    const genero = f.genero === 'hombres' ? [1] : f.genero === 'mujeres' ? [2] : null;
    const intereses = (Array.isArray(f.intereses) ? f.intereses : []).slice(0, 25).map(x => ({ id: texto(x.id, 30), name: texto(x.name || x.nombre, 120) })).filter(x => /^\d+$/.test(x.id));
    const UBIC = { fb_feed: ['facebook', 'facebook_positions', 'feed'], ig_feed: ['instagram', 'instagram_positions', 'stream'], fb_story: ['facebook', 'facebook_positions', 'story'],
      ig_story: ['instagram', 'instagram_positions', 'story'], fb_reels: ['facebook', 'facebook_positions', 'facebook_reels'], ig_reels: ['instagram', 'instagram_positions', 'reels'],
      messenger: ['messenger', 'messenger_positions', 'messenger_home'], audience: ['audience_network', 'audience_network_positions', 'classic'] };
    const ubicaciones = Array.isArray(f.ubicaciones) ? f.ubicaciones.filter(k => UBIC[k]) : [];
    if (Array.isArray(f.ubicaciones) && !ubicaciones.length) return { error: 'Elige al menos un lugar de dónde se muestra (Facebook, Instagram…), o déjalo en automático.' };
    const ubic = ubicaciones.length ? ubicaciones.reduce((t, k) => { const [pl, campo, pos] = UBIC[k]; if (!t.publisher_platforms.includes(pl)) t.publisher_platforms.push(pl); (t[campo] = t[campo] || []).includes(pos) || t[campo].push(pos); return t; }, { publisher_platforms: [] }) : null;
    const presupuestoTotal = f.presupuesto_tipo === 'total';
    const edadMin = Math.max(18, Math.min(65, Number(f.edad_min) || 18)), edadMax = Math.max(edadMin, Math.min(65, Number(f.edad_max) || 65));
    // «Hoy» con la hora de la cuenta publicitaria (no la del servidor, que está en UTC). Se acepta también «ayer» por si quien
    // lo crea está en otro país con la fecha atrasada (ej. desde Perú para una cuenta de Rep. Dominicana a medianoche): empieza ya.
    const hoy = ahoraEn(zona).fecha;
    const ayer = new Date(Date.parse(hoy + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
    const inicio = /^\d{4}-\d{2}-\d{2}$/.test(f.inicio || '') ? f.inicio : hoy;
    if (inicio < ayer) return { error: 'La fecha de inicio no puede ser anterior a hoy.' };
    const fin = /^\d{4}-\d{2}-\d{2}$/.test(f.fin || '') ? f.fin : '';
    if (fin && fin <= inicio) return { error: 'La fecha de fin debe ser después del inicio.' };
    if (presupuestoTotal && !fin) return { error: 'Con presupuesto total hay que poner la fecha de fin.' };
    const publicacion = texto(f.publicacion_id, 80);
    const mensaje = texto(f.texto, 2000), titulo = texto(f.titulo, 120);
    if (!publicacion && !mensaje) return { error: 'Escribe el texto del anuncio o elige una publicación de la página.' };
    // Meta no deja usar una publicación normal en anuncios de Mensajes ni de Clientes potenciales: esos llevan un botón
    // («Enviar mensaje», formulario) que la publicación no tiene (probado con Meta real el 2 dic: «El contenido del anuncio
    // no es compatible con el objetivo de la campaña»). La publicación existente sirve para Interacción, Reconocimiento y Visitas.
    if (publicacion && !f._soloPublico && ['mensajes', 'clientes'].includes(f.objetivo)) return { error: 'Con «Mensajes» o «Clientes potenciales», Meta pide un anuncio con botón: usa «🖼 Imagen». La publicación que ya existe sirve para Interacción, Reconocimiento o Visitas a la web.' };
    const enlace = texto(f.enlace, 500);
    if (f.objetivo === 'visitas' && !/^https:\/\/[^\s]+$/.test(enlace)) return { error: 'Para visitas a la web, escribe la dirección (https://…).' };
    const formulario = texto(f.formulario_id, 40);
    if (f.objetivo === 'clientes' && !/^\d+$/.test(formulario)) return { error: 'Para clientes potenciales, elige el formulario.' };
    if (enlace && !/^https:\/\/[^\s]+$/.test(enlace)) return { error: 'La dirección de la web debe empezar con https://' };
    const destino = f.objetivo === 'mensajes' ? (['WHATSAPP', 'MESSENGER', 'INSTAGRAM_DIRECT'].includes(f.destino) ? f.destino : 'MESSENGER')
      : f.objetivo === 'visitas' ? 'WEBSITE' : f.objetivo === 'clientes' ? 'ON_AD' : f.objetivo === 'interaccion' ? 'ON_POST' : '';
    let imagen = '';
    if (f.imagen) {
      const m = String(f.imagen).match(/^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return { error: 'La imagen debe ser JPG o PNG.' };
      if (m[2].length > 8 * 1024 * 1024 * 4 / 3) return { error: 'La imagen pesa más de 8 MB.' };
      imagen = m[2];
    }
    if (!publicacion && !imagen) return { error: 'Sube una imagen (JPG o PNG) o elige una publicación de la página.' };
    return { plan: { objetivo: f.objetivo, o, nombre, nombreConjunto, nombreAnuncio, presupuesto, presupuestoTotal, paises, lugares, genero, intereses, ubic, edadMin, edadMax, inicio, fin,
      empiezaHoy: inicio <= hoy, publicacion, mensaje, titulo, enlace, formulario, destino, imagen } };
  }

  // Público del conjunto (targeting de Meta) con lo que se eligió en el asistente.
  function armarPublico(p) {
    const geo = {};
    const de = t => p.lugares.filter(l => l.tipo === t);
    const paises = [...new Set([...p.paises, ...de('country').map(l => l.key)])];
    if (paises.length) geo.countries = paises;
    if (de('region').length) geo.regions = de('region').map(l => ({ key: l.key }));
    if (de('city').length) geo.cities = de('city').map(l => ({ key: l.key }));
    if (de('neighborhood').length) geo.neighborhoods = de('neighborhood').map(l => ({ key: l.key }));
    if (de('zip').length) geo.zips = de('zip').map(l => ({ key: l.key }));
    if (de('pin').length) geo.custom_locations = de('pin').map(l => ({ latitude: l.lat, longitude: l.lng, radius: l.radio, distance_unit: 'kilometer' }));
    const t = { geo_locations: geo, age_min: p.edadMin, age_max: p.edadMax, targeting_automation: { advantage_audience: 0 } };
    if (p.genero) t.genders = p.genero;
    if (p.intereses.length) t.flexible_spec = [{ interests: p.intereses }];
    if (p.ubic) Object.assign(t, p.ubic);
    return t;
  }

  async function crearAnuncio(empresaId, f, u) {
    const cuenta = (await client.query('SELECT * FROM meta_ads_cuentas WHERE id = $1 AND empresa_id = $2', [Number(f.cuenta) || 0, empresaId])).rows[0];
    if (!cuenta) throw Object.assign(new Error('Elige la cuenta publicitaria.'), { codigo: 400 });
    const v = validarAnuncio(f, cuenta.zona);
    if (v.error) throw Object.assign(new Error(v.error), { codigo: 400 });
    const p = v.plan;
    const pagina = (await client.query("SELECT cuenta_id, nombre FROM meta_cuentas WHERE empresa_id = $1 AND red = 'facebook' AND cuenta_id = $2", [empresaId, String(f.pagina_id || '')]).catch(() => ({ rows: [] }))).rows[0];
    if (!pagina) throw Object.assign(new Error('Elige la página de Facebook (conéctala arriba en «Facebook e Instagram»).'), { codigo: 400 });
    const con = (await client.query('SELECT token_enc FROM meta_ads_conexion WHERE empresa_id = $1', [empresaId])).rows[0];
    const token = con && A.descifrarAuto(con.token_enc);
    if (!token) throw Object.assign(new Error('Primero presiona «Conectar anuncios».'), { codigo: 400 });
    const act = actId(cuenta.cuenta_id);
    const fila = (await client.query(`INSERT INTO meta_ads_creados (empresa_id, cuenta, cuenta_id, nombre, objetivo, datos, estado, usuario)
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'creando', $7) RETURNING id`,
      [empresaId, cuenta.id, cuenta.cuenta_id, p.nombre, p.objetivo, JSON.stringify({ ...p, imagen: p.imagen ? '(imagen)' : '', o: undefined }), u.usuario])).rows[0];
    const ids = {};
    let paso = 'campaña';
    try {
      ids.campana = (await graph(`${act}/campaigns`, { name: p.nombre, objective: p.o.objective, status: 'PAUSED', special_ad_categories: [],
        is_adset_budget_sharing_enabled: false }, token, 'POST')).id;
      paso = 'conjunto de anuncios';
      const conjunto = { name: p.nombreConjunto, campaign_id: ids.campana, status: 'PAUSED', ...(p.presupuestoTotal ? { lifetime_budget: Math.round(p.presupuesto * 100) } : { daily_budget: Math.round(p.presupuesto * 100) }),
        billing_event: 'IMPRESSIONS', optimization_goal: p.o.optimizacion, bid_strategy: 'LOWEST_COST_WITHOUT_CAP', targeting: armarPublico(p) };
      if (p.destino) conjunto.destination_type = p.destino;
      // Si empieza hoy, no se manda la hora de inicio: Meta lo toma desde que alguien lo active.
      if (!p.empiezaHoy) conjunto.start_time = p.inicio + 'T00:00:00';
      if (p.fin) conjunto.end_time = p.fin + 'T23:59:00';
      if (p.objetivo === 'mensajes' || p.objetivo === 'clientes') conjunto.promoted_object = { page_id: pagina.cuenta_id };
      ids.conjunto = (await graph(`${act}/adsets`, conjunto, token, 'POST')).id;
      paso = 'creatividad';
      let creativo;
      if (p.publicacion) {
        creativo = { name: p.nombre + ' · creatividad', object_story_id: p.publicacion.includes('_') ? p.publicacion : `${pagina.cuenta_id}_${p.publicacion}` };
      } else {
        paso = 'imagen';
        const img = await graph(`${act}/adimages`, { bytes: p.imagen }, token, 'POST');
        const hash = img.images && Object.values(img.images)[0] && Object.values(img.images)[0].hash;
        if (!hash) throw new Error('Meta no devolvió la imagen subida.');
        paso = 'creatividad';
        const enlacePagina = p.enlace || `https://www.facebook.com/${pagina.cuenta_id}`;
        const boton = p.objetivo === 'visitas' ? { type: 'LEARN_MORE', value: { link: p.enlace } }
          : p.objetivo === 'reconocimiento' || p.objetivo === 'interaccion' ? { type: 'LEARN_MORE', value: { link: enlacePagina } }
          : p.objetivo === 'clientes' ? { type: 'SIGN_UP', value: { lead_gen_form_id: p.formulario } }
          : p.destino === 'WHATSAPP' ? { type: 'WHATSAPP_MESSAGE', value: { app_destination: 'WHATSAPP' } }
          : { type: 'MESSAGE_PAGE', value: { app_destination: p.destino === 'INSTAGRAM_DIRECT' ? 'INSTAGRAM_DIRECT' : 'MESSENGER' } };
        const link = p.objetivo === 'visitas' ? p.enlace : p.objetivo === 'reconocimiento' || p.objetivo === 'interaccion' ? enlacePagina : p.objetivo === 'clientes' ? 'http://fb.me/' : p.destino === 'WHATSAPP' ? 'https://api.whatsapp.com/send' : 'https://fb.com/messenger_doc/';
        creativo = { name: p.nombre + ' · creatividad', object_story_spec: { page_id: pagina.cuenta_id,
          link_data: { message: p.mensaje, link, image_hash: hash, call_to_action: boton, ...(p.titulo ? { name: p.titulo } : {}) } } };
      }
      ids.creativo = (await graph(`${act}/adcreatives`, creativo, token, 'POST')).id;
      paso = 'anuncio';
      ids.anuncio = (await graph(`${act}/ads`, { name: p.nombreAnuncio, adset_id: ids.conjunto, creative: { creative_id: ids.creativo }, status: 'PAUSED' }, token, 'POST')).id;
      await client.query(`UPDATE meta_ads_creados SET campana_id = $2, conjunto_id = $3, creativo_id = $4, anuncio_id = $5, estado = 'en_pausa' WHERE id = $1`,
        [fila.id, ids.campana, ids.conjunto, ids.creativo, ids.anuncio]);
      await registrar(u, 'meta_ads_crear', 'meta_anuncios', fila.id, p.nombre, '', `${p.o.nombre} · ${p.presupuesto}/día · en pausa · act_${cuenta.cuenta_id}`);
      revisarTodo(empresaId).catch(() => {});
      return { ok: true, id: fila.id, campana_id: ids.campana, conjunto_id: ids.conjunto, anuncio_id: ids.anuncio };
    } catch (e) {
      // Si algo falló a mitad, se borra la campaña creada (estaba en pausa: no gastó nada) para no dejar basura en Meta.
      let borrada = false;
      if (ids.campana) { try { await graph(ids.campana, {}, token, 'DELETE'); borrada = true; } catch (x) { borrada = false; } }
      const msg = `No se pudo crear (${paso}): ${e.message}` + (ids.campana ? (borrada ? ' · se borró lo que alcanzó a crearse.' : ` · quedó en pausa la campaña ${ids.campana}; bórrala en el Administrador de anuncios.`) : '');
      await client.query("UPDATE meta_ads_creados SET estado = 'error', error = $2, campana_id = $3 WHERE id = $1", [fila.id, msg.slice(0, 600), borrada ? '' : (ids.campana || '')]);
      await registrar(u, 'meta_ads_crear_error', 'meta_anuncios', fila.id, p.nombre, '', msg.slice(0, 300));
      throw Object.assign(new Error(msg), { codigo: 502 });
    }
  }

  // La IA de la empresa propone el título y el texto del anuncio a partir de una idea.
  async function proponerTexto(empresaId, idea, objetivo) {
    const auto = A.iaAutomatizacion ? await A.iaAutomatizacion(empresaId, String(idea || '')) : null;
    if (!auto || !auto.clave) throw Object.assign(new Error('Esta empresa no tiene la IA configurada (Empresas → Automatización → IA).'), { codigo: 400 });
    const instruccion = 'Vas a escribir un anuncio de Facebook e Instagram para este negocio. Responde SOLO con un JSON: {"opciones":[{"titulo":"...","texto":"..."},{"titulo":"...","texto":"..."},{"titulo":"...","texto":"..."}]} con 3 opciones distintas (una directa, una con pregunta, una con beneficio). ' +
      'Cada "titulo": máximo 40 caracteres. Cada "texto": 2 a 4 frases cortas, cercanas, con 1 o 2 emojis y una invitación clara a ' +
      (objetivo === 'visitas' ? 'visitar la web' : objetivo === 'clientes' ? 'dejar sus datos en el formulario' : objetivo === 'reconocimiento' ? 'conocer y seguir la página'
        : objetivo === 'interaccion' ? 'dar me gusta y comentar' : 'escribir por mensaje') + '. No inventes precios ni datos.';
    const control = new AbortController(); const reloj = setTimeout(() => control.abort(), 45000);
    try {
      const r = await fetch(A.OPENROUTER + '/chat/completions', { method: 'POST', signal: control.signal,
        headers: { Authorization: 'Bearer ' + auto.clave, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: auto.modelo, max_tokens: 500, messages: [{ role: 'system', content: auto.prompt + '\n\n' + instruccion }, { role: 'user', content: 'Idea del anuncio: ' + String(idea || '').slice(0, 800) }] }) });
      const d = await r.json().catch(() => ({}));
      const t = String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '');
      const m = t.match(/\{[\s\S]*\}/);
      if (m) {
        const j = JSON.parse(m[0]);
        const opciones = (Array.isArray(j.opciones) ? j.opciones : [j]).map(o => ({ titulo: String(o.titulo || '').slice(0, 120), texto: String(o.texto || '').slice(0, 2000) })).filter(o => o.texto).slice(0, 3);
        if (opciones.length) return { ...opciones[0], opciones };
      }
      throw new Error('La IA no respondió.');
    } catch (e) { throw Object.assign(new Error(e.name === 'AbortError' ? 'La IA tardó demasiado.' : e.message), { codigo: 502 }); }
    finally { clearTimeout(reloj); }
  }

  // ---------- Asistente de campañas: búsquedas, tamaño del público, formularios y estado ----------
  async function tokenDe(empresaId) {
    const con = (await client.query('SELECT token_enc FROM meta_ads_conexion WHERE empresa_id = $1', [empresaId])).rows[0];
    const token = con && A.descifrarAuto(con.token_enc);
    if (!token) throw Object.assign(new Error('Primero presiona «Conectar anuncios» (pestaña Conexiones).'), { codigo: 400 });
    return token;
  }
  // Lugares de la lista oficial de Meta (país, región, ciudad, distrito, código postal).
  async function buscarLugar(empresaId, q) {
    const t = texto(q, 80); if (t.length < 2) return { lugares: [] };
    const d = await graph('search', { type: 'adgeolocation', q: t, location_types: ['country', 'region', 'city', 'neighborhood', 'zip'], limit: 12 }, await tokenDe(empresaId));
    return { lugares: (d.data || []).map(x => ({ key: String(x.key || x.country_code || ''), tipo: x.type, nombre: x.name,
      detalle: [x.region, x.country_name].filter(Boolean).join(', '), country_code: x.country_code || '' })).filter(x => x.key) };
  }
  async function buscarInteres(empresaId, q) {
    const t = texto(q, 80); if (t.length < 2) return { intereses: [] };
    const d = await graph('search', { type: 'adinterest', q: t, limit: 12, locale: 'es_LA' }, await tokenDe(empresaId));
    return { intereses: (d.data || []).map(x => ({ id: String(x.id), name: x.name, tamano: x.audience_size_upper_bound || x.audience_size || null, ruta: (x.path || []).join(' › ') })) };
  }
  // Tamaño estimado del público (lo calcula Meta con lo elegido).
  async function estimarAlcance(empresaId, f) {
    const cuenta = (await client.query('SELECT * FROM meta_ads_cuentas WHERE id = $1 AND empresa_id = $2', [Number(f.cuenta) || 0, empresaId])).rows[0];
    if (!cuenta) throw Object.assign(new Error('Elige la cuenta publicitaria.'), { codigo: 400 });
    const v = validarAnuncio({ ...f, _soloPublico: true, texto: f.texto || 'x', imagen: '', publicacion_id: f.publicacion_id || '0', enlace: f.enlace || 'https://x.x', formulario_id: f.formulario_id || '1' }, cuenta.zona);
    if (v.error) throw Object.assign(new Error(v.error), { codigo: 400 });
    const d = await graph(`${actId(cuenta.cuenta_id)}/delivery_estimate`, { optimization_goal: v.plan.o.optimizacion, targeting_spec: armarPublico(v.plan) }, await tokenDe(empresaId));
    const e = (d.data || [])[0] || {};
    return { minimo: numero(e.estimate_mau_lower_bound), maximo: numero(e.estimate_mau_upper_bound), listo: e.estimate_ready !== false };
  }
  // Crear un formulario de clientes potenciales en la página (con el token de la página).
  async function crearFormulario(empresaId, f, u) {
    const nombre = texto(f.nombre, 100); if (!nombre) throw Object.assign(new Error('Ponle nombre al formulario.'), { codigo: 400 });
    const privacidad = texto(f.privacidad, 300); if (!/^https:\/\/\S+$/.test(privacidad)) throw Object.assign(new Error('Meta exige el enlace https de la política de privacidad.'), { codigo: 400 });
    const pagina = (await client.query("SELECT cuenta_id FROM meta_cuentas WHERE empresa_id = $1 AND red = 'facebook' AND cuenta_id = $2", [empresaId, String(f.pagina_id || '')]).catch(() => ({ rows: [] }))).rows[0];
    if (!pagina) throw Object.assign(new Error('Elige la página de Facebook.'), { codigo: 400 });
    const fijas = { nombre: 'FULL_NAME', telefono: 'PHONE', correo: 'EMAIL', ciudad: 'CITY' };
    const preguntas = [...(Array.isArray(f.fijas) ? f.fijas : ['nombre', 'telefono']).filter(k => fijas[k]).map(k => ({ type: fijas[k] })),
      ...(Array.isArray(f.propias) ? f.propias : []).slice(0, 10).map((q, i) => ({ type: 'CUSTOM', key: 'p' + (i + 1), label: texto(q.texto || q.label, 120),
        ...(Array.isArray(q.opciones) && q.opciones.filter(Boolean).length ? { options: q.opciones.filter(Boolean).slice(0, 10).map((o, j) => ({ key: 'o' + (j + 1), value: texto(o, 60) })) } : {}) })).filter(q => q.type !== 'CUSTOM' || q.label)];
    if (!preguntas.length) throw Object.assign(new Error('Agrega al menos una pregunta.'), { codigo: 400 });
    const cs = await graph('me/accounts', { fields: 'id,access_token', limit: 100 }, await tokenDe(empresaId));
    const tp = (cs.data || []).find(x => String(x.id) === String(pagina.cuenta_id));
    if (!tp) throw Object.assign(new Error('Facebook no dio permiso sobre esa página: vuelve a «Conectar anuncios» y márcala.'), { codigo: 400 });
    const gracias = texto(f.gracias, 300) || '¡Gracias! Te contactamos pronto.';
    const r = await graph(`${pagina.cuenta_id}/leadgen_forms`, { name: nombre, locale: 'es_LA', questions: preguntas,
      privacy_policy: { url: privacidad, link_text: 'Política de privacidad' },
      context_card: texto(f.saludo, 120) ? { title: texto(f.saludo, 60), style: 'PARAGRAPH_STYLE', content: [texto(f.saludo, 120)] } : undefined,
      thank_you_page: { title: '¡Listo!', body: gracias, button_type: 'VIEW_WEBSITE', button_text: 'Ver la web', website_url: texto(f.web, 300) || privacidad },
      follow_up_action_url: texto(f.web, 300) || privacidad }, tp.access_token, 'POST');
    await registrar(u, 'meta_ads_formulario', 'meta_anuncios', String(r.id), nombre, '', preguntas.length + ' pregunta(s)');
    return { ok: true, id: String(r.id), nombre };
  }
  // Pausar o activar una campaña, conjunto o anuncio (activar gasta dinero: la pantalla pide confirmar).
  async function cambiarEstado(empresaId, f, u) {
    const id = texto(f.id, 40), estado = f.estado === 'ACTIVE' ? 'ACTIVE' : 'PAUSED', nivel = ['campana', 'conjunto', 'anuncio'].includes(f.nivel) ? f.nivel : 'campana';
    const tabla = { campana: ['meta_ads_campanas', 'campana_id'], conjunto: ['meta_ads_conjuntos', 'conjunto_id'], anuncio: ['meta_ads_lista_anuncios', 'anuncio_id'] }[nivel];
    const fila = (await client.query(`SELECT t.*, c.empresa_id FROM ${tabla[0]} t JOIN meta_ads_cuentas c ON c.id = t.cuenta WHERE t.${tabla[1]} = $1 AND c.empresa_id = $2`, [id, empresaId])).rows[0];
    if (!fila) throw Object.assign(new Error('No se encontró en esta empresa.'), { codigo: 404 });
    await graph(id, { status: estado }, await tokenDe(empresaId), 'POST');
    await client.query(`UPDATE ${tabla[0]} SET estado = $2 WHERE ${tabla[1]} = $1`, [id, estado]);
    await registrar(u, estado === 'ACTIVE' ? 'meta_ads_activar' : 'meta_ads_pausar', 'meta_anuncios', id, fila.nombre || '', estado, nivel);
    return { ok: true };
  }

  // Lo que necesita el formulario de Oficina: cuentas, páginas, publicaciones recientes y formularios de clientes potenciales.
  async function opcionesCrear(empresaId) {
    const cuentas = (await client.query('SELECT id, cuenta_id, nombre, moneda, zona FROM meta_ads_cuentas WHERE empresa_id = $1 ORDER BY nombre', [empresaId])).rows
      .map(c => ({ ...c, hoy: ahoraEn(c.zona || ZONA).fecha }));
    const paginas = (await client.query("SELECT id, cuenta_id, nombre FROM meta_cuentas WHERE empresa_id = $1 AND red = 'facebook' ORDER BY nombre", [empresaId]).catch(() => ({ rows: [] }))).rows;
    const publicaciones = paginas.length ? (await client.query(`SELECT m.cuenta_id AS pagina_id, p.publicacion_id, p.texto, p.fecha FROM meta_publicaciones p JOIN meta_cuentas m ON m.id = p.cuenta
      WHERE m.empresa_id = $1 AND m.red = 'facebook' ORDER BY p.fecha DESC NULLS LAST LIMIT 15`, [empresaId]).catch(() => ({ rows: [] }))).rows : [];
    const formularios = (await client.query('SELECT DISTINCT form_id AS id, formulario AS nombre, pagina_id FROM meta_ads_leads WHERE empresa_id = $1', [empresaId])).rows;
    // Formularios sin respuestas todavía: se piden a Meta (una llamada por página).
    const con = (await client.query('SELECT token_enc FROM meta_ads_conexion WHERE empresa_id = $1', [empresaId])).rows[0];
    const token = con && A.descifrarAuto(con.token_enc);
    if (token && paginas.length) {
      try {
        const cs = await graph('me/accounts', { fields: 'id,access_token', limit: 100 }, token);
        for (const pg of paginas) {
          const t = (cs.data || []).find(x => String(x.id) === String(pg.cuenta_id));
          if (!t) continue;
          const fs = await graph(`${pg.cuenta_id}/leadgen_forms`, { fields: 'id,name,status', limit: 50 }, t.access_token);
          for (const x of fs.data || []) if (!formularios.some(y => y.id === String(x.id))) formularios.push({ id: String(x.id), nombre: x.name || x.id, pagina_id: pg.cuenta_id });
        }
      } catch (e) { /* sin formularios: el objetivo «clientes» queda sin opciones */ }
    }
    return { cuentas, paginas, publicaciones, formularios, paises: PAISES, objetivos: Object.fromEntries(Object.entries(OBJETIVOS).map(([k, x]) => [k, x.nombre])) };
  }


  // ---------- Parte 4: reglas automáticas ----------
  // pausar_caro: si la campaña gastó al menos «mínimo» en 3 días y cada mensaje/cliente sale más caro que «umbral» (o no trajo ninguno) → pausar.
  // subir_bueno: si cada mensaje/cliente sale a «umbral» o menos (con al menos «mínimo» gastado) → subir el presupuesto diario «porcentaje» %,
  //              nunca por encima de «tope», como mucho una vez cada 24 h.
  // modo «avisar»: solo deja el aviso en Oficina. modo «aplicar»: lo hace en Meta y deja el aviso con lo que hizo.
  const TIPOS_REGLA = { pausar_caro: 'Pausar si sale caro', subir_bueno: 'Subir presupuesto si rinde' };
  function decidir(regla, c) {
    const conv = regla.metrica === 'cliente' ? c.clientes : c.mensajes;
    const costo = conv ? c.gasto / conv : null;
    const que = regla.metrica === 'cliente' ? 'cliente' : 'mensaje';
    if (c.gasto < Number(regla.minimo_gasto)) return null;
    if (regla.tipo === 'pausar_caro') {
      if (c.estado !== 'ACTIVE') return null;
      if (costo === null) return { accion: 'pausar', motivo: `gastó ${c.gasto.toFixed(2)} en 3 días y no trajo ningún ${que}` };
      if (costo > Number(regla.umbral)) return { accion: 'pausar', motivo: `cada ${que} sale a ${costo.toFixed(2)} (tu límite es ${Number(regla.umbral).toFixed(2)})` };
      return null;
    }
    if (regla.tipo === 'subir_bueno') {
      if (c.estado !== 'ACTIVE' || costo === null || costo > Number(regla.umbral)) return null;
      return { accion: 'subir', motivo: `cada ${que} sale a ${costo.toFixed(2)} (meta: ${Number(regla.umbral).toFixed(2)} o menos)` };
    }
    return null;
  }
  async function aplicarReglas(empresaId, token) {
    const reglas = (await client.query('SELECT * FROM meta_ads_reglas WHERE empresa_id = $1 AND activa ORDER BY id', [empresaId])).rows;
    if (!reglas.length) return 0;
    const camps = (await client.query(`SELECT c.cuenta, c.campana_id, c.nombre, c.estado, c.presupuesto_diario, k.cuenta_id AS act,
        COALESCE(SUM(d.gasto),0) AS gasto, COALESCE(SUM(d.mensajes),0) AS mensajes, COALESCE(SUM(d.clientes),0) AS clientes
      FROM meta_ads_campanas c JOIN meta_ads_cuentas k ON k.id = c.cuenta
      LEFT JOIN meta_ads_diario d ON d.cuenta = c.cuenta AND d.campana_id = c.campana_id AND d.fecha > CURRENT_DATE - 3
      WHERE k.empresa_id = $1 GROUP BY c.cuenta, c.campana_id, k.cuenta_id`, [empresaId])).rows
      .map(c => ({ ...c, gasto: numero(c.gasto), mensajes: numero(c.mensajes), clientes: numero(c.clientes) }));
    let avisos = 0;
    for (const r of reglas) {
      for (const c of camps) {
        const d = decidir(r, c);
        if (!d) continue;
        // Un aviso por regla y campaña cada 24 h (así no llena la pantalla ni sube el presupuesto cada hora).
        const reciente = (await client.query("SELECT 1 FROM meta_ads_avisos WHERE regla = $1 AND cuenta = $2 AND campana_id = $3 AND creado > NOW() - INTERVAL '24 hours'", [r.id, c.cuenta, c.campana_id])).rowCount;
        if (reciente) continue;
        let hecho = '';
        if (r.modo === 'aplicar' && token) {
          try {
            if (d.accion === 'pausar') {
              await graph(c.campana_id, { status: 'PAUSED' }, token, 'POST');
              await client.query("UPDATE meta_ads_campanas SET estado = 'PAUSED' WHERE cuenta = $1 AND campana_id = $2", [c.cuenta, c.campana_id]);
              hecho = 'Pausada ✅';
            } else {
              // El presupuesto puede estar en la campaña o en sus conjuntos: se sube donde esté.
              const objetivos = c.presupuesto_diario ? [{ id: c.campana_id, daily_budget: numero(c.presupuesto_diario) * 100 }]
                : ((await graph(`${c.campana_id}/adsets`, { fields: 'id,daily_budget,effective_status', limit: 50 }, token)).data || [])
                  .filter(x => x.daily_budget && x.effective_status === 'ACTIVE').map(x => ({ id: x.id, daily_budget: numero(x.daily_budget) }));
              const cambios = [];
              for (const o of objetivos) {
                const actual = o.daily_budget / 100;
                const tope = r.tope ? Number(r.tope) : actual * 2;
                const nuevo = Math.min(tope, Math.round(actual * (1 + r.porcentaje / 100) * 100) / 100);
                if (nuevo <= actual) continue;
                await graph(o.id, { daily_budget: Math.round(nuevo * 100) }, token, 'POST');
                cambios.push(`${actual.toFixed(2)} → ${nuevo.toFixed(2)}`);
              }
              if (c.presupuesto_diario && cambios.length) await client.query('UPDATE meta_ads_campanas SET presupuesto_diario = $3 WHERE cuenta = $1 AND campana_id = $2', [c.cuenta, c.campana_id, Number(cambios[0].split('→ ')[1])]);
              hecho = cambios.length ? 'Presupuesto diario ' + cambios.join(', ') + ' ✅' : 'Ya está en el tope: no se subió';
            }
          } catch (e) { hecho = 'No se pudo: ' + e.message; }
        }
        const texto = `${d.accion === 'pausar' ? '⏸ Pausar' : '📈 Subir presupuesto'} «${c.nombre}»: ${d.motivo}.`;
        await client.query('INSERT INTO meta_ads_avisos (empresa_id, regla, cuenta, campana_id, campana, texto, hecho) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [empresaId, r.id, c.cuenta, c.campana_id, c.nombre, texto, (hecho || 'Solo aviso: hazlo tú en Meta o cambia la regla a «lo hace sola»').slice(0, 300)]);
        await registrar({ usuario: 'reglas', nombre: 'Reglas de anuncios' }, 'meta_ads_regla', 'meta_anuncios', r.id, c.nombre, '', (texto + ' ' + hecho).slice(0, 300)).catch(() => {});
        avisos++;
      }
    }
    return avisos;
  }
  async function guardarRegla(empresaId, f, u) {
    if (f.borrar) {
      await client.query('DELETE FROM meta_ads_reglas WHERE id = $1 AND empresa_id = $2', [Number(f.id) || 0, empresaId]);
      await registrar(u, 'meta_ads_regla_borrar', 'meta_anuncios', Number(f.id) || 0, '', '', '');
      return { ok: true };
    }
    if (f.id && typeof f.activa === 'boolean' && !f.tipo) {
      await client.query('UPDATE meta_ads_reglas SET activa = $3 WHERE id = $1 AND empresa_id = $2', [Number(f.id), empresaId, f.activa]);
      await registrar(u, 'meta_ads_regla', 'meta_anuncios', Number(f.id), '', '', f.activa ? 'encendida' : 'apagada');
      return { ok: true };
    }
    if (!TIPOS_REGLA[f.tipo]) throw Object.assign(new Error('Elige qué hace la regla.'), { codigo: 400 });
    const metrica = f.metrica === 'cliente' ? 'cliente' : 'mensaje';
    const umbral = Number(f.umbral), minimo = Number(f.minimo_gasto ?? 5), porcentaje = Math.round(Number(f.porcentaje ?? 20));
    const tope = f.tope === '' || f.tope == null ? null : Number(f.tope);
    if (!(umbral > 0)) throw Object.assign(new Error('Escribe el costo límite por ' + metrica + ' (mayor que 0).'), { codigo: 400 });
    if (!(minimo >= 0)) throw Object.assign(new Error('El gasto mínimo no puede ser negativo.'), { codigo: 400 });
    if (f.tipo === 'subir_bueno' && !(porcentaje >= 5 && porcentaje <= 100)) throw Object.assign(new Error('La subida va de 5 % a 100 %.'), { codigo: 400 });
    if (f.tipo === 'subir_bueno' && !(tope > 0)) throw Object.assign(new Error('Para subir presupuesto, pon un tope diario (lo máximo que puede llegar a gastar al día).'), { codigo: 400 });
    const modo = f.modo === 'aplicar' ? 'aplicar' : 'avisar';
    const v = [empresaId, f.tipo, metrica, umbral, minimo, porcentaje, tope, modo];
    if (f.id) await client.query('UPDATE meta_ads_reglas SET tipo = $2, metrica = $3, umbral = $4, minimo_gasto = $5, porcentaje = $6, tope = $7, modo = $8 WHERE id = $9 AND empresa_id = $1', [...v, Number(f.id)]);
    else await client.query('INSERT INTO meta_ads_reglas (empresa_id, tipo, metrica, umbral, minimo_gasto, porcentaje, tope, modo) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', v);
    await registrar(u, 'meta_ads_regla', 'meta_anuncios', f.id || 'nueva', TIPOS_REGLA[f.tipo], '', `${metrica} > ${umbral} · ${modo}${tope ? ' · tope ' + tope : ''}`);
    return { ok: true };
  }


  // ---------- Envío del reporte semanal por correo ----------
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const correosDe = t => String(t || '').split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
  async function enviarReporte(empresaId, para) {
    if (!correo) throw Object.assign(new Error('Este servidor no tiene correo para enviar.'), { codigo: 400 });
    const e = (await client.query('SELECT nombre FROM empresas WHERE id = $1', [empresaId]).catch(() => ({ rows: [] }))).rows[0] || {};
    const d = await datosPantalla(empresaId);
    if (!d.cuentas.length) throw Object.assign(new Error('Esta empresa no tiene cuenta publicitaria conectada.'), { codigo: 400 });
    const texto = `${d.texto_semanal}\n\nClientes potenciales en 7 días: ${d.leads_semana}\n\n— Zentralia · Kaizen IA`;
    await correo(para.join(', '), `Reporte semanal de anuncios · ${e.nombre || 'tu empresa'}`, texto);
    return texto;
  }
  async function enviosPendientes(fijo) {
    const filas = (await client.query(`SELECT e.*, e.ultimo::text AS ultimo_txt, (SELECT zona FROM meta_ads_cuentas c WHERE c.empresa_id = e.empresa_id AND c.zona <> '' ORDER BY c.id LIMIT 1) AS zona
      FROM meta_ads_envio e WHERE e.activo`)).rows;
    let n = 0;
    for (const f of filas) {
      const t = fijo || ahoraEn(f.zona || ZONA);
      if (t.hora < 8 || t.dia !== f.dia || (f.ultimo_txt && f.ultimo_txt >= t.fecha)) continue;
      try { await enviarReporte(f.empresa_id, correosDe(f.correos)); await client.query("UPDATE meta_ads_envio SET ultimo = $2, error = '' WHERE empresa_id = $1", [f.empresa_id, t.fecha]); n++; }
      catch (e) { await client.query('UPDATE meta_ads_envio SET ultimo = $2, error = $3 WHERE empresa_id = $1', [f.empresa_id, t.fecha, String(e.message).slice(0, 300)]); }
    }
    return n;
  }
  async function guardarEnvio(empresaId, f, u) {
    const lista = correosDe(f.correos);
    if (lista.some(x => !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(x))) throw Object.assign(new Error('Revisa los correos (sepáralos con comas).'), { codigo: 400 });
    if (lista.length > 5) throw Object.assign(new Error('Máximo 5 correos.'), { codigo: 400 });
    const dia = Math.max(0, Math.min(6, Number(f.dia) || 0)), activo = Boolean(f.activo) && lista.length > 0;
    await client.query(`INSERT INTO meta_ads_envio (empresa_id, correos, dia, activo) VALUES ($1, $2, $3, $4)
      ON CONFLICT (empresa_id) DO UPDATE SET correos = EXCLUDED.correos, dia = EXCLUDED.dia, activo = EXCLUDED.activo`, [empresaId, lista.join(', '), dia, activo]);
    await registrar(u, 'meta_ads_envio', 'meta_anuncios', empresaId, '', '', `${activo ? 'activo' : 'apagado'} · ${DIAS[dia]} · ${lista.join(', ')}`);
    if (f.probar) {
      if (!lista.length) throw Object.assign(new Error('Escribe al menos un correo.'), { codigo: 400 });
      await enviarReporte(empresaId, lista);
      await registrar(u, 'meta_ads_envio_prueba', 'meta_anuncios', empresaId, '', '', lista.join(', '));
      return { ok: true, enviado: true };
    }
    return { ok: true };
  }

  // ---------- Impulsar publicaciones: avisa cuando una publicación rinde mucho y espera el OK ----------
  // «Rinde mucho» = en sus primeras 48 h tiene (me gusta + 2 × comentarios) ≥ máximo(mínimo, factor × promedio de las 20 anteriores).
  const PAIS_ZONA = { 'America/Lima': 'PE', 'America/Santo_Domingo': 'DO', 'America/New_York': 'US', 'America/Costa_Rica': 'CR', 'America/Mexico_City': 'MX', 'America/Bogota': 'CO' };
  async function ajustesImpulso(empresaId) {
    const r = (await client.query('SELECT * FROM meta_ads_impulso WHERE empresa_id = $1', [empresaId])).rows[0];
    return r ? { activo: r.activo, presupuesto: numero(r.presupuesto), dias: r.dias, factor: numero(r.factor), minimo: r.minimo, pais: r.pais }
      : { activo: false, presupuesto: 5, dias: 3, factor: 2, minimo: 10, pais: '' };
  }
  function rindeMucho(inter, promedio, a) { return inter >= Math.max(a.minimo, a.factor * promedio); }
  async function revisarImpulso(empresaId) {
    const a = await ajustesImpulso(empresaId);
    if (!a.activo) return 0;
    const pubs = (await client.query(`SELECT m.cuenta_id AS pagina_id, p.publicacion_id, p.texto, p.enlace, p.fecha, p.me_gusta + 2 * p.comentarios AS inter
      FROM meta_publicaciones p JOIN meta_cuentas m ON m.id = p.cuenta WHERE m.empresa_id = $1 AND m.red = 'facebook' ORDER BY p.fecha DESC NULLS LAST LIMIT 40`, [empresaId]).catch(() => ({ rows: [] }))).rows;
    let nuevas = 0;
    for (const [i, x] of pubs.entries()) {
      if (!x.fecha || Date.now() - new Date(x.fecha).getTime() > 48 * 3600e3) continue;
      const previas = pubs.slice(i + 1, i + 21).filter(y => y.pagina_id === x.pagina_id);
      const promedio = previas.length ? previas.reduce((t, y) => t + numero(y.inter), 0) / previas.length : 0;
      if (!rindeMucho(numero(x.inter), promedio, a)) continue;
      const r = await client.query(`INSERT INTO meta_ads_propuestas (empresa_id, pagina_id, publicacion_id, texto, enlace, fecha, interacciones, promedio)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (empresa_id, publicacion_id) DO NOTHING RETURNING id`,
        [empresaId, x.pagina_id, x.publicacion_id, String(x.texto || '').slice(0, 300), x.enlace || '', x.fecha, numero(x.inter), Math.round(promedio * 10) / 10]);
      if (r.rows.length) nuevas++;
    }
    return nuevas;
  }
  async function guardarImpulso(empresaId, f, u) {
    const presupuesto = Math.round(Number(f.presupuesto) * 100) / 100, dias = Math.round(Number(f.dias)), factor = Math.round(Number(f.factor) * 10) / 10, minimo = Math.round(Number(f.minimo));
    if (!(presupuesto >= 1 && presupuesto <= 1000)) throw Object.assign(new Error('El presupuesto por día va de 1 a 1000.'), { codigo: 400 });
    if (!(dias >= 1 && dias <= 30)) throw Object.assign(new Error('Los días van de 1 a 30.'), { codigo: 400 });
    if (!(factor >= 1 && factor <= 10)) throw Object.assign(new Error('«Veces más que lo normal» va de 1 a 10.'), { codigo: 400 });
    if (!(minimo >= 1 && minimo <= 100000)) throw Object.assign(new Error('El mínimo de interacciones va de 1 en adelante.'), { codigo: 400 });
    const pais = /^[A-Z]{2}$/.test(String(f.pais || '').toUpperCase()) ? String(f.pais).toUpperCase() : '';
    await client.query(`INSERT INTO meta_ads_impulso (empresa_id, activo, presupuesto, dias, factor, minimo, pais) VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (empresa_id) DO UPDATE SET activo = EXCLUDED.activo, presupuesto = EXCLUDED.presupuesto, dias = EXCLUDED.dias, factor = EXCLUDED.factor, minimo = EXCLUDED.minimo, pais = EXCLUDED.pais`,
      [empresaId, Boolean(f.activo), presupuesto, dias, factor, minimo, pais]);
    await registrar(u, 'meta_ads_impulso', 'meta_anuncios', empresaId, '', f.activo ? 'activo' : 'apagado', `${presupuesto}/día × ${dias} días · ${factor}× lo normal · mínimo ${minimo}`);
    if (f.activo) await revisarImpulso(empresaId);
    return { ok: true };
  }
  // Aceptar = crear la campaña de Interacción con esa publicación (presupuesto total = por día × días, con fecha de fin).
  // Se crea en pausa como siempre y, si se pidió «encender ya», se encienden campaña, conjunto y anuncio.
  async function aceptarImpulso(empresaId, f, u) {
    const pr = (await client.query("SELECT * FROM meta_ads_propuestas WHERE id = $1 AND empresa_id = $2 AND estado IN ('propuesta', 'error')", [Number(f.id) || 0, empresaId])).rows[0];
    if (!pr) throw Object.assign(new Error('Esa propuesta ya no está pendiente.'), { codigo: 404 });
    const cuenta = (await client.query('SELECT * FROM meta_ads_cuentas WHERE empresa_id = $1 AND id = $2', [empresaId, Number(f.cuenta) || 0])).rows[0]
      || (await client.query('SELECT * FROM meta_ads_cuentas WHERE empresa_id = $1 ORDER BY id LIMIT 1', [empresaId])).rows[0];
    if (!cuenta) throw Object.assign(new Error('Primero conecta la cuenta publicitaria.'), { codigo: 400 });
    const a = await ajustesImpulso(empresaId);
    const porDia = Number(f.presupuesto) || a.presupuesto, dias = Math.round(Number(f.dias) || a.dias);
    if (!(porDia >= 1 && porDia <= 1000) || !(dias >= 1 && dias <= 30)) throw Object.assign(new Error('Presupuesto de 1 a 1000 por día y de 1 a 30 días.'), { codigo: 400 });
    const pais = String(f.pais || a.pais || PAIS_ZONA[cuenta.zona] || 'DO').toUpperCase();
    const hoy = ahoraEn(cuenta.zona || ZONA).fecha;
    const fin = new Date(Date.parse(hoy + 'T12:00:00Z') + dias * 86400000).toISOString().slice(0, 10);
    try {
      const r = await crearAnuncio(empresaId, { objetivo: 'interaccion', cuenta: cuenta.id, pagina_id: pr.pagina_id, nombre_campana: 'Impulso · ' + (pr.texto || pr.publicacion_id).slice(0, 60),
        presupuesto_tipo: 'total', presupuesto_total: Math.round(porDia * dias * 100) / 100, inicio: hoy, fin, paises: [pais], publicacion_id: pr.publicacion_id }, u);
      if (f.encender) {
        const token = await tokenDe(empresaId);
        for (const id of [r.campana_id, r.conjunto_id, r.anuncio_id]) await graph(id, { status: 'ACTIVE' }, token, 'POST');
        await registrar(u, 'meta_ads_activar', 'meta_anuncios', r.campana_id, 'Impulso', 'ACTIVE', 'impulsar publicación');
      }
      await client.query("UPDATE meta_ads_propuestas SET estado = $2, campana_id = $3, usuario = $4, resuelto = NOW(), error = '' WHERE id = $1", [pr.id, f.encender ? 'impulsada' : 'en_pausa', r.campana_id, u.usuario]);
      revisarTodo(empresaId).catch(() => {});
      return { ok: true, campana_id: r.campana_id, encendida: Boolean(f.encender) };
    } catch (e) {
      await client.query("UPDATE meta_ads_propuestas SET estado = 'error', error = $2 WHERE id = $1", [pr.id, String(e.message).slice(0, 500)]);
      throw e;
    }
  }
  async function descartarImpulso(empresaId, f, u) {
    const r = await client.query("UPDATE meta_ads_propuestas SET estado = 'descartada', usuario = $3, resuelto = NOW() WHERE id = $1 AND empresa_id = $2 AND estado IN ('propuesta', 'error') RETURNING id", [Number(f.id) || 0, empresaId, u.usuario]);
    if (!r.rows.length) throw Object.assign(new Error('Esa propuesta ya no está pendiente.'), { codigo: 404 });
    return { ok: true };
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
        if (!vencido) { try { await aplicarReglas(con.empresa_id, token); } catch (e) { console.log('Reglas de anuncios:', e.message); } }
        try { await revisarImpulso(con.empresa_id); } catch (e) { console.log('Impulsar publicaciones:', e.message); }
        try { await publicarEnPaneles(con.empresa_id); } catch (e) { console.log('Reporte en el panel del cliente:', e.message); }
        try { await reintentarCRM(con.empresa_id); await revisarLeads(con.empresa_id, token); }
        catch (e) { if (e.meta && Number(e.meta.code) === 190) vencido = true; else console.log('Clientes potenciales:', e.message); }
        await client.query('UPDATE meta_ads_conexion SET error = $2 WHERE empresa_id = $1',
          [con.empresa_id, vencido ? 'Facebook cerró el permiso (venció o se cambió la contraseña). Presiona «Volver a conectar».' : '']);
      }
      if (!empresaId) await enviosPendientes().catch(e => console.log('Reporte semanal:', e.message));
      return { revisadas };
    } finally { revisando = false; }
  }

  // ---------- Reporte en el panel de la empresa (lo ve el cliente sin entrar a Oficina) ----------
  // Panel del cliente (tipo PEX): por el puente interno. Panel de empresa (tipo Somos Viajes): en su propia base (CRM → 📢 Anuncios).
  async function resumenParaPanel(empresaId) {
    const d = await datosPantalla(empresaId);
    if (!d.cuentas.length) return null;
    return { moneda: d.moneda, semana: d.semana, anterior: d.anterior, leads_semana: d.leads_semana, texto: d.texto_semanal,
      campanas: d.campanas.slice(0, 12).map(c => ({ nombre: c.nombre, estado: c.estado, objetivo: c.objetivo, gasto: c.gasto, mensajes: c.mensajes, clientes: c.clientes, clics: c.clics })),
      generado: new Date().toISOString() };
  }
  async function publicarEnPaneles(empresaId) {
    const datos = await resumenParaPanel(empresaId);
    if (!datos) return 0;
    let n = 0;
    const e = (await client.query('SELECT * FROM empresas WHERE id = $1', [empresaId]).catch(() => ({ rows: [] }))).rows[0];
    if (e && e.base_datos && A.conEmpresa) {
      await A.conEmpresa(e, async db => {
        await db.query("CREATE TABLE IF NOT EXISTS reporte_anuncios (id INTEGER PRIMARY KEY DEFAULT 1, datos JSONB NOT NULL DEFAULT '{}', actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW())");
        await db.query(`INSERT INTO reporte_anuncios (id, datos, actualizado) VALUES (1, $1::jsonb, NOW()) ON CONFLICT (id) DO UPDATE SET datos = EXCLUDED.datos, actualizado = NOW()`, [JSON.stringify(datos)]);
      });
      n++;
    }
    if (A.puente) {
      const slugs = (await client.query('SELECT slug FROM automatizacion_clientes WHERE empresa_id = $1', [empresaId]).catch(() => ({ rows: [] }))).rows;
      for (const s of slugs) { try { await A.puente.reporteAnuncios(s.slug, datos); n++; } catch (err) { /* sin cuenta en el panel del cliente */ } }
    }
    return n;
  }

  // ---------- Reporte ----------
  async function datosPantalla(empresaId) {
    const con = (await client.query('SELECT usuario, vence, error, disponibles, creado, token_enc <> \'\' AS conectado FROM meta_ads_conexion WHERE empresa_id = $1', [empresaId])).rows[0];
    const cuentas = (await client.query('SELECT id, cuenta_id, nombre, moneda, estado, gastado_total, ultimo, error, zona FROM meta_ads_cuentas WHERE empresa_id = $1 ORDER BY nombre', [empresaId])).rows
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
    const leads = (await client.query(`SELECT lead_id, formulario, campana, creado_en, nombre, correo, telefono, crm_estado, recibido FROM meta_ads_leads
      WHERE empresa_id = $1 ORDER BY COALESCE(creado_en, recibido) DESC LIMIT 20`, [empresaId])).rows;
    const conjuntos = ids.length ? (await client.query('SELECT cuenta, conjunto_id, campana_id, nombre, estado, presupuesto_diario::float AS presupuesto_diario, presupuesto_total::float AS presupuesto_total FROM meta_ads_conjuntos WHERE cuenta = ANY($1::int[]) ORDER BY nombre', [ids])).rows : [];
    const anuncios = ids.length ? (await client.query('SELECT cuenta, anuncio_id, conjunto_id, campana_id, nombre, estado FROM meta_ads_lista_anuncios WHERE cuenta = ANY($1::int[]) ORDER BY nombre', [ids])).rows : [];
    const creados = (await client.query(`SELECT id, nombre, objetivo, estado, error, campana_id, anuncio_id, usuario, creado FROM meta_ads_creados
      WHERE empresa_id = $1 ORDER BY creado DESC LIMIT 15`, [empresaId])).rows;
    const reglas = (await client.query('SELECT id, tipo, metrica, umbral, minimo_gasto, porcentaje, tope, modo, activa FROM meta_ads_reglas WHERE empresa_id = $1 ORDER BY id', [empresaId])).rows
      .map(r => ({ ...r, umbral: numero(r.umbral), minimo_gasto: numero(r.minimo_gasto), tope: r.tope === null ? null : numero(r.tope), nombre: TIPOS_REGLA[r.tipo] || r.tipo }));
    const avisos = (await client.query('SELECT id, campana, texto, hecho, creado FROM meta_ads_avisos WHERE empresa_id = $1 ORDER BY creado DESC LIMIT 15', [empresaId])).rows;
    const envio = (await client.query('SELECT correos, dia, activo, ultimo, error FROM meta_ads_envio WHERE empresa_id = $1', [empresaId])).rows[0] || { correos: '', dia: 1, activo: false, ultimo: null, error: '' };
    const leadsSemana = Number((await client.query("SELECT COUNT(*) AS n FROM meta_ads_leads WHERE empresa_id = $1 AND COALESCE(creado_en, recibido) > NOW() - INTERVAL '7 days'", [empresaId])).rows[0].n);
    const impulso = await ajustesImpulso(empresaId);
    const propuestas = (await client.query(`SELECT id, pagina_id, publicacion_id, texto, enlace, fecha, interacciones, promedio::float AS promedio, estado, campana_id, error, usuario, creado, resuelto
      FROM meta_ads_propuestas WHERE empresa_id = $1 ORDER BY (estado IN ('propuesta', 'error')) DESC, creado DESC LIMIT 20`, [empresaId])).rows;
    const paginasFb = Number((await client.query("SELECT COUNT(*) AS n FROM meta_cuentas WHERE empresa_id = $1 AND red = 'facebook'", [empresaId]).catch(() => ({ rows: [{ n: 0 }] }))).rows[0].n);
    return {
      conexion: con ? { conectado: con.conectado, usuario: con.usuario, vence: con.vence, error: con.error,
        dias_restantes: con.vence ? Math.floor((new Date(con.vence).getTime() - Date.now()) / 86400000) : null } : null,
      cuentas, campanas, conjuntos, anuncios, semana, anterior, moneda, leads, creados, reglas, avisos, envio, impulso, propuestas, paises: PAISES, puede_correo: Boolean(correo), leads_semana: leadsSemana, paginas_facebook: paginasFb, por_elegir: porElegir && porElegir.length ? porElegir : null,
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
      if (!esProg) return json(res, 403, { error: 'Solo el programador conecta, crea o cambia anuncios.' });
      if (req.method === 'GET' && url === '/api/oficina/meta/anuncios/opciones') return json(res, 200, await opcionesCrear(empresaId));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/proponer') return json(res, 200, await proponerTexto(empresaId, f.idea, f.objetivo));
      if (req.method === 'GET' && url === '/api/oficina/meta/anuncios/buscar-lugar') return json(res, 200, await buscarLugar(empresaId, q.get('q')));
      if (req.method === 'GET' && url === '/api/oficina/meta/anuncios/buscar-interes') return json(res, 200, await buscarInteres(empresaId, q.get('q')));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/alcance') return json(res, 200, await estimarAlcance(empresaId, f));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/formulario') return json(res, 200, await crearFormulario(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/estado') return json(res, 200, await cambiarEstado(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/envio') return json(res, 200, await guardarEnvio(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/regla') return json(res, 200, await guardarRegla(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/crear') return json(res, 200, await crearAnuncio(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/impulso') return json(res, 200, await guardarImpulso(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/impulso/aceptar') return json(res, 200, await aceptarImpulso(empresaId, f, u));
      if (req.method === 'POST' && url === '/api/oficina/meta/anuncios/impulso/descartar') return json(res, 200, await descartarImpulso(empresaId, f, u));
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

  return { activo, preparar, manejarOficina, revisarTodo, resumenParaPanel, _probar: { accion, textoSemanal, datosDeLead, validarAnuncio, decidir, enviosPendientes, ahoraRD, ahoraEn, rindeMucho, revisarImpulso, publicarEnPaneles } };
};
