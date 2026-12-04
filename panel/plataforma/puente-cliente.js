// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Puente de Oficina con el panel del cliente (panel-cliente/servidor.js), por dentro del servidor.
// La clave interna se lee del archivo que creó el instalador del panel; nunca va en el repositorio ni al navegador.
// Ajustes opcionales en config.js: panelCliente: { url: 'http://127.0.0.1:3110', archivoClave: '/srv/zentralia/datos/panel-cliente.env' }
const fs = require('fs');

function crearPuente(config = {}) {
  const ajustes = config.panelCliente || {};
  const base = String(ajustes.url || 'http://127.0.0.1:3110').replace(/\/+$/, '');
  const archivoClave = ajustes.archivoClave || '/srv/zentralia/datos/panel-cliente.env';

  // Se vuelve a leer en cada llamada: si se reinstala el panel y cambia la clave, Oficina la toma sin reiniciarse.
  function clave() {
    if (process.env.PANEL_CLIENTE_INTERNO) return process.env.PANEL_CLIENTE_INTERNO;
    let contenido = '';
    try { contenido = fs.readFileSync(archivoClave, 'utf8'); }
    catch (e) {
      // Se dice exactamente qué pasa: el archivo no existe, u Oficina no tiene permiso para leerlo.
      const msg = e.code === 'EACCES' || e.code === 'EPERM'
        ? `Oficina no tiene permiso para leer ${archivoClave}. Vuelve a instalar el paquete: el instalador le da permiso de lectura.`
        : e.code === 'ENOENT' ? `No existe ${archivoClave}: el panel del cliente no está instalado en este servidor. Instala el paquete que trae la carpeta panel-cliente.`
        : `No pude leer ${archivoClave} (${e.code || e.message}).`;
      throw Object.assign(new Error(msg), { codigo: 503 });
    }
    const m = contenido.match(/^PANEL_CLIENTE_INTERNO=(.+)$/m);
    if (!m || !m[1].trim()) throw Object.assign(new Error('El archivo del panel del cliente no trae la clave interna. Reinstala el panel del cliente.'), { codigo: 503 });
    return m[1].trim();
  }

  async function pedir(metodo, ruta, cuerpo, { binario = false, espera = 10000 } = {}) {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), espera);
    let r;
    try {
      r = await fetch(base + ruta, {
        method: metodo, signal: control.signal,
        headers: { 'x-clave-interna': clave(), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined
      });
    } catch (e) {
      if (e.codigo) throw e;
      throw Object.assign(new Error('El panel del cliente no responde. Revisa que el servicio zentralia-panel-cliente esté encendido.'), { codigo: 503 });
    } finally { clearTimeout(reloj); }
    if (binario && r.ok) {
      return { tipo: r.headers.get('content-type') || 'application/octet-stream', disposicion: r.headers.get('content-disposition') || '', datos: Buffer.from(await r.arrayBuffer()) };
    }
    let datos = {};
    try { datos = await r.json(); } catch (e) {}
    if (!r.ok) throw Object.assign(new Error(datos.error || 'El panel del cliente respondió con un error.'), { codigo: r.status === 403 ? 502 : r.status });
    return datos;
  }
  const q = usuario => '?usuario=' + encodeURIComponent(usuario);

  return {
    cuentas: () => pedir('GET', '/api/interno/cuentas'),
    estado: usuario => pedir('GET', '/api/interno/estado' + q(usuario)),
    deskEntrar: (usuario, como) => pedir('POST', '/api/interno/desk-entrar', { usuario, como }),
    deskCorreoClave: usuario => pedir('POST', '/api/interno/desk-correo-clave', { usuario }),
    deskProgramador: () => pedir('GET', '/api/interno/desk-programador'),
    deskGuardarProgramador: (usuario, clave) => pedir('POST', '/api/interno/desk-programador', { usuario, clave }),
    deskUsuarios: usuario => pedir('GET', '/api/interno/desk-usuarios' + q(usuario)),
    deskGuardarUsuario: datos => pedir('POST', '/api/interno/desk-usuarios', datos),
    crearCuenta: (usuario, claveCliente, nombre) => pedir('POST', '/api/interno/cuenta', { usuario, clave: claveCliente, nombre }),
    configurar: datos => pedir('POST', '/api/interno/configurar', datos),
    deskModelos: () => pedir('GET', '/api/interno/desk-modelos'),
    iaImportar: (usuario, datos) => pedir('POST', '/api/interno/ia-importar', { usuario, ...datos }),
    // Redes sociales del Desk (3 dic): lo que toca publicar, el resultado y las métricas.
    redesPendientes: usuario => pedir('GET', '/api/interno/redes/pendientes' + q(usuario)),
    redesResultado: (usuario, id, resultados) => pedir('POST', '/api/interno/redes/resultado', { usuario, id, resultados }),
    redesPublicados: usuario => pedir('GET', '/api/interno/redes/publicados' + q(usuario)),
    redesMetricas: (usuario, metricas, meta) => pedir('POST', '/api/interno/redes/metricas', { usuario, metricas, meta }),
    deskGuardarModelo: modelo => pedir('POST', '/api/interno/desk-modelos', modelo),
    deskBorrarModelo: clave => pedir('POST', '/api/interno/desk-modelos/borrar', { clave }),
    deskCatalogoBase: usuario => pedir('POST', '/api/interno/desk-catalogo-base', { usuario }),
    deskMantenimiento: (usuario, mantUsuario, claveMant) => pedir('POST', '/api/interno/desk-mantenimiento', { usuario, mant_usuario: mantUsuario, clave: claveMant }),
    plantillas: usuario => pedir('GET', '/api/interno/plantillas' + q(usuario)),
    decidirPlantilla: (usuario, id, aprobar, motivo) => pedir('POST', '/api/interno/plantillas/decidir', { usuario, id, aprobar, motivo }),
    recibos: usuario => pedir('GET', '/api/interno/recibos' + q(usuario)),
    crearRecibo: datos => pedir('POST', '/api/interno/recibo', datos),
    reciboPagado: (usuario, id, reciboUrl) => pedir('POST', '/api/interno/recibo/pagado', { usuario, id, recibo_url: reciboUrl || '' }),
    vouchers: usuario => pedir('GET', '/api/interno/vouchers' + q(usuario)),
    vouchersImportados: (usuario, ids) => pedir('POST', '/api/interno/vouchers/importados', { usuario, ids }),
    voucherResultado: (usuario, id, estado, motivo) => pedir('POST', '/api/interno/voucher/resultado', { usuario, id, estado, motivo: motivo || '' }),
    iaProbar: usuario => pedir('POST', '/api/interno/ia-probar', { usuario }, { espera: 95000 }),
    datosPago: (usuario, datos) => pedir('POST', '/api/interno/datos-pago', { usuario, datos }),
    anuncio: (usuario, titulo, textoAnuncio) => pedir('POST', '/api/interno/anuncio', { usuario, titulo, texto: textoAnuncio }),
    reporteAnuncios: (usuario, datos) => pedir('POST', '/api/interno/reporte-anuncios', { usuario, datos }),
    mensajes: usuario => pedir('GET', '/api/interno/mensajes' + q(usuario)),
    // consulta = el mensaje que llegó: el panel del cliente elige las partes de sus archivos que tienen que ver.
    iaContexto: (usuario, consulta) => pedir('GET', '/api/interno/ia-contexto' + q(usuario) + (consulta ? '&q=' + encodeURIComponent(String(consulta).slice(0, 2000)) : '')),
    responder: (usuario, textoMensaje) => pedir('POST', '/api/interno/mensaje', { usuario, texto: textoMensaje }),
    archivo: (usuario, id) => pedir('GET', '/api/interno/archivo' + q(usuario) + '&id=' + encodeURIComponent(id), null, { binario: true }),
    avisos: () => pedir('GET', '/api/interno/avisos'),
    avisosLeidos: ids => pedir('POST', '/api/interno/avisos/leidos', { ids }),
    presenciaTodos: () => pedir('POST', '/api/interno/presencia-todos', {})
  };
}

module.exports = { crearPuente };
