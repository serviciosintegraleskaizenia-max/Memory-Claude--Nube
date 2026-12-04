// Permiso especial «🧠 Entrenamiento» por usuario del Desk (4 dic): Kaizen lo enciende en Oficina → Usuarios y accesos.
// Un usuario que no es gerente (ej. el fundador de PEX con otro rol) pasa a ver IA del negocio → Entrenamiento.
// Correr con la Oficina de prueba (3301) y el panel del cliente (3120).
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301', D = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const cliente = base => {
  const cookies = {};
  return async (m, ruta, cuerpo) => {
    const r = await fetch(base + ruta, { method: m, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    return { code: r.status, d: await r.json().catch(() => ({})) };
  };
};
(async () => {
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const O1 = cliente(O);
  try {
    await pc.query("DELETE FROM desk_usuarios WHERE usuario = 'fundador.prueba'");
    await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    let r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', accion: 'crear', nombre: 'Fundador Prueba', nuevo_usuario: 'fundador.prueba', cargo: 'Fundador', rol: 'personal', clave: 'ClaveFundador123' });
    ok('crear un usuario del Desk que no es gerente', r.code === 200 && r.d.id, r.d);
    const id = r.d.id;
    r = await O1('GET', '/api/central/panel-cliente/desk-usuarios?slug=kaizen');
    const fila = (r.d.usuarios || []).find(x => x.id === id);
    ok('Oficina lo lista sin el permiso (no es gerente)', fila && fila.puede_entrenar === false, fila || r.d);
    const T = cliente(D);
    r = await T('POST', '/api/login', { usuario: 'fundador.prueba', clave: 'ClaveFundador123' });
    ok('el usuario entra al Desk', r.code === 200, r.d);
    r = await T('GET', '/api/desk/yo');
    ok('… sin permiso no ve Entrenamiento', r.code === 200 && r.d.clasico === false, r.d.clasico);
    r = await T('GET', '/api/prueba/conversaciones');
    ok('… y el chat de prueba le dice que no', r.code !== 200, r.code);
    r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id, accion: 'entrenar', entrenar: true });
    ok('Oficina le enciende «🧠 Entrenamiento»', r.code === 200, r.d);
    r = await T('GET', '/api/desk/yo');
    ok('… ahora ve Entrenamiento', r.code === 200 && r.d.clasico === true, r.d.clasico);
    r = await T('GET', '/api/prueba/conversaciones');
    ok('… y entra al chat de prueba, documentos y memoria', r.code === 200, r);
    const pr = await T('GET', '/api/prompt'), ar = await T('GET', '/api/archivos'), me = await T('GET', '/api/memoria');
    ok('… ve su propio prompt, sus documentos y su memoria', pr.code === 200 && ar.code === 200 && me.code === 200, [pr.code, ar.code, me.code]);
    const guardar = await T('POST', '/api/prompt', { prompt: pr.d.prompt || '', bienvenida: pr.d.bienvenida || '' });
    ok('… y puede guardar el prompt', guardar.code === 200, guardar);
    const rec = await T('GET', '/api/recibos'), cl = await T('POST', '/api/clave', { actual: 'x', nueva: 'y' });
    ok('… pero no entra a recibos ni a la clave de la cuenta', rec.code === 401 && cl.code === 401, [rec.code, cl.code]);
    r = await O1('GET', '/api/central/panel-cliente/desk-usuarios?slug=kaizen');
    ok('Oficina lo muestra con el permiso', ((r.d.usuarios || []).find(x => x.id === id) || {}).puede_entrenar === true, r.d);
    r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id, accion: 'entrenar', entrenar: false });
    const yo = await T('GET', '/api/desk/yo');
    ok('apagarlo se lo quita otra vez', r.code === 200 && yo.d.clasico === false, yo.d.clasico);
    const dueno = (await pc.query("SELECT id FROM desk_usuarios WHERE es_dueno AND cuenta_id = (SELECT id FROM cuentas WHERE usuario = 'kaizen')")).rows[0];
    r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id: dueno.id, accion: 'entrenar', entrenar: false });
    ok('al principal no se le quita (siempre lo tiene)', r.code === 400, r.d);
    // Un gerente (como Andrés en PEX) lo tiene sin marcar nada, y sigue igual que antes.
    r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', accion: 'crear', nombre: 'Gerente Prueba', nuevo_usuario: 'gerente.prueba', cargo: 'Gerente', rol: 'gerente', clave: 'ClaveGerente123' });
    const G = cliente(D);
    await G('POST', '/api/login', { usuario: 'gerente.prueba', clave: 'ClaveGerente123' });
    const gy = await G('GET', '/api/desk/yo'), gp = await G('GET', '/api/prompt');
    ok('un gerente ve Entrenamiento y su prompt sin marcar nada', gy.d.clasico === true && gp.code === 200, [gy.d.clasico, gp.code]);
  } finally {
    await pc.query("DELETE FROM desk_sesiones WHERE usuario_id IN (SELECT id FROM desk_usuarios WHERE usuario IN ('fundador.prueba', 'gerente.prueba'))");
    await pc.query("DELETE FROM desk_usuarios WHERE usuario IN ('fundador.prueba', 'gerente.prueba')");
    await pc.end();
  }
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
