// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// «BAJA» en WhatsApp (4 dic): quien responde BAJA (o STOP, «no me escriban más»…) deja de recibir mensajes automáticos de esa empresa:
// bienvenidas, recordatorios, encuestas, «retomar conversación» y cualquier plantilla. Con «ALTA» vuelve a recibirlos.
// Lo prometen las páginas de privacidad y de eliminación de datos (web-kaizenia/) y lo piden las reglas de WhatsApp de Meta.
// Las bajas son por empresa (slug) y por teléfono (solo números, con código de país). Si el cliente escribe una consulta, igual se le contesta:
// la baja corta solo los mensajes que la empresa manda por su cuenta.
'use strict';

const sinAcentos = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Solo el mensaje completo (no una palabra dentro de una frase): «cancelar» o «para» solos NO cuentan (pueden ser de una reserva).
const RE_BAJA = /^(baja|darme de baja|dar de baja|de baja|stop|detener|no molestar|unsubscribe|desuscribir(me)?|ya no (quiero recibir|me (escriban|envien|manden))( mas)?( mensajes)?|no (me )?(escriban|envien|manden) mas( mensajes)?|no quiero (recibir )?mas mensajes)$/;
const RE_ALTA = /^(alta|start|darme de alta|quiero recibir mensajes|volver a recibir( mensajes)?)$/;
const limpiar = t => sinAcentos(t).replace(/[\s.!¡?¿,;:"'«»()-]+/g, ' ').trim();
const esBaja = t => RE_BAJA.test(limpiar(t));
const esAlta = t => RE_ALTA.test(limpiar(t));
const soloNumeros = t => String(t || '').replace(/\D/g, '');

const CONFIRMA_BAJA = 'Listo, ya no te enviaremos mensajes automáticos. Si quieres volver a recibirlos, responde ALTA. Si tienes una consulta, igual puedes escribirnos.';
const CONFIRMA_ALTA = 'Listo, volverás a recibir nuestros mensajes. Si quieres dejar de recibirlos, responde BAJA.';

module.exports = function crearBajas({ client }) {
  let listo = null;
  function preparar() {
    if (!listo) listo = client.query(`CREATE TABLE IF NOT EXISTS whatsapp_bajas (
      slug TEXT NOT NULL DEFAULT '', telefono TEXT NOT NULL, canal TEXT NOT NULL DEFAULT 'whatsapp', texto TEXT NOT NULL DEFAULT '',
      creado TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (slug, telefono))`).catch(e => { listo = null; throw e; });
    return listo;
  }
  async function registrar({ slug = '', telefono, canal = 'whatsapp', texto = '' }) {
    const tel = soloNumeros(telefono) || String(telefono || '').slice(0, 60);
    if (!tel) return false;
    await preparar();
    await client.query(`INSERT INTO whatsapp_bajas (slug, telefono, canal, texto) VALUES ($1, $2, $3, $4)
      ON CONFLICT (slug, telefono) DO UPDATE SET canal = EXCLUDED.canal, texto = EXCLUDED.texto, creado = NOW()`, [String(slug || ''), tel, canal, String(texto || '').slice(0, 200)]);
    return true;
  }
  async function quitar({ slug = '', telefono }) {
    const tel = soloNumeros(telefono) || String(telefono || '').slice(0, 60);
    if (!tel) return false;
    await preparar();
    return (await client.query('DELETE FROM whatsapp_bajas WHERE slug = $1 AND telefono = $2', [String(slug || ''), tel])).rowCount > 0;
  }
  // ¿Pidió BAJA? Devuelve la fecha o null. Se busca por los últimos 9 dígitos para que 51987654321 y 987654321 sean el mismo número.
  async function tiene(slug, telefono) {
    const tel = soloNumeros(telefono);
    if (!tel) return null;
    await preparar();
    const r = await client.query(`SELECT creado FROM whatsapp_bajas WHERE slug = $1 AND RIGHT(telefono, 9) = RIGHT($2, 9) LIMIT 1`, [String(slug || ''), tel]);
    return r.rows[0] ? r.rows[0].creado : null;
  }
  async function lista(slug, limite = 100) {
    await preparar();
    return (await client.query('SELECT telefono, canal, texto, creado FROM whatsapp_bajas WHERE slug = $1 ORDER BY creado DESC LIMIT $2', [String(slug || ''), limite])).rows;
  }
  // Mira un mensaje que llegó: si es BAJA o ALTA lo anota y devuelve qué contestar (o null si es un mensaje normal).
  async function procesar({ slug = '', telefono, texto, canal = 'whatsapp' }) {
    if (esBaja(texto)) { await registrar({ slug, telefono, canal, texto }); return { accion: 'baja', respuesta: CONFIRMA_BAJA }; }
    if (esAlta(texto)) { await quitar({ slug, telefono }); return { accion: 'alta', respuesta: CONFIRMA_ALTA }; }
    return null;
  }
  return { preparar, registrar, quitar, tiene, lista, procesar };
};
module.exports.esBaja = esBaja;
module.exports.esAlta = esAlta;
module.exports.CONFIRMA_BAJA = CONFIRMA_BAJA;
module.exports.CONFIRMA_ALTA = CONFIRMA_ALTA;
