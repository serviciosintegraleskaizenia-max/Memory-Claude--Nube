// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Herramienta del dueño para cuentas del panel del cliente. Solo el dueño la usa.
// Ejemplos:
//   node crear-cliente.js crear --usuario pexsolutions --clave "CLAVE-SEGURA" --nombre "PEX Solution"
//   node crear-cliente.js suspender --usuario pexsolutions --motivo "Pago de noviembre pendiente"
//   node crear-cliente.js activar --usuario pexsolutions
//   node crear-cliente.js clave --usuario pexsolutions --clave "NUEVA-CLAVE"
//   node crear-cliente.js listar
//   node crear-cliente.js plantillas --usuario pexsolutions   (carga plantillas-pex.json, reemplaza las de esa cuenta)
//   node crear-cliente.js respaldo-ia --usuario pexsolutions  (guarda en un archivo todo lo que se le enseñó a la IA: instrucciones, documentos y memoria)
//   node crear-cliente.js restaurar-ia --usuario pexsolutions --archivo respaldo-ia-pexsolutions-AAAA-MM-DD.json  (lo vuelve a cargar si se perdiera)
const { pool, prepararBase, hashClave } = require('./servidor');

function opciones(argv) {
  const o = {}; for (let i = 0; i < argv.length; i++) { if (argv[i].startsWith('--')) { o[argv[i].slice(2)] = argv[i + 1] || ''; i++; } }
  return o;
}
(async () => {
  const [orden, ...resto] = process.argv.slice(2);
  const o = opciones(resto);
  const usuario = String(o.usuario || '').trim().toLowerCase();
  await prepararBase();
  try {
    if (orden === 'listar') {
      const r = await pool.query('SELECT usuario, nombre_empresa, activa, suspendida, motivo_suspension FROM cuentas ORDER BY usuario');
      console.table(r.rows);
    } else if (orden === 'crear') {
      if (!usuario || !o.clave || o.clave.length < 8) throw new Error('Falta --usuario o --clave (mínimo 8 caracteres).');
      const r = await pool.query('INSERT INTO cuentas (usuario, nombre_empresa, clave_hash) VALUES ($1, $2, $3) RETURNING id', [usuario, o.nombre || usuario, hashClave(o.clave)]);
      await pool.query('INSERT INTO ajustes (cuenta_id) VALUES ($1) ON CONFLICT DO NOTHING', [r.rows[0].id]);
      console.log('Cuenta creada:', usuario);
    } else if (orden === 'suspender') {
      await pool.query('UPDATE cuentas SET suspendida = TRUE, estado = \'suspendida\', motivo_suspension = $2 WHERE usuario = $1', [usuario, o.motivo || 'Tu cuenta está suspendida. Comunícate con Kaizen.']);
      await pool.query('DELETE FROM sesiones WHERE cuenta_id IN (SELECT id FROM cuentas WHERE usuario = $1)', [usuario]);
      console.log('Cuenta suspendida:', usuario);
    } else if (orden === 'activar') {
      await pool.query('UPDATE cuentas SET suspendida = FALSE, estado = \'activa\', motivo_suspension = \'\' WHERE usuario = $1', [usuario]);
      console.log('Cuenta activa:', usuario);
    } else if (orden === 'clave') {
      if (!o.clave || o.clave.length < 8) throw new Error('La clave debe tener al menos 8 caracteres.');
      await pool.query('UPDATE cuentas SET clave_hash = $2 WHERE usuario = $1', [usuario, hashClave(o.clave)]);
      await pool.query('DELETE FROM sesiones WHERE cuenta_id IN (SELECT id FROM cuentas WHERE usuario = $1)', [usuario]);
      console.log('Clave cambiada:', usuario);
    } else if (orden === 'plantillas') {
      const fs = require('fs'); const path = require('path');
      const archivo = o.archivo || path.join(__dirname, 'plantillas-pex.json');
      const lista = JSON.parse(fs.readFileSync(archivo, 'utf8'));
      const c = (await pool.query('SELECT id FROM cuentas WHERE usuario = $1', [usuario])).rows[0];
      if (!c) throw new Error('No existe la cuenta ' + usuario + '.');
      await pool.query('DELETE FROM plantillas_whatsapp WHERE cuenta_id = $1', [c.id]);
      for (const p of lista) {
        await pool.query('INSERT INTO plantillas_whatsapp (cuenta_id, nombre, tipo, texto, estado, motivo) VALUES ($1, $2, $3, $4, $5, $6)',
          [c.id, p.nombre, p.tipo, p.texto, p.estado, p.motivo || '']);
      }
      console.log('Plantillas cargadas:', lista.length);
    } else if (orden === 'respaldo-ia') {
      // Respaldo del entrenamiento de la IA (antes de encender Zentralia Desk o de cualquier cambio grande). No borra nada.
      const fs = require('fs'); const path = require('path');
      const c = (await pool.query('SELECT id, usuario, nombre_empresa FROM cuentas WHERE usuario = $1', [usuario])).rows[0];
      if (!c) throw new Error('No existe la cuenta ' + usuario + '.');
      const filas = async (sql) => (await pool.query(sql, [c.id]).catch(() => ({ rows: [] }))).rows;
      const datos = {
        cuenta: c.usuario, empresa: c.nombre_empresa, fecha: new Date().toISOString(),
        ajustes: (await filas('SELECT prompt, bienvenida, prompt_base, bienvenida_base, prompt_maestro, ia_modelo FROM ajustes WHERE cuenta_id = $1'))[0] || {},
        archivos: await filas('SELECT id, nombre, tipo, tamano, datos, texto, estado, motivo, paginas, editado, creado FROM archivos_entrenamiento WHERE cuenta_id = $1 ORDER BY id'),
        memoria: await filas('SELECT tipo, pregunta, respuesta, activo, creado FROM ia_memoria WHERE cuenta_id = $1 ORDER BY id'),
        versiones_prompt: await filas('SELECT * FROM prompt_versiones WHERE cuenta_id = $1 ORDER BY 1'),
        desk_documentos: await filas('SELECT * FROM desk_ia_docs WHERE cuenta_id = $1 ORDER BY 1')
      };
      const destino = o.archivo || path.join(process.cwd(), `respaldo-ia-${usuario}-${datos.fecha.slice(0, 10)}.json`);
      fs.writeFileSync(destino, JSON.stringify(datos));
      console.log(`Respaldo listo: ${destino}`);
      console.log(`  Instrucciones: ${datos.ajustes.prompt ? 'sí' : 'no'} · Documentos: ${datos.archivos.length} · Memoria: ${datos.memoria.length} · Documentos del Desk: ${datos.desk_documentos.length}`);
    } else if (orden === 'restaurar-ia') {
      // Vuelve a cargar un respaldo: agrega los documentos y la memoria que falten y repone las instrucciones. No borra nada.
      const fs = require('fs');
      if (!o.archivo) throw new Error('Falta --archivo con el respaldo.');
      const d = JSON.parse(fs.readFileSync(o.archivo, 'utf8'));
      const c = (await pool.query('SELECT id FROM cuentas WHERE usuario = $1', [usuario])).rows[0];
      if (!c) throw new Error('No existe la cuenta ' + usuario + '.');
      await pool.query('INSERT INTO ajustes (cuenta_id) VALUES ($1) ON CONFLICT DO NOTHING', [c.id]);
      const a = d.ajustes || {};
      await pool.query(`UPDATE ajustes SET prompt = COALESCE(NULLIF($2, ''), prompt), bienvenida = COALESCE(NULLIF($3, ''), bienvenida), prompt_base = COALESCE(NULLIF($4, ''), prompt_base),
        prompt_maestro = COALESCE(NULLIF($5, ''), prompt_maestro) WHERE cuenta_id = $1`, [c.id, a.prompt || '', a.bienvenida || '', a.prompt_base || '', a.prompt_maestro || '']);
      let docs = 0, mem = 0;
      for (const x of d.archivos || []) {
        const ya = (await pool.query('SELECT 1 FROM archivos_entrenamiento WHERE cuenta_id = $1 AND nombre = $2 AND tamano = $3', [c.id, x.nombre, x.tamano])).rowCount;
        if (ya) continue;
        await pool.query('INSERT INTO archivos_entrenamiento (cuenta_id, nombre, tipo, tamano, datos, texto, estado, motivo, paginas, editado) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)',
          [c.id, x.nombre, x.tipo || '', x.tamano || 0, x.datos || '', x.texto || '', x.datos ? '' : (x.estado || ''), x.motivo || '', x.paginas || 0, Boolean(x.editado)]);
        docs++;
      }
      for (const m of d.memoria || []) {
        const ya = (await pool.query('SELECT 1 FROM ia_memoria WHERE cuenta_id = $1 AND pregunta = $2 AND respuesta = $3', [c.id, m.pregunta, m.respuesta])).rowCount;
        if (ya) continue;
        await pool.query('INSERT INTO ia_memoria (cuenta_id, tipo, pregunta, respuesta, activo) VALUES ($1, $2, $3, $4, $5)', [c.id, m.tipo, m.pregunta, m.respuesta, m.activo !== false]);
        mem++;
      }
      console.log(`Restaurado: ${docs} documento(s) y ${mem} recuerdo(s) nuevos. Las instrucciones se repusieron.`);
    } else {
      console.log('Órdenes: crear, suspender, activar, clave, listar, plantillas, respaldo-ia, restaurar-ia. Ver el encabezado de este archivo.');
    }
  } catch (e) {
    console.error('Error:', e.message); process.exitCode = 1;
  } finally {
    await pool.end();
    // El panel deja tareas en segundo plano (leer archivos, cola de la IA): se sale al terminar la orden.
    process.exit(process.exitCode || 0);
  }
})();
