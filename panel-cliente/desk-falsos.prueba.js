// Chatwoot falso (puerto 3398) y OpenRouter falso (puerto 3399) para probar Zentralia Desk.
const http = require('http');
const TOKEN = 'token-cw-prueba';
const ahora = () => Math.floor(Date.now() / 1000);
const conv = [
  { id: 11, inbox_id: 1, status: 'open', unread_count: 2, last_activity_at: ahora() - 60, labels: [], meta: { sender: { id: 501, name: 'Rosa Huamán', phone_number: '+51987654321', email: 'rosa@ejemplo.pe' }, assignee: null }, messages: [{ content: '¿Cuánto cuesta para 2 locales?' }] },
  { id: 12, inbox_id: 2, status: 'open', unread_count: 0, last_activity_at: ahora() - 3600, labels: ['humano'], meta: { sender: { id: 502, name: 'Valeria Torres' }, assignee: { id: 7, name: 'Agente Uno' } }, messages: [{ content: 'Gracias' }] },
  { id: 13, inbox_id: 3, status: 'resolved', unread_count: 0, last_activity_at: ahora() - 90000, labels: [], meta: { sender: { id: 503, name: 'Carlos Web' }, assignee: null }, messages: [{ content: 'Listo' }] }
];
const msgs = { 11: [{ id: 1, content: 'Hola, vi su anuncio', message_type: 0, created_at: ahora() - 600, sender: { name: 'Rosa' } }, { id: 2, content: '¡Hola Rosa!', message_type: 1, created_at: ahora() - 500, sender: { name: 'Christian', type: 'user' } }, { id: 3, content: '¿Cuánto cuesta para 2 locales?', message_type: 0, created_at: ahora() - 60, attachments: [{ file_type: 'image', data_url: 'http://127.0.0.1:3398/foto.png' }] }], 12: [{ id: 4, content: 'Gracias', message_type: 0, created_at: ahora() - 3600 }], 13: [] };
const enviados = []; let estado = {};
http.createServer((req, res) => {
  let cuerpo = []; req.on('data', c => cuerpo.push(c)); req.on('end', () => {
    const raw = Buffer.concat(cuerpo), url = req.url, j = (c, d) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
    if (url === '/__enviados') return j(200, { enviados, estado });
    if (req.headers.api_access_token !== TOKEN) return j(401, { error: 'Invalid token' });
    let m;
    if (url === '/api/v1/accounts/1/inboxes') return j(200, { payload: [{ id: 1, name: 'WhatsApp Kaizen', channel_type: 'Channel::Whatsapp' }, { id: 2, name: 'Instagram Kaizen', channel_type: 'Channel::FacebookPage', instagram_id: 'x' }, { id: 3, name: 'Web', channel_type: 'Channel::WebWidget' }] });
    if (url === '/api/v1/accounts/1/agents') return j(200, [{ id: 7, name: 'Agente Uno', available_name: 'Agente Uno', email: 'uno@kaizen.test' }, { id: 8, name: 'Agente Dos', email: 'dos@kaizen.test' }]);
    if ((m = url.match(/^\/api\/v1\/accounts\/1\/conversations\?status=(\w+).*page=(\d+)/))) return j(200, { data: { meta: {}, payload: m[2] === '1' ? conv.filter(c => c.status === m[1]) : [] } });
    if ((m = url.match(/^\/api\/v1\/accounts\/1\/conversations\/(\d+)\/messages$/)) && req.method === 'GET') return j(200, { meta: {}, payload: msgs[m[1]] || [] });
    if ((m = url.match(/^\/api\/v1\/accounts\/1\/conversations\/(\d+)\/messages$/)) && req.method === 'POST') { const tipo = req.headers['content-type'] || ''; const d = /json/.test(tipo) ? JSON.parse(raw) : { multipart: true, tam: raw.length, tieneArchivo: raw.includes('attachments[]') }; enviados.push({ conv: m[1], ...d }); (msgs[m[1]] = msgs[m[1]] || []).push({ id: 100 + enviados.length, content: d.content || '(adjunto)', message_type: 1, private: !!d.private, created_at: ahora(), sender: { name: 'Panel' } }); return j(200, { id: 100 + enviados.length }); }
    if ((m = url.match(/^\/api\/v1\/accounts\/1\/conversations\/(\d+)$/))) return j(200, conv.find(c => c.id === Number(m[1])));
    if ((m = url.match(/^\/api\/v1\/accounts\/1\/conversations\/(\d+)\/toggle_status$/))) { const d = JSON.parse(raw); const c = conv.find(x => x.id === Number(m[1])); c.status = d.status; estado['estado' + m[1]] = d.status; return j(200, {}); }
    if ((m = url.match(/^\/api\/v1\/accounts\/1\/conversations\/(\d+)\/assignments$/))) { const d = JSON.parse(raw); const c = conv.find(x => x.id === Number(m[1])); c.meta.assignee = d.assignee_id ? { id: d.assignee_id } : null; estado['asignado' + m[1]] = d.assignee_id; return j(200, {}); }
    if ((m = url.match(/^\/api\/v1\/accounts\/1\/conversations\/(\d+)\/labels$/))) { const c = conv.find(x => x.id === Number(m[1])); if (req.method === 'POST') { c.labels = JSON.parse(raw).labels; estado['etiquetas' + m[1]] = c.labels; } return j(200, { payload: c.labels }); }
    if (/update_last_seen/.test(url)) return j(200, {});
    if ((m = url.match(/^\/api\/v1\/accounts\/1\/contacts\/(\d+)$/))) { estado['contacto' + m[1]] = JSON.parse(raw); return j(200, {}); }
    if (/^\/api\/v2\/accounts\/1\/reports\/summary/.test(url)) return j(200, /type=agent/.test(url) ? { conversations_count: 9, avg_first_response_time: 180 } : { conversations_count: 42, avg_first_response_time: 240 });
    j(404, { error: 'no ' + url });
  });
}).listen(3398, '127.0.0.1');
http.createServer((req, res) => {
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    const d = JSON.parse(b || '{}'); res.writeHead(200, { 'Content-Type': 'application/json' });
    if (d.modalities) return res.end(JSON.stringify({ choices: [{ message: { content: '', images: [{ image_url: { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' } }] } }] }));
    const ult = d.messages[d.messages.length - 1].content, sis = d.messages[0].content;
    res.end(JSON.stringify({ choices: [{ message: { content: 'Respuesta de prueba a: ' + String(ult).slice(0, 60) + (sis.includes('Datos actuales del panel') ? ' [con datos]' : '') + (sis.includes('Documentos del negocio') ? ' [con docs: ' + (sis.match(/HORARIO-\w+/) || ['?'])[0] + ']' : '') + (/aviso de la mañana/.test(sis) ? ' [aviso]' : '') + (sis.includes('INSTRUCCIONES MAESTRAS') ? ' [maestro]' : '') + (sis.includes('Lo que la empresa le enseñó') ? ' [entrenamiento: ' + ((sis.match(/MEMORIA-\w+/) || ['?'])[0]) + ']' : '') }, finish_reason: 'stop' }] }));
  });
}).listen(3399, '127.0.0.1');
console.log('falsos listos');
