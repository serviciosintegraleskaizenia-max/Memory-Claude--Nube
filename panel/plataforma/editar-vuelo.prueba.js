// Editar datos de la reserva (3 dic): en interhotel y actividad no se exige el código de aeropuerto de 3 letras; «N/A» siempre vale.
// Correr con el panel de prueba (3301, base oficina_prueba, usuario prog / ClaveDePrueba123).
const { Client } = require('pg');
const B = 'http://127.0.0.1:3301';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
let cookie = '';
const pide = async (ruta, cuerpo) => { const r = await fetch(B + ruta, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return { code: r.status, d: await r.json().catch(() => ({})) }; };
(async () => {
  const db = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await db.connect();
  const msg = 'prueba-vuelo-' + Date.now();
  const ins = async (tipo, aeropuerto, vuelo) => (await db.query("INSERT INTO clasificacion (message_id, tipo_servicio, aeropuerto, vuelo, nombre_cliente) VALUES ($1, $2, $3, $4, 'Prueba') RETURNING id", [msg, tipo, aeropuerto, vuelo])).rows[0].id;
  const inter = await ins('INTERHOTEL', 'Riu Republica', ''), act = await ins('ACTIVIDAD', 'Saona', ''), llegada = await ins('IN', 'PUJ', 'B6 1817');
  await pide('/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
  let r = await pide('/api/reserva/editar-ia', { id: inter, general: {}, servicios: [{ id: inter, tipo_servicio: 'INTERHOTEL', aeropuerto: 'Riu Republica', vuelo: '' }, { id: act, tipo_servicio: 'ACTIVIDAD', aeropuerto: 'Saona', vuelo: '', hotel: 'Hotel nuevo' }] });
  ok('interhotel y actividad se guardan sin código de aeropuerto ni vuelo', r.code === 200, r.d);
  r = await pide('/api/reserva/editar-ia', { id: llegada, general: {}, servicios: [{ id: llegada, tipo_servicio: 'IN', aeropuerto: 'N/A', vuelo: 'N/A' }] });
  ok('llegada con N/A en vuelo y aeropuerto: se guarda', r.code === 200, r.d);
  r = await pide('/api/reserva/editar-ia', { id: llegada, general: {}, servicios: [{ id: llegada, tipo_servicio: 'IN', aeropuerto: 'Punta Cana', vuelo: 'B6 1817' }] });
  ok('llegada con aeropuerto mal escrito: avisa (código de 3 letras)', r.code === 400 && /3 letras/.test(r.d.error), r.d);
  r = await pide('/api/reserva/editar-ia', { id: llegada, general: {}, servicios: [{ id: llegada, tipo_servicio: 'IN', aeropuerto: 'puj', vuelo: 'B6 1817' }] });
  const fila = (await db.query('SELECT aeropuerto FROM clasificacion WHERE id = $1', [llegada])).rows[0];
  ok('llegada con código correcto: se guarda en mayúsculas', r.code === 200 && fila.aeropuerto === 'PUJ', [r.d, fila]);
  await db.query('DELETE FROM clasificacion WHERE message_id = $1', [msg]);
  await db.end();
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.message); });
