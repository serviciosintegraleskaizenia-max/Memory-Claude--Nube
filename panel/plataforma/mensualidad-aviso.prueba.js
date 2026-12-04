// Revisión 4 dic: solo la MENSUALIDAD del sistema quita el aviso «Pago vencido» del panel del cliente, y solo los meses pagados sin huecos.
// Antes: pagar una «Campaña Meta mensual» o aprobar el voucher de un logo daba por pagada la mensualidad; y pagar noviembre con octubre
// pendiente daba por pagado octubre. Correr con la base oficina_prueba (la Oficina de prueba en 3301 ya creó las tablas).
const { Client } = require('pg');
const pasos = []; const ok = (n, c, x) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + n + (!c ? ' → ' + JSON.stringify(x).slice(0, 300) : ''));
(async () => {
  const client = new Client({ connectionString: 'postgres://postgres:prueba123@127.0.0.1/oficina_prueba' }); await client.connect();
  const ing = require('./ingresos')({ client, registrar: async () => {}, A: null });
  const limpiar = async () => {
    await client.query("DELETE FROM oficina_pagos WHERE empresa_id IN (SELECT id FROM empresas WHERE slug = 'men-prueba')");
    await client.query("DELETE FROM oficina_recurrentes WHERE empresa_id IN (SELECT id FROM empresas WHERE slug = 'men-prueba')");
    await client.query("DELETE FROM empresas WHERE slug = 'men-prueba'");
  };
  await limpiar();
  const emp = (await client.query("INSERT INTO empresas (slug, nombre, sin_panel, administracion) VALUES ('men-prueba', 'Mensualidad Prueba', TRUE, 'kaizen') RETURNING id")).rows[0].id;
  const cobro = async (concepto, vence, extra = {}) => (await client.query(`INSERT INTO oficina_pagos (empresa_id, concepto, monto, moneda, vence, auto_mes, recurrente_id, rec_mes, pagado_el)
    VALUES ($1, $2, 100, 'US$', $3, $4, $5, $6, $7) RETURNING *`, [emp, concepto, vence, extra.auto || null, extra.rec || null, extra.recMes || null, extra.pagado ? vence : null])).rows[0];
  const recurrente = async (concepto, esMen) => (await client.query(`INSERT INTO oficina_recurrentes (administracion, empresa_id, concepto, monto, desde, es_mensualidad)
    VALUES ('kaizen', $1, $2, 100, '2026-10', $3) RETURNING id`, [emp, concepto, esMen])).rows[0].id;

  // Octubre pendiente y noviembre pagado: no se da por pagado nada.
  const oct = await cobro('Mensualidad octubre', '2026-10-05', { auto: '2026-10' });
  await cobro('Mensualidad noviembre', '2026-11-05', { auto: '2026-11', pagado: true });
  ok('noviembre pagado con octubre pendiente → no marca ningún mes (octubre sigue debiendo)', await ing.mesPagadoSeguido(emp) === null, await ing.mesPagadoSeguido(emp));
  await client.query('UPDATE oficina_pagos SET pagado_el = vence WHERE id = $1', [oct.id]);
  ok('al pagar octubre → pagado hasta noviembre', await ing.mesPagadoSeguido(emp) === '2026-11', await ing.mesPagadoSeguido(emp));

  // Diciembre pendiente; se paga una «Campaña Meta» mensual (otro servicio) y un logo suelto.
  await cobro('Mensualidad diciembre', '2026-12-05', { auto: '2026-12' });
  const campRec = await recurrente('Campaña Meta mensual', false);
  const camp = await cobro('Campaña Meta mensual · diciembre', '2026-12-10', { rec: campRec, recMes: '2026-12', pagado: true });
  const logo = await cobro('Logo', '2026-12-12', { pagado: true });
  ok('pagar la Campaña Meta de diciembre NO paga la mensualidad', await ing.mesPagadoSeguido(emp) === '2026-11', await ing.mesPagadoSeguido(emp));
  ok('… ni cuenta como mensualidad', !(await ing.esMensualidad(camp)) && !(await ing.esMensualidad(logo)), null);
  ok('la mensualidad automática sí es mensualidad', await ing.esMensualidad(oct), null);

  // Mensualidad hecha en Ingresos → ingreso mensual marcado como mensualidad (caso Somos Viajes).
  await client.query("DELETE FROM oficina_pagos WHERE empresa_id = $1 AND auto_mes = '2026-12'", [emp]);
  const menRec = await recurrente('Panel de correo + Operaciones', true);
  const dic = await cobro('Panel de correo + Operaciones · diciembre', '2026-12-21', { rec: menRec, recMes: '2026-12' });
  ok('ingreso mensual marcado «mensualidad del sistema» → es mensualidad', await ing.esMensualidad(dic), null);
  ok('… pendiente: sigue pagado hasta noviembre', await ing.mesPagadoSeguido(emp) === '2026-11', await ing.mesPagadoSeguido(emp));
  await client.query('UPDATE oficina_pagos SET pagado_el = vence WHERE id = $1', [dic.id]);
  ok('… pagado: pagado hasta diciembre', await ing.mesPagadoSeguido(emp) === '2026-12', await ing.mesPagadoSeguido(emp));

  // Cobro suelto hecho a mano llamado «Mensualidad enero».
  const ene = await cobro('Mensualidad enero 2027', '2027-01-05', { pagado: true });
  ok('cobro suelto «Mensualidad enero» pagado → cuenta (mes de su fecha)', await ing.esMensualidad(ene) && await ing.mesPagadoSeguido(emp) === '2027-01', await ing.mesPagadoSeguido(emp));

  await limpiar(); await client.end();
  console.log(pasos.join('\n'));
  console.log(pasos.every(p => p.startsWith('OK')) ? 'TODO OK ' + pasos.length : 'HAY FALLAS');
  process.exit(pasos.every(p => p.startsWith('OK')) ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1); });
