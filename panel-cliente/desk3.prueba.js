// PEX (3 dic): prompt maestro + entrenamiento clásico en la IA del Desk, y respaldo/restauración del entrenamiento.
// Correr con el panel de prueba en 3120 (desk.prueba.js antes) y la variable S apuntando a una carpeta temporal.
const { Client } = require('pg');
const B = 'http://127.0.0.1:3120', INT = 'clave-interna-de-prueba-123';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
let cookies = {};
const D = async (metodo, ruta, cuerpo) => { const r = await fetch(B + ruta, { method: metodo, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined, redirect: 'manual' }); for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const [k, v] = kv.split('='); cookies[k] = v; } return { code: r.status, d: await r.json().catch(() => ({})) }; };
const interno = async (ruta, cuerpo) => { const r = await fetch(B + ruta, { method: cuerpo ? 'POST' : 'GET', headers: { 'x-clave-interna': INT, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); return { code: r.status, d: await r.json() }; };
(async () => {
  const db = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await db.connect();
  const c = (await db.query("SELECT id FROM cuentas WHERE usuario = 'kaizen'")).rows[0];
  await db.query("DELETE FROM ia_memoria WHERE cuenta_id = $1 AND pregunta = 'precio del m2'", [c.id]);
  await db.query("INSERT INTO ia_memoria (cuenta_id, tipo, pregunta, respuesta) VALUES ($1, 'correccion', 'precio del m2', 'MEMORIA-PEX: el m2 de muro cuesta S/ 85')", [c.id]);
  let r = await interno('/api/interno/configurar', { usuario: 'kaizen', ia: { prompt_maestro: 'Eres el asistente de PEX Solutions.' } });
  ok('guardar prompt maestro por el puente', r.code === 200 && r.d.estado.prompt_maestro === 'Eres el asistente de PEX Solutions.', r.d);
  await D('POST', '/api/login', { usuario: 'kaizen', clave: 'ClaveKaizen123' });
  r = await D('POST', '/api/desk/ia', { parte: 'ventas', pregunta: '¿Cuánto cuesta el m2 de muro?' });
  ok('la IA del Desk usa el prompt maestro y el entrenamiento clásico', r.code === 200 && /\[maestro\]/.test(r.d.texto) && /MEMORIA-PEX/.test(r.d.texto), r.d);
  // Respaldo del entrenamiento
  const { execFileSync } = require('child_process');
  const salida = execFileSync('node', ['crear-cliente.js', 'respaldo-ia', '--usuario', 'kaizen', '--archivo', process.env.S + '/respaldo-ia-prueba.json'], { cwd: '/home/user/Memory-Claude--Nube/panel-cliente', env: { ...process.env, PANEL_CLIENTE_DB: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba', PANEL_CLIENTE_SIN_TAREAS: '1' } }).toString();
  const resp = JSON.parse(require('fs').readFileSync(process.env.S + '/respaldo-ia-prueba.json', 'utf8'));
  ok('respaldo-ia guarda instrucciones, memoria y documentos', /Respaldo listo/.test(salida) && resp.ajustes.prompt_maestro && resp.memoria.some(m => /MEMORIA-PEX/.test(m.respuesta)), salida);
  await db.query("DELETE FROM ia_memoria WHERE cuenta_id = $1 AND pregunta = 'precio del m2'", [c.id]);
  const s2 = execFileSync('node', ['crear-cliente.js', 'restaurar-ia', '--usuario', 'kaizen', '--archivo', process.env.S + '/respaldo-ia-prueba.json'], { cwd: '/home/user/Memory-Claude--Nube/panel-cliente', env: { ...process.env, PANEL_CLIENTE_DB: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba', PANEL_CLIENTE_SIN_TAREAS: '1' } }).toString();
  const vuelve = (await db.query("SELECT 1 FROM ia_memoria WHERE cuenta_id = $1 AND pregunta = 'precio del m2'", [c.id])).rowCount;
  ok('restaurar-ia devuelve lo borrado sin duplicar', vuelve === 1 && /Restaurado/.test(s2), s2);
  await interno('/api/interno/configurar', { usuario: 'kaizen', ia: { prompt_maestro: '' } });
  await db.end();
  console.log(pasos.join('\n'));
})().catch(e => { console.log(pasos.join('\n')); console.error(e.message); });
