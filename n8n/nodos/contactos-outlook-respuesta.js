// Nodo «Respuesta al panel» del flujo «Contactos de Outlook».
// Junta los contactos guardados del buzón y las direcciones a las que se escribió (Elementos enviados).
const pedido = $('Pedido del panel').first().json.body || {};
const c = $('Microsoft 365: contactos').first().json;
const e = $input.first().json;
const avisos = [];
const detalle = x => typeof x.error === 'string' ? x.error : (x.error && (x.error.message || JSON.stringify(x.error))) || 'error';

const contactos = [];
if (c.error) {
  avisos.push('Contactos: ' + detalle(c) + ' (si dice 403 o Access denied, a la credencial de Microsoft le falta el permiso Contacts.Read o Contacts.Read.Shared)');
} else {
  for (const x of c.value || []) {
    for (const m of x.emailAddresses || []) {
      if (m && m.address) contactos.push({ correo: m.address, nombre: x.displayName || m.name || '', empresa: x.companyName || '' });
    }
  }
  if (c['@odata.nextLink']) avisos.push('El buzón tiene más de 999 contactos: se trajeron los primeros 999.');
}

const vistos = new Map();
if (e.error) {
  avisos.push('Enviados: ' + detalle(e));
} else {
  for (const msg of e.value || []) {
    for (const k of ['toRecipients', 'ccRecipients', 'bccRecipients']) {
      for (const r of msg[k] || []) {
        const a = (r && r.emailAddress) || {};
        if (!a.address) continue;
        const clave = a.address.toLowerCase();
        if (!vistos.has(clave)) vistos.set(clave, { correo: a.address, nombre: a.name && a.name.toLowerCase() !== clave ? a.name : '' });
      }
    }
  }
}

if (c.error && e.error) return [{ json: { ok: false, error: avisos.join(' · ') } }];
return [{ json: { ok: true, v: 1, buzon: pedido.buzon || '', contactos, enviados: [...vistos.values()], avisos } }];
