// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Cuenta de la empresa: lo que Kaizen IA controla desde la pestaña Empresas del panel central.
//  - Módulos contratados (se encienden y apagan por empresa).
//  - Cuenta pausada (nadie entra, salvo el programador).
//  - Recordatorio de pago al usuario principal (franja arriba + campanita), con los textos del banco de mensajes.
//  - Anuncios escritos a mano para un usuario o para todos.
//  - Accesos con vencimiento (los de la demo duran 48 horas).

const MODULOS = {
  correo: { nombre: 'Lectura de correos con IA', porDefecto: true },
  reparto: { nombre: 'Reparto automático', porDefecto: true },
  control: { nombre: 'Pantalla de Control', porDefecto: true },
  historial: { nombre: 'Historial de correos', porDefecto: true },
  chat: { nombre: 'Chat interno', porDefecto: true },
  redes: { nombre: 'Redes sociales (WhatsApp e Instagram)', porDefecto: false },
  crm: { nombre: 'CRM de redes y campañas (servicio aparte)', porDefecto: false }
};

const TEXTOS_PAGO = {
  antes: 'Hola {usuario}: te recordamos que el pago de {empresa} ({monto}) vence el {fecha}. Faltan {dias} día(s). Gracias por confiar en Kaizen IA.',
  dia: 'Hola {usuario}: hoy {fecha} vence el pago de {empresa} ({monto}). Gracias por confiar en Kaizen IA.',
  vencido: 'Hola {usuario}: el pago de {empresa} ({monto}) venció el {fecha} ({dias} día(s) de atraso). Para evitar la pausa del servicio, comunícate con Kaizen IA.'
};

const ZONA = 'America/Santo_Domingo';
// Fecha de hoy (AAAA-MM-DD) en la hora de la oficina.
function hoyLocal(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}
function sumarMeses(periodo, n) {
  const [a, m] = periodo.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
function diasEntre(desde, hasta) {
  return Math.round((Date.parse(hasta + 'T00:00:00Z') - Date.parse(desde + 'T00:00:00Z')) / 86400000);
}
function fechaBonita(iso) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

// En qué etapa del cobro está la cuenta hoy: null, 'antes', 'dia' o 'vencido'.
// pagado = último mes pagado (AAAA-MM). Cada mes vence el día "dia" (1 a 28).
function etapaPago(pago, pagado, hoy = hoyLocal()) {
  if (!pago || !pago.activo || !pago.dia) return null;
  // Nada que cobrar (monto 0 y sin saldo): no hay aviso de «US$ 0» (4 dic).
  if (!(Number(String(pago.monto ?? '').replace(/[^0-9.]/g, '')) > 0) && !(Number(pago.resta) > 0)) return null;
  const dia = Math.min(28, Math.max(1, Number(pago.dia) || 1));
  // Desde el 3 dic: el aviso empieza 5 días antes como mínimo (decisión del dueño).
  const antes = Math.max(5, Number(pago.diasAntes ?? 5));
  const mesHoy = hoy.slice(0, 7);
  for (const periodo of [sumarMeses(mesHoy, -1), mesHoy, sumarMeses(mesHoy, 1)]) {
    if (pagado && pagado >= periodo) continue;
    const vence = `${periodo}-${String(dia).padStart(2, '0')}`;
    const faltan = diasEntre(hoy, vence);
    if (faltan < 0) {
      // Un mes viejo sin pagar solo cuenta si la cuenta empezó a cobrarse antes de ese mes.
      if (pago.desde && pago.desde > periodo) continue;
      return { etapa: 'vencido', periodo, vence, dias: -faltan };
    }
    if (faltan === 0) return { etapa: 'dia', periodo, vence, dias: 0 };
    if (faltan <= antes) return { etapa: 'antes', periodo, vence, dias: faltan };
    return null;
  }
  return null;
}

function rellenar(texto, datos) {
  return String(texto || '').replace(/\{(\w+)\}/g, (m, k) => (datos[k] !== undefined ? String(datos[k]) : m));
}

module.exports = function crearCuenta({ client, config, avisar, registrar, SISTEMA }) {
  let guardada = null;
  let leidaEn = 0;

  async function preparar() {
    await client.query(`CREATE TABLE IF NOT EXISTS cuenta (
      id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      estado VARCHAR(20) NOT NULL DEFAULT 'activa',
      motivo TEXT NOT NULL DEFAULT '',
      modulos JSONB NOT NULL DEFAULT '{}'::jsonb,
      pago JSONB NOT NULL DEFAULT '{}'::jsonb,
      pagado VARCHAR(7) NOT NULL DEFAULT '',
      aviso_pago VARCHAR(30) NOT NULL DEFAULT '',
      actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await client.query('INSERT INTO cuenta (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
    await client.query("ALTER TABLE cuenta ADD COLUMN IF NOT EXISTS demo_dia VARCHAR(10) NOT NULL DEFAULT ''");
    await client.query(`CREATE TABLE IF NOT EXISTS anuncios (
      id SERIAL PRIMARY KEY,
      para VARCHAR(50) NOT NULL,
      titulo TEXT NOT NULL DEFAULT '',
      texto TEXT NOT NULL,
      por VARCHAR(50) NOT NULL DEFAULT '',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      cerrado TIMESTAMPTZ)`);
    // Accesos con vencimiento (demo): pasada la hora, el usuario ya no entra.
    await client.query('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS vence TIMESTAMPTZ');
    await client.query('ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS nota TEXT');
  }

  async function leer(fresca) {
    if (!fresca && guardada && Date.now() - leidaEn < 15000) return guardada;
    try {
      guardada = (await client.query('SELECT * FROM cuenta WHERE id = 1')).rows[0] || { estado: 'activa', modulos: {}, pago: {}, pagado: '' };
    } catch (e) {
      // Si la tabla no está, el panel sigue como siempre: activo y con todos los módulos.
      return { estado: 'activa', modulos: {}, pago: {}, pagado: '' };
    }
    leidaEn = Date.now();
    return guardada;
  }

  async function modulos() {
    const c = await leer();
    return Object.fromEntries(Object.entries(MODULOS).map(([k, m]) => [k, c.modulos && typeof c.modulos[k] === 'boolean' ? c.modulos[k] : m.porDefecto]));
  }

  async function tiene(modulo) {
    return (await modulos())[modulo] !== false;
  }

  // null si puede entrar; si no, el mensaje que se le muestra.
  async function motivoBloqueo(u) {
    if (u.vence && new Date(u.vence).getTime() < Date.now()) return 'Este acceso de prueba ya venció. Pide uno nuevo a Kaizen IA.';
    if (u.grupo === 'Programador') return null;
    const c = await leer();
    if (c.estado === 'pausada') return c.motivo || 'El servicio está en pausa. Comunícate con Kaizen IA.';
    return null;
  }

  async function usuarioPrincipal(c) {
    if (c.pago && c.pago.usuario) return c.pago.usuario;
    const r = await client.query("SELECT usuario FROM usuarios WHERE activo = TRUE AND grupo <> 'Programador' AND (permisos->>'administrar_usuarios')::boolean IS TRUE ORDER BY id LIMIT 1");
    return r.rows[0] ? r.rows[0].usuario : '';
  }

  async function textoPago(c, e) {
    const principal = await usuarioPrincipal(c);
    const nombre = principal ? ((await client.query('SELECT nombre FROM usuarios WHERE usuario = $1', [principal])).rows[0] || {}).nombre : '';
    const empresa = ((await client.query('SELECT nombre FROM empresa_datos WHERE id = 1')).rows[0] || {}).nombre || '';
    const pago = c.pago || {};
    // Si el cliente abonó una parte (Oficina guarda «resta»), el aviso dice lo que falta.
    const monto = pago.resta > 0 ? `${pago.moneda || 'US$'} ${pago.resta}, saldo pendiente${pago.monto ? ' de ' + (pago.moneda || 'US$') + ' ' + pago.monto : ''}` : pago.monto ? `${pago.moneda || 'US$'} ${pago.monto}` : '';
    const plantilla = (pago.mensajes && pago.mensajes[e.etapa]) || TEXTOS_PAGO[e.etapa];
    return {
      principal,
      texto: rellenar(plantilla, { usuario: nombre || principal, empresa, monto, fecha: fechaBonita(e.vence), dias: e.dias, moneda: pago.moneda || 'US$' })
    };
  }

  // Franjas que ve este usuario arriba del panel.
  async function franjas(u) {
    const lista = [];
    if (config.demo) {
      lista.push({ tipo: 'demo', texto: 'DEMO — Todos los datos son de ejemplo. Los correos no se envían de verdad.' + (u.vence ? ' Tu acceso vence el ' + new Date(u.vence).toLocaleString('es-DO', { timeZone: ZONA, dateStyle: 'short', timeStyle: 'short' }).replace(/\.$/, '') + '.' : '') });
    }
    const c = await leer();
    if (c.estado === 'pausada' && u.grupo === 'Programador') {
      lista.push({ tipo: 'pausa', texto: 'Cuenta en pausa: solo el programador puede entrar.' });
    }
    const e = etapaPago(c.pago, c.pagado);
    const ultimo = await ultimoVoucher();
    if (e) {
      const { principal, texto } = await textoPago(c, e);
      // «💳 Pagar / subir voucher» (3 dic): el cliente paga, sube el voucher y Kaizen IA lo aprueba en Oficina.
      if (principal === u.usuario) {
        const enRevision = ultimo && ultimo.estado === 'enviado' && ultimo.dias <= 15;
        lista.push({ tipo: 'pago-' + e.etapa, texto: enRevision ? texto + ` · Tu voucher del ${ultimo.fecha} está en revisión.` : texto, pagar: !enRevision });
      }
    }
    if (ultimo && (await puedePagar(u, c))) {
      if (ultimo.estado === 'rechazado' && ultimo.dias <= 15) lista.push({ tipo: 'pago-vencido', texto: `Tu voucher del ${ultimo.fecha} no se pudo aprobar: ${ultimo.motivo || 'revisa el pago'}. Puedes subirlo de nuevo.`, pagar: true });
      if (ultimo.estado === 'aprobado' && ultimo.dias <= 3) lista.push({ tipo: 'pago-ok', texto: `✅ Pago recibido. Tu voucher del ${ultimo.fecha} fue aprobado y el recibo queda en Kaizen IA. ¡Gracias!` });
      if (ultimo.estado === 'enviado' && !e && ultimo.dias <= 15) lista.push({ tipo: 'pago-ok', texto: `💳 Tu voucher del ${ultimo.fecha} fue enviado y está en revisión.` });
    }
    const anuncios = await client.query(
      'SELECT id, titulo, texto FROM anuncios WHERE cerrado IS NULL AND para = $1 ORDER BY id DESC LIMIT 3', [u.usuario]).catch(() => ({ rows: [] }));
    for (const a of anuncios.rows) lista.push({ tipo: 'anuncio', id: a.id, titulo: a.titulo, texto: a.texto });
    return lista;
  }

  // ---------- Pagar y subir voucher (3 dic) ----------
  async function tablaVouchers() {
    await client.query(`CREATE TABLE IF NOT EXISTS zentralia_vouchers (id SERIAL PRIMARY KEY, usuario TEXT NOT NULL DEFAULT '', nombre_usuario TEXT NOT NULL DEFAULT '',
      comprobante TEXT NOT NULL, comprobante_nombre TEXT NOT NULL DEFAULT '', monto NUMERIC(12,2), referencia TEXT NOT NULL DEFAULT '', metodo TEXT NOT NULL DEFAULT '',
      nota TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT 'enviado', motivo TEXT NOT NULL DEFAULT '', importado BOOLEAN NOT NULL DEFAULT FALSE, creado TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  }
  async function ultimoVoucher() {
    try {
      const r = await client.query(`SELECT id, estado, motivo, TO_CHAR(creado AT TIME ZONE '${ZONA}', 'DD/MM/YYYY') AS fecha, EXTRACT(DAY FROM NOW() - creado)::int AS dias
        FROM zentralia_vouchers ORDER BY id DESC LIMIT 1`);
      return r.rows[0] || null;
    } catch (e) { return null; }
  }
  // Paga quien recibe el recordatorio (usuario principal) o quien puede configurar la empresa.
  async function puedePagar(u, c, permisos) {
    if (!u || u.grupo === 'Programador') return false;
    if ((await usuarioPrincipal(c || await leer())) === u.usuario) return true;
    return Boolean(permisos && permisos.configurar_empresa);
  }
  async function datosPago(u, permisos) {
    const c = await leer();
    if (!(await puedePagar(u, c, permisos))) return null;
    let datos = '';
    try { datos = ((await client.query("SELECT valor FROM zentralia_ajustes WHERE clave = 'datos_pago'")).rows[0] || {}).valor || ''; } catch (e) { datos = ''; }
    await tablaVouchers();
    const vouchers = (await client.query(`SELECT id, comprobante_nombre, monto::float AS monto, referencia, estado, motivo, TO_CHAR(creado AT TIME ZONE '${ZONA}', 'DD/MM/YYYY HH24:MI') AS fecha
      FROM zentralia_vouchers ORDER BY id DESC LIMIT 5`)).rows;
    const pago = c.pago || {}, e = etapaPago(pago, c.pagado);
    return { datos_pago: datos, moneda: pago.moneda || 'US$', monto: Number(pago.resta) > 0 ? Number(pago.resta) : Number(pago.monto) || 0, vence: e ? fechaBonita(e.vence) : '', vouchers };
  }
  async function subirVoucher(u, permisos, f) {
    const c = await leer();
    if (!(await puedePagar(u, c, permisos))) return { error: 'Solo el usuario principal de la empresa puede subir el voucher.', status: 403 };
    const archivo = String(f.comprobante || '');
    if (!/^data:(application\/pdf|image\/(png|jpe?g|webp));base64,/.test(archivo)) return { error: 'Sube el voucher en PDF, PNG, JPG o WEBP.', status: 400 };
    if (archivo.length > 2.8 * 1024 * 1024) return { error: 'El archivo pesa más de 2 MB. Toma una captura más liviana.', status: 400 };
    const monto = Number(String(f.monto || '').replace(/[^0-9.]/g, '')) || null;
    await tablaVouchers();
    const reciente = await client.query("SELECT 1 FROM zentralia_vouchers WHERE usuario = $1 AND creado > NOW() - INTERVAL '1 minute'", [u.usuario]);
    if (reciente.rowCount) return { error: 'Ya enviaste un voucher hace un momento. Espera un minuto.', status: 429 };
    const r = await client.query(`INSERT INTO zentralia_vouchers (usuario, nombre_usuario, comprobante, comprobante_nombre, monto, referencia, metodo, nota)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`, [u.usuario, u.nombre || u.usuario, archivo, String(f.comprobante_nombre || 'voucher').slice(0, 120), monto,
      String(f.referencia || '').slice(0, 80), String(f.metodo || 'Transferencia').slice(0, 40), String(f.nota || '').slice(0, 300)]);
    await registrar(u, 'voucher_enviado', 'cuenta', u.usuario, '', monto ? String(monto) : '', String(f.referencia || '').slice(0, 80));
    return { ok: true, id: r.rows[0].id };
  }

  // Cada anuncio es de una persona (un anuncio "para todos" se guarda uno por usuario).
  async function cerrarAnuncio(u, id) {
    await client.query('UPDATE anuncios SET cerrado = NOW() WHERE id = $1 AND para = $2 AND cerrado IS NULL', [Number(id), u.usuario]);
  }

  // Cada hora: si cambió la etapa del cobro, aviso en la campanita del usuario principal (una vez por etapa).
  async function revisarPago() {
    const c = await leer(true);
    const e = etapaPago(c.pago, c.pagado);
    if (!e) return;
    // Vencido: se vuelve a avisar cada 3 días hasta que pague.
    const marca = `${e.periodo}:${e.etapa}` + (e.etapa === 'vencido' ? ':' + Math.floor((e.dias - 1) / 3) : '');
    if (c.aviso_pago === marca) return;
    const { principal, texto } = await textoPago(c, e);
    if (!principal) return;
    await avisar([principal], texto, null);
    await client.query('UPDATE cuenta SET aviso_pago = $1 WHERE id = 1', [marca]);
    await registrar(SISTEMA, 'recordatorio_pago', 'cuenta', principal, '', marca, texto.slice(0, 300));
  }

  // Los accesos vencidos se desactivan (y con eso se cierran sus sesiones).
  async function desactivarVencidos() {
    const r = await client.query('UPDATE usuarios SET activo = FALSE WHERE activo = TRUE AND vence IS NOT NULL AND vence < NOW() RETURNING usuario');
    for (const x of r.rows) await registrar(SISTEMA, 'acceso_vencido', 'usuario', x.usuario, '', '', 'El acceso temporal venció');
  }

  return { preparar, leer, modulos, tiene, motivoBloqueo, franjas, cerrarAnuncio, revisarPago, desactivarVencidos, datosPago, subirVoucher };
};

module.exports.MODULOS = MODULOS;
module.exports.TEXTOS_PAGO = TEXTOS_PAGO;
module.exports.etapaPago = etapaPago;
module.exports.hoyLocal = hoyLocal;
module.exports.rellenar = rellenar;
