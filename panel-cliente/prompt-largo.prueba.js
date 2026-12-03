// Prompt largo (3 dic): «Tus ajustes» ya no se corta a 12 mil caracteres. Correr con el panel de prueba (3120) y la cuenta «kaizen».
const B = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 200) : ''));
let cookie = '';
const pide = async (metodo, ruta, cuerpo) => { const r = await fetch(B + ruta, { method: metodo, headers: { cookie, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); const sc = r.headers.getSetCookie().find(x => x.startsWith('pc_sesion=')); if (sc) cookie = sc.split(';')[0]; return { code: r.status, d: await r.json().catch(() => ({})) }; };
(async () => {
  await pide('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
  const largo = ('1. IDENTIDAD, ROL Y RESPONSABILIDAD. Eres la asistente comercial de PEX Solutions. ').repeat(600); // ~50 mil
  let r = await pide('POST', '/api/prompt', { prompt: largo + 'FIN-DEL-PROMPT', bienvenida: '¡Bienvenido! '.repeat(60) });
  ok('guarda un prompt de ' + (largo.length + 14).toLocaleString('es') + ' caracteres', r.code === 200, r.d);
  r = await pide('GET', '/api/prompt');
  ok('vuelve completo (no se corta)', r.d.prompt.length === (largo + 'FIN-DEL-PROMPT').trim().length && r.d.prompt.endsWith('FIN-DEL-PROMPT'), r.d.prompt.length);
  ok('bienvenida larga completa', r.d.bienvenida.length > 500, r.d.bienvenida.length);
  r = await pide('POST', '/api/prompt', { prompt: 'x'.repeat(200001) });
  ok('si pasa de 200 mil avisa (no corta a escondidas)', r.code === 400 && /200/.test(r.d.error), r.d);
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})();
