// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Copia este archivo como config.js y llena los valores reales.
// config.js NO se sube al repositorio (está en .gitignore).
module.exports = {
  db: {
    host: '127.0.0.1',
    port: 5432,
    database: 'correos',
    user: 'postgres',
    password: 'CLAVE_DE_POSTGRES'
  },
  sesion: {
    minutosInactividad: 30,
    secreto: 'FRASE_LARGA_Y_ALEATORIA'
  },
  puerto: 3001,

  // Sedes u oficinas de la empresa (para separar usuarios). Sin esta línea: las de Somos Viajes.
  // sedes: ['Republica Dominicana', 'Orlando'],

  // SOLO en el panel central de Kaizen IA (el tuyo): pestaña Empresas para crear y manejar empresas.
  // En los paneles de los clientes NO se pone (o activo: false).
  // central: {
  //   activo: true,
  //   carpeta: 'C:\\panel-correos\\empresas',  // aquí se guardan los ajustes y claves de cada empresa
  //   puertoInicial: 3101,                       // la primera empresa usa 3101, la siguiente 3102...
  //   dominio: '',                               // con dominio (ej. 'kaizenia.app') las direcciones serán empresa.kaizenia.app
  //   openrouterUrl: 'https://openrouter.ai/api/v1' // solo para pruebas; normalmente no se pone
  // },

  // Flujo de n8n que marca el correo como leído cuando todos sus servicios quedan "Registrada".
  // Debe estar activo (Publish). Si se deja vacío, el panel no marca nada.
  // Alertas de fallos: a quién se le manda un correo cuando algo falla (además de la campanita del panel).
  alertas: {
    correos: ['gerencia@tuempresa.com'],
    saldoMinimo: 3,         // US$: avisa si el saldo de OpenRouter baja de esto
    minutosSinFlujo: 30,    // avisa si n8n no lee correos en estos minutos
    erroresIaPorHora: 5     // avisa si fallan más correos que esto en una hora
  },
  // Motor de correo dentro del panel (reemplaza al flujo "Correos - leer y clasificar" de n8n).
  // Primero se usa en modo sombra (sombra: true): lee y clasifica, pero solo para comparar con n8n.
  motor: {
    activo: false,
    sombra: true,
    intervaloMinutos: 10,
    ventanaDias: 2,
    buzones: ['operaciones@tuempresa.com'],
    microsoft: { tenantId: '', clientId: '', clientSecret: '' },
    modelo: 'anthropic/claude-haiku-5.5'
    // Otra forma (la usan las empresas creadas en la pestaña Empresas): varias cuentas, Microsoft 365 o IMAP.
    // cuentas: [
    //   { proveedor: 'microsoft', buzon: 'reservas@empresa.com', microsoft: { tenantId: '', clientId: '', clientSecret: '' } },
    //   { proveedor: 'imap', buzon: 'reservas@empresa.com', imap: { host: 'imap.gmail.com', puerto: 993, usuario: 'reservas@empresa.com', clave: 'CONTRASEÑA_DE_APLICACION' } }
    // ],
    // La empresa que recibe los correos (la IA no la pone como agencia ni toma sus teléfonos). Sin esto: Somos Viaje.
    // perfil: { nombre: 'Mi Agencia', dominios: ['miagencia.com'], telefonos: ['+18095550000'] }
  },

  // Clave de OpenRouter (la misma de n8n): la usa el motor de correo y la vigilancia del saldo.
  // Se escribe solo aquí, en la PC. Nunca en el chat ni en GitHub.
  openrouter: {
    apiKey: ''
  },

  n8n: {
    marcarLeido: 'http://localhost:5678/webhook/marcar-leido',
    // Flujo "Correo completo": trae el correo de Microsoft 365 con imágenes y adjuntos.
    correoCompleto: 'http://localhost:5678/webhook/correo-completo',
    // Flujo "Enviar correo": responder y enviar desde estos buzones de Microsoft 365.
    enviarCorreo: 'http://localhost:5678/webhook/enviar-correo',
    buzonesMicrosoft: ['operaciones@somosviajepuntacana.com']
  },

  // Cuentas desde las que el panel responde y envía correos.
  // La clave es la dirección de la cuenta (igual a la columna buzon de la base).
  // "clave" es la contraseña de aplicación de Gmail (16 letras), no la contraseña normal.
  correo: {
    'serviciosintegraleskaizen.ia@gmail.com': {
      host: 'smtp.gmail.com',
      port: 465,
      usuario: 'serviciosintegraleskaizen.ia@gmail.com',
      clave: 'CONTRASEÑA_DE_APLICACION',
      nombre: 'Somos Viajes Punta Cana',
      empresa: 'Republica Dominicana'
    }
  },

  // Las claves de API van en variables de entorno, nunca escritas aquí.
  haiku: {
    apiKey: process.env.HAIKU_API_KEY,
    modelo: 'claude-haiku-5-5',
    habilitado: false,
    modo: 'clasificacion'
  },
  chatwoot: {
    habilitado: false,
    apiUrl: 'http://localhost:3000/api',
    apiKey: process.env.CHATWOOT_API_KEY,
    accountId: 1
  },
  meta: {
    habilitado: false,
    appId: process.env.META_APP_ID,
    appSecret: process.env.META_APP_SECRET,
    pageAccessToken: process.env.META_PAGE_ACCESS_TOKEN
  }
};
