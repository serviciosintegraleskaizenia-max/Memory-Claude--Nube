// Nodo «Respuesta al panel» del flujo «Enviar correo» · versión 2 (1 dic). Microsoft responde vacío cuando el envío salió bien.
// v: 2 le dice al panel que este flujo ya sabe de CC, CCO, Responder a todos y Reenviar.
const r = $input.first().json || {};
if (r.error) {
  const detalle = typeof r.error === 'string' ? r.error : (r.error.message || JSON.stringify(r.error));
  return [{ json: { ok: false, v: 2, error: 'Microsoft 365 no envió el correo: ' + detalle } }];
}
return [{ json: { ok: true, v: 2 } }];
