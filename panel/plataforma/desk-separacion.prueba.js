// Separación de empresas en Zentralia Desk (3 dic): misma dirección para todas; cada usuario ve solo su empresa.
// Correr con la Oficina de prueba (3301, usuario prog) y el panel del cliente (3120) con dos cuentas con Desk: «kaizen» y «constructora-prueba».
const O = 'http://127.0.0.1:3301', P = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
function sesion(base) {
  const cookies = {};
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(base + ruta, { method: metodo, redirect: 'manual', headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    let d = {}; try { d = await r.json(); } catch (e) {}
    return { code: r.status, d };
  };
}
(async () => {
  const of = sesion(O);
  await of('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  const entrar = async slug => { const r = await of('POST', '/api/central/panel-cliente/desk-entrar', { slug }); const s = sesion(P); await s('GET', r.d.url.replace(/^https:\/\/[^/]+/, '')); return s; };
  const A = await entrar('kaizen'), B = await entrar('constructora-prueba');
  const ya = (await A('GET', '/api/desk/yo')).d, yb = (await B('GET', '/api/desk/yo')).d;
  ok('dos empresas por la misma dirección: cada una en la suya', ya.empresa.usuario === 'kaizen' && yb.empresa.usuario === 'constructora-prueba', [ya.empresa, yb.empresa]);
  const marca = 'Cliente-solo-de-Kaizen-' + Date.now();
  let r = await A('PUT', '/api/desk/datos/clientes/sep-' + Date.now(), { n: marca, tel: '', mail: '', etapa: 0 });
  ok('Kaizen guarda un cliente', r.code === 200, r.d);
  const da = JSON.stringify((await A('GET', '/api/desk/datos')).d), db = JSON.stringify((await B('GET', '/api/desk/datos')).d);
  ok('Kaizen ve su cliente', da.includes(marca), 'no lo ve');
  ok('la otra empresa NO lo ve', !db.includes(marca), 'lo ve');
  const ua = JSON.stringify((await A('GET', '/api/desk/usuarios')).d), ub = JSON.stringify((await B('GET', '/api/desk/usuarios')).d);
  ok('cada empresa ve solo a su equipo', ua !== ub && !ub.includes('"kaizen.') , { ub: ub.slice(0, 200) });
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.message); });
