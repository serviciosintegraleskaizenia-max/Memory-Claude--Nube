// Entrenamiento de Oficina → Desk (4 dic): lo que Somos Viajes tiene en 🧠 Conocimiento (documentos publicados, instrucciones del
// asistente y respuestas aprobadas) pasa a «Entrenamiento» de su Desk. Correr con la Oficina de prueba (3301) y el panel del cliente (3120).
const { Client } = require('pg');
const O = 'http://127.0.0.1:3301';
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
const espera = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const of = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await of.connect();
  const pc = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/desk_prueba' }); await pc.connect();
  const cid = (await pc.query("SELECT id FROM cuentas WHERE usuario = 'kaizen'")).rows[0].id;
  const ajAntes = (await of.query('SELECT conocimiento_ajustes FROM empresas WHERE id = 42')).rows[0].conocimiento_ajustes;
  const baseAntes = (await pc.query('SELECT prompt_base FROM ajustes WHERE cuenta_id = $1', [cid])).rows[0].prompt_base;
  const empAntes = (await of.query('SELECT base_datos, sin_panel FROM empresas WHERE id = 42')).rows[0];
  const limpiar = async () => {
    await of.query("DELETE FROM conocimiento_archivos WHERE empresa_id = 42 AND nombre LIKE 'Prueba importar%'");
    await of.query("DELETE FROM conocimiento_ejemplos WHERE empresa_id = 42 AND cliente LIKE 'Prueba importar%'");
    await pc.query("DELETE FROM archivos_entrenamiento WHERE cuenta_id = $1 AND nombre LIKE '[Oficina] %'", [cid]);
    await pc.query("DELETE FROM ia_memoria WHERE cuenta_id = $1 AND pregunta LIKE 'Prueba importar%'", [cid]);
    await of.query("DELETE FROM reglas_entrenamiento WHERE texto LIKE 'Prueba importar%'");
  };
  await limpiar();
  try {
    await of.query(`INSERT INTO conocimiento_archivos (empresa_id, nombre, tipo, estado, carpeta, documentos) VALUES
      (42, 'Prueba importar Tarifario Punta Cana', 'tarifario', 'publicado', 'chatbot', $1),
      (42, 'Prueba importar borrador', 'nota', 'borrador', 'chatbot', $2)`,
      [JSON.stringify([{ titulo: 'Traslados Punta Cana', lineas: ['PUJ → Bávaro: US$ 45 por vehículo', 'PUJ → Uvero Alto: US$ 60'] }]), JSON.stringify([{ titulo: 'No va', lineas: ['secreto'] }])]);
    await of.query("INSERT INTO conocimiento_ejemplos (empresa_id, cliente, ideal, estado) VALUES (42, 'Prueba importar: ¿cuánto cuesta a Bávaro?', 'El traslado privado a Bávaro cuesta US$ 45 por vehículo.', 'aprobado')");
    await of.query("UPDATE empresas SET conocimiento_ajustes = jsonb_set(COALESCE(conocimiento_ajustes, '{}'::jsonb), '{instrucciones}', to_jsonb('Eres el asesor de Somos Viajes (prueba importar).'::text)) WHERE id = 42");
    await pc.query("UPDATE ajustes SET prompt_base = '' WHERE cuenta_id = $1", [cid]);
    // El panel de correo de la empresa (aquí la misma base de prueba) tiene reglas que el equipo le enseñó al asistente.
    await of.query("UPDATE empresas SET base_datos = current_database(), sin_panel = FALSE WHERE id = 42");
    await of.query("INSERT INTO reglas_entrenamiento (texto, estado) VALUES ('Prueba importar regla: el check-in es a las 15:00', 'aprobada')");
    const cookies = {};
    const O1 = async (m, ruta, cuerpo) => { const r = await fetch(O + ruta, { method: m, headers: { cookie: Object.entries(cookies).map(([k, v]) => k + '=' + v).join('; '), ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
      for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'); const i = kv.indexOf('='); cookies[kv.slice(0, i)] = kv.slice(i + 1); } return { code: r.status, d: await r.json().catch(() => ({})) }; };
    await O1('POST', '/api/login', { usuario: 'prog', password: 'ClaveDePrueba123' });
    let r = await O1('POST', '/api/central/panel-cliente/desk-ia-importar', { slug: 'kaizen' });
    ok('pasar el entrenamiento de Oficina al Desk', r.code === 200 && r.d.archivos >= 1 && r.d.memoria === 1 && r.d.instrucciones === 'puestas', r.d);
    await espera(500);
    const docs = (await pc.query("SELECT nombre, estado, texto FROM archivos_entrenamiento WHERE cuenta_id = $1 AND nombre LIKE '[Oficina] %Prueba importar%'", [cid])).rows;
    const pub = docs.find(d => /Tarifario/.test(d.nombre));
    ok('… el documento publicado queda leído en el Desk', pub && pub.estado === 'leido' && /Bávaro: US\$ 45/.test(pub.texto), docs);
    const reg = (await pc.query("SELECT texto FROM archivos_entrenamiento WHERE cuenta_id = $1 AND nombre LIKE '[Oficina] Reglas aprobadas%'", [cid])).rows[0];
    ok('… las reglas del panel de correo también pasan', reg && /check-in es a las 15:00/.test(reg.texto), reg);
    ok('… el borrador también se pasa', docs.some(d => /borrador/.test(d.nombre)), docs.map(d => d.nombre));
    const mem = (await pc.query("SELECT respuesta FROM ia_memoria WHERE cuenta_id = $1 AND pregunta LIKE 'Prueba importar%'", [cid])).rows;
    ok('… la respuesta aprobada queda en la memoria', mem.length === 1 && /US\$ 45/.test(mem[0].respuesta), mem);
    const base = (await pc.query('SELECT prompt_base FROM ajustes WHERE cuenta_id = $1', [cid])).rows[0].prompt_base;
    ok('… las instrucciones quedan como base (estaba vacía)', /asesor de Somos Viajes/.test(base), base.slice(0, 80));
    r = await O1('POST', '/api/central/panel-cliente/desk-ia-importar', { slug: 'kaizen' });
    const docs2 = (await pc.query("SELECT count(*)::int AS n FROM archivos_entrenamiento WHERE cuenta_id = $1 AND nombre LIKE '[Oficina] %Prueba importar%'", [cid])).rows[0].n;
    ok('volver a pasarlo no duplica', r.code === 200 && docs2 === 2 && r.d.reglas_correo >= 1 && r.d.memoria === 0 && r.d.instrucciones === 'ya estaban', { docs2, d: r.d });
  } finally {
    await limpiar();
    await of.query('UPDATE empresas SET conocimiento_ajustes = $1, base_datos = $2, sin_panel = $3 WHERE id = 42', [ajAntes || {}, empAntes.base_datos, empAntes.sin_panel]);
    await pc.query('UPDATE ajustes SET prompt_base = $2 WHERE cuenta_id = $1', [cid, baseAntes]);
    await of.end(); await pc.end();
  }
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(0);
})().catch(e => { console.log(pasos.join('\n')); console.error('ERROR', e.stack); process.exit(1); });
