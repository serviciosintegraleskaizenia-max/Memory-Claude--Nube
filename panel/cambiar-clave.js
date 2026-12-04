// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
const bcrypt = require('bcryptjs');
const { Client } = require('pg');
// Con PANEL_CONFIG se usa el archivo de ajustes indicado (por ejemplo, el del panel central).
const config = require(process.env.PANEL_CONFIG ? require('path').resolve(process.env.PANEL_CONFIG) : './config');

(async () => {
  const [usuario, clave] = process.argv.slice(2);
  if (!usuario || !clave || clave.length < 8) {
    console.log('Uso: node cambiar-clave.js usuario clave (mínimo 8 caracteres)');
    process.exit(1);
  }
  const hash = bcrypt.hashSync(clave, 10);
  const cliente = new Client(config.db);
  await cliente.connect();
  await cliente.query(
    `INSERT INTO usuarios (usuario, nombre, grupo, empresa, password_hash, activo)
     VALUES ($1, 'Christian Jose', 'Programador', 'todas', $2, TRUE)
     ON CONFLICT (usuario) DO UPDATE SET password_hash = EXCLUDED.password_hash, activo = TRUE`,
    [usuario, hash]
  );
  console.log('Usuario listo:', usuario);
  await cliente.end();
})().catch(e => console.log('Error:', e.message));