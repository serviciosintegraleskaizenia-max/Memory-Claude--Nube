// ⚙️ Ajustes del Desk (4 dic): permiso especial por usuario (Oficina), guardar empresa / país, redes en la pantalla de entrada y tipo de cambio del día.
// Correr con la Oficina de prueba (3301) y el panel del cliente (3120) arrancado con PANEL_CLIENTE_TASAS_URL=http://127.0.0.1:3393/latest/USD
const http = require('http');
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301', D = 'http://127.0.0.1:3120';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const cliente = base => { const cookies = {}; return async (m, ruta, cuerpo) => {
  const r = await fetch(base + ruta, { method: m, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); }
  return { code: r.status, d: await r.json().catch(() => ({})) }; }; };
const conHost = (ruta, host) => new Promise(ok2 => { http.get({ host: '127.0.0.1', port: 3120, path: ruta, headers: { host } }, r => { let t = ''; r.on('data', c => t += c); r.on('end', () => ok2(JSON.parse(t || '{}'))); }); });
let llamadas = 0;
const tasas = http.createServer((req, res) => { llamadas++; res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ result: 'success', base_code: 'USD', time_last_update_unix: 1764806401, rates: { USD: 1, PEN: 3.3712, DOP: 63.1, EUR: 0.86 } })); });
(async () => {
  await new Promise(r => tasas.listen(3393, '127.0.0.1', r));
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const c = (await pc.query("SELECT id, desk_dominio FROM cuentas WHERE usuario = 'kaizen'")).rows[0];
  const antesEmp = (await pc.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [c.id])).rows[0];
  const antesPais = (await pc.query("SELECT datos FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'pais'", [c.id])).rows[0];
  const limpiar = async () => {
    await pc.query("DELETE FROM desk_sesiones WHERE usuario_id IN (SELECT id FROM desk_usuarios WHERE usuario = 'ajustes.prueba')");
    await pc.query("DELETE FROM desk_usuarios WHERE usuario = 'ajustes.prueba'");
  };
  await limpiar(); await pc.query('DELETE FROM desk_tasas');
  try {
    const O1 = cliente(O);
    await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    let r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', accion: 'crear', nombre: 'Ajustes Prueba', nuevo_usuario: 'ajustes.prueba', cargo: 'Asistente', rol: 'personal', clave: 'ClaveAjustes123' });
    const id = r.d.id;
    r = await O1('GET', '/api/central/panel-cliente/desk-usuarios?slug=kaizen');
    ok('Oficina lista el permiso «⚙️ Ajustes» (un asistente no lo tiene)', ((r.d.usuarios || []).find(x => x.id === id) || {}).puede_ajustes === false, r.d.usuarios && r.d.usuarios.map(x => [x.usuario, x.puede_ajustes]));
    const T = cliente(D);
    await T('POST', '/api/login', { usuario: 'ajustes.prueba', clave: 'ClaveAjustes123' });
    r = await T('GET', '/api/desk/yo');
    ok('… en su Desk no ve Ajustes', r.code === 200 && r.d.ajustes === false, r.d.ajustes);
    r = await T('PUT', '/api/desk/datos/config/empresa', { valor: { nombre: 'Hackeo' } });
    ok('… y no puede cambiar los datos de la empresa', r.code === 403, r);
    r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id, accion: 'ajustes', ajustes: true });
    ok('Oficina le da el permiso', r.code === 200, r.d);
    r = await T('GET', '/api/desk/yo');
    ok('… ahora ve Ajustes', r.d.ajustes === true, r.d.ajustes);
    const emp = { ...(antesEmp ? antesEmp.datos.valor : {}), nombre: 'Kaizen Consulting IA', docNombre: 'RUC', ruc: '20600000001', direccion: 'Av. Ejemplo 123, Lima', moneda: 'S/', monedaIso: 'PEN', verTasa: true, zona: 'America/Lima', hora12: true,
      redes: { instagram: 'https://instagram.com/kaizen', whatsapp: 'https://wa.me/51900000000', malo: 'javascript:alert(1)', web: 'http://inseguro.com' } };
    r = await T('PUT', '/api/desk/datos/config/empresa', { valor: emp });
    ok('… y guarda empresa, redes, moneda, zona y hora', r.code === 200, r);
    r = await T('PUT', '/api/desk/datos/config/pais', { valor: { codigo: 'PE' } });
    ok('… y el país', r.code === 200, r);
    r = await O1('POST', '/api/central/panel-cliente/desk-usuario', { slug: 'kaizen', id, accion: 'ajustes', ajustes: false });
    r = await T('PUT', '/api/desk/datos/config/empresa', { valor: emp });
    ok('quitarle el permiso lo bloquea otra vez', r.code === 403, r.code);
    // Pantalla de entrada por la dirección de la empresa: solo enlaces https
    const dom = c.desk_dominio || 'kaizen-prueba.kaizenia.app';
    if (!c.desk_dominio) await pc.query('UPDATE cuentas SET desk_dominio = $2 WHERE id = $1', [c.id, dom]);
    const m = await conHost('/api/marca', dom);
    ok('la entrada muestra las redes (solo enlaces https; nada raro)', m.existe && m.redes.instagram === 'https://instagram.com/kaizen' && m.redes.whatsapp && !m.redes.malo && !m.redes.web, m.redes);
    if (!c.desk_dominio) await pc.query("UPDATE cuentas SET desk_dominio = '' WHERE id = $1", [c.id]);
    // Tipo de cambio del día
    r = await T('GET', '/api/desk/tasa?a=PEN');
    ok('tipo de cambio: 1 US$ = S/ 3.3712, con fecha y fuente', r.code === 200 && r.d.tasa === 3.3712 && r.d.fecha && /ExchangeRate/.test(r.d.fuente), r.d);
    const n1 = llamadas;
    r = await T('GET', '/api/desk/tasa?a=DOP');
    ok('… otra moneda no vuelve a pedir a internet (una vez al día)', r.d.tasa === 63.1 && llamadas === n1, { llamadas, n1 });
    r = await T('GET', '/api/desk/tasa?a=XYZ');
    ok('… moneda sin tasa: lo dice', r.code === 404, r.code);
    r = await T('GET', '/api/desk/tasa?a=soles');
    ok('… código mal escrito: lo dice', r.code === 400, r.code);
  } finally {
    await limpiar();
    if (antesEmp) await pc.query("UPDATE desk_datos SET datos = $2 WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [c.id, antesEmp.datos]);
    else await pc.query("DELETE FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'empresa'", [c.id]);
    if (antesPais) await pc.query("UPDATE desk_datos SET datos = $2 WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'pais'", [c.id, antesPais.datos]);
    else await pc.query("DELETE FROM desk_datos WHERE cuenta_id = $1 AND coleccion = 'config' AND id = 'pais'", [c.id]);
    await pc.end(); tasas.close();
  }
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
