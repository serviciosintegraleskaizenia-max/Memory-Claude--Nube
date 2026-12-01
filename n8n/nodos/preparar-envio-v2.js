// Nodo «Preparar envío» del flujo «Enviar correo» · versión 2 (1 dic): Responder, Responder a todos y Reenviar,
// con Para, CC y CCO de varias direcciones. Si el panel no manda direcciones, responde solo al remitente (como antes).
const p = $json.body || {};
const html = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/\r?\n/g, '<br>');
const adjuntos = (p.adjuntos || []).map(a => ({
  '@odata.type': '#microsoft.graph.fileAttachment',
  name: a.nombre,
  contentBytes: a.datos
}));
const quien = lista => (Array.isArray(lista) ? lista : []).filter(Boolean).map(x => ({ emailAddress: { address: String(x) } }));
const base = 'https://graph.microsoft.com/v1.0/users/' + p.buzon;
const mensaje = { attachments: adjuntos };
if (quien(p.para).length) mensaje.toRecipients = quien(p.para);
if (quien(p.cc).length) mensaje.ccRecipients = quien(p.cc);
if (quien(p.cco).length) mensaje.bccRecipients = quien(p.cco);

if (p.accion === 'responder') {
  // Dentro de la misma conversación, con el correo original citado debajo; queda en Elementos enviados.
  return [{ json: {
    url: base + '/messages/' + encodeURIComponent(p.message_id) + '/reply',
    cuerpo: { comment: html(p.texto), message: mensaje }
  } }];
}

if (p.accion === 'reenviar') {
  // Reenvío: Microsoft agrega el correo original y sus adjuntos.
  return [{ json: {
    url: base + '/messages/' + encodeURIComponent(p.message_id) + '/forward',
    cuerpo: { comment: html(p.texto), message: mensaje }
  } }];
}

return [{ json: {
  url: base + '/sendMail',
  cuerpo: {
    message: {
      subject: p.asunto || '',
      body: { contentType: 'HTML', content: html(p.texto) },
      toRecipients: quien(p.para).length ? quien(p.para) : [{ emailAddress: { address: p.para } }],
      ...(quien(p.cc).length ? { ccRecipients: quien(p.cc) } : {}),
      ...(quien(p.cco).length ? { bccRecipients: quien(p.cco) } : {}),
      attachments: adjuntos
    },
    saveToSentItems: true
  }
} }];
