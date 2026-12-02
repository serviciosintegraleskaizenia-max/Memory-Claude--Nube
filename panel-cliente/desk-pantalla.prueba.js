// Prueba de pantalla de Zentralia Desk (Playwright), después de desk.prueba.js: node desk-pantalla.prueba.js <carpeta-fotos> [escala]
const { chromium } = require('playwright');
const B = 'http://127.0.0.1:3120', OUT = process.argv[2], ESC = Number(process.argv[3] || 1);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: ESC });
  const p = await ctx.newPage();
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_NAME|fonts.g|net::ERR_FAILED|foto.png|401 \(Unauthorized\)/.test(m.text())) err.push('consola: ' + m.text()); });
  p.on('dialog', d => d.accept());
  let n = 1; const foto = async nom => { await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/${String(n++).padStart(2, '0')}-${nom}.png` }); };
  const pasos = []; const ok = (t, c) => pasos.push((c ? 'OK   ' : 'FALLA') + ' ' + t);
  const ir = async v => { await p.evaluate(v => { location.hash = v; }, v); await p.waitForTimeout(500); };
  const clic = async s => { await p.click(s); await p.waitForTimeout(300); };
  await p.goto(B + '/desk'); await p.waitForSelector('#lgUsuario'); await foto('entrar');
  await p.fill('#lgUsuario', 'kaizen'); await p.fill('#lgClave', 'ClaveKaizen123'); await clic('#entrar');
  await p.waitForSelector('.hero'); await p.waitForTimeout(1200);
  ok('entra al Desk y ve el Inicio', await p.isVisible('.tiles'));
  // Datos de la empresa y capital
  await ir('impuestos'); await clic('#datosEmpresa'); await p.fill('#emRuc', 'RUC 20600000000'); await p.fill('#emDir', 'Av. Ejemplo 123, Lima'); await clic('#okEmp');
  await ir('negocio'); await clic('[data-capital]'); await p.fill('#capM', '12400'); await clic('#okCap');
  // Cliente
  await ir('clientes'); await clic('#nuevoCliente'); await p.fill('#fcN', 'Hotel Brisas del Mar'); await p.fill('#fcEmp', 'Hotel Brisas'); await p.fill('#fcTel', '+1 809 555 0101'); await clic('#agregarCampo'); await p.fill('#camposExtra [data-k]', 'Cargo'); await p.fill('#camposExtra [data-v]', 'Gerente de reservas'); await clic('#okCliente');
  ok('cliente creado en el tablero', (await p.textContent('#kanban')).includes('Hotel Brisas del Mar'));
  await foto('clientes-tablero');
  // Cita
  await ir('agenda'); const dia = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); });
  await clic(`[data-dia="${dia}"]`); await p.fill('#cCli', 'Hotel Brisas del Mar'); await p.fill('#nuevoMotivo', 'Demostración del panel'); await clic('#agregarMotivo'); await clic('#guardarCita');
  ok('cita en el calendario', (await p.textContent('#cal')).includes('Demostración del panel'));
  await foto('calendario');
  // Producto con precio y existencia
  await ir('catalogo'); await foto('catalogo-base');
  await clic('#nuevoProd'); await p.fill('#fpN', 'Lector de código de barras'); await p.selectOption('#fpCat', 'Equipos'); await p.fill('#fpPrecio', '45'); await p.fill('#fpCosto', '22'); await p.fill('#fpStock', '6'); await p.fill('#fpMin', '5'); await clic('#okProd');
  ok('producto con código E-001', (await p.textContent('.prods')).includes('E-001'));
  await clic('[data-cat="Licencias"]'); await clic('[data-editp]'); await p.fill('#fpPrecio', '250'); await clic('#okProd');
  // IA de imagen
  await clic('[data-cat="Todas"]'); await clic('#iaImagen'); await p.fill('#iaDesc', 'lector de código de barras'); await clic('#iaCrear'); await p.waitForSelector('#iaRes img'); ok('la IA crea la imagen', true); await clic('#iaUsar'); await clic('#okIaProd');
  // Venta con abono y descuento de existencia
  await ir('ventas'); await clic('#nuevaVenta'); await p.fill('#vCli', 'Hotel Brisas del Mar'); await p.fill('#items [data-n]', 'Lector de código de barras'); await p.fill('#items [data-cant]', '2'); await p.dispatchEvent('#items [data-n]', 'input');
  await p.fill('#pagoAhora', '50'); await p.dispatchEvent('#pagoAhora', 'input'); await p.waitForTimeout(200);
  ok('el saldo se calcula solo', (await p.inputValue('#resta')).includes('40.00'));
  await foto('nueva-venta-abono'); await clic('#okVenta');
  ok('venta V-0001 con abono', (await p.textContent('.tabla')).includes('V-0001') && (await p.textContent('.tabla')).includes('resta'));
  await clic('[data-abono]'); await clic('#okAbono'); ok('abono completa la venta', (await p.textContent('.tabla')).includes('Pagada'));
  await foto('ventas');
  // Cotización y convertir
  await clic('#tabsVen [data-t="cotiz"]'); await clic('#nuevaVenta'); await p.fill('#vCli', 'Hotel Brisas del Mar'); await p.fill('#items [data-n]', 'Licencia mensual'); await p.dispatchEvent('#items [data-n]', 'input'); await clic('#okVenta');
  await clic('[data-convertir]'); await p.fill('#pagoAhora', '100'); await p.dispatchEvent('#pagoAhora', 'input'); await clic('#okVenta');
  ok('cotización convertida en V-0002', (await p.textContent('.tabla')).includes('V-0002'));
  // Inventario: existencia bajó a 4 (menos que el mínimo 5)
  await ir('inventario'); ok('la existencia bajó con la venta y avisa reponer', (await p.textContent('.filas-inv')).includes('Reponer'));
  await foto('inventario');
  // Compra y recibir
  await ir('compras'); await clic('#nuevaCompra'); await p.fill('#ocProv', 'TecnoImport SAC'); await p.fill('#items [data-n]', 'Lector de código de barras').catch(async () => { await clic('#masItem'); await p.fill('#items [data-n]', 'Lector de código de barras'); });
  if (!(await p.$('#items [data-n]'))) { await clic('#masItem'); await p.fill('#items [data-n]', 'Lector de código de barras'); }
  await p.fill('#items [data-cant]', '3'); await p.dispatchEvent('#items [data-n]', 'input'); const fp = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 2); return d.toISOString().slice(0, 10); }); await p.fill('#ocPago', fp); await clic('#okCompra');
  await clic('[data-recibir]'); ok('compra recibida', (await p.textContent('.v-compras')).includes('Recibida'));
  await foto('compras');
  // Gastos
  await ir('gastos'); await clic('#nuevoGasto'); await p.fill('#gN', 'Alquiler oficina'); await p.fill('#gM', '450'); await p.fill('#gDia', '10'); await clic('#okGasto');
  await clic('[data-pagargasto]'); ok('gasto pagado', (await p.textContent('.v-gastos .tabla')).includes('Pagado'));
  await foto('gastos');
  // Nómina
  await clic('#tabsGas [data-t="nomina"]'); await clic('#nuevoTrabNomina2'); await p.fill('#nN', 'Pedro Gómez'); await p.fill('#nCargo', 'Diseñador (externo)'); await p.selectOption('#nTipo', 'Recibo por honorarios');
  await p.fill('#nCosto', '300'); await p.fill('#nPago', '300'); const hoyD = await p.evaluate(() => new Date().getDate()); await p.fill('#nDia', String(Math.min(28, hoyD + 2)));
  await p.selectOption('#cuentasNom [data-tipo]', 'PayPal'); await p.fill('#cuentasNom [data-dato]', 'pedro@correo.test'); await p.fill('#cuentasNom [data-titular]', 'Pedro Gómez'); await clic('#agregarCuenta'); await p.selectOption('#cuentasNom .cuenta:nth-child(2) [data-tipo]', 'Wise'); await p.fill('#cuentasNom .cuenta:nth-child(2) [data-dato]', 'IBAN BE00 0000 0000 0000');
  await foto('nomina-registrar'); await clic('#okNom');
  ok('trabajador en la nómina con recordatorio', (await p.textContent('.v-gastos')).includes('Pedro Gómez'));
  await foto('nomina');
  await clic('.trab:has-text("Pedro") [data-pagar]'); await p.selectOption('#medioPago', '1'); await clic('#copiarDato'); await foto('nomina-pagar'); await clic('#okPagar');
  await clic('#crearNomina'); await foto('nomina-del-mes'); await p.keyboard.press('Escape');
  // Negocio
  await ir('negocio'); ok('negocio muestra el capital', (await p.textContent('.hero')).includes('US$')); await foto('negocio');
  // Bandeja
  await ir('bandeja'); await p.waitForTimeout(1500); await clic('.conv[data-id="12"]'); await p.waitForTimeout(500);
  ok('bandeja con conversaciones', (await p.textContent('#convs')).includes('Valeria'));
  await p.fill('#txt', 'Hola Valeria, ¿en qué te ayudo?'); await clic('#enviar'); await p.waitForTimeout(600);
  ok('respuesta enviada aparece', (await p.textContent('#msgs')).includes('Hola Valeria'));
  await clic('#btnSugerir'); await p.waitForTimeout(800); ok('la IA sugiere respuesta', (await p.inputValue('#txt')).includes('Respuesta de prueba'));
  await foto('bandeja');
  await clic('#guardarCliConv'); await clic('#okCliente'); ok('contacto guardado en Clientes', (await p.textContent('#ficha')).includes('Abrir cliente'));
  // Equipo
  await ir('equipo'); await clic('#nuevoTrab'); await p.fill('#ntN', 'Araceli Ruiz'); await p.fill('#ntClave', 'AraceliClave1'); await clic('#okTrab');
  ok('trabajadora creada', (await p.textContent('.matriz')).includes('Araceli'));
  await foto('equipo');
  await clic('[data-ficha]:not([data-ficha="1"])'); await clic('[data-extra^="🩺"]'); await foto('ficha-trabajador'); await p.keyboard.press('Escape');
  // Gerente: tarea
  await ir('gerente'); await p.waitForTimeout(800); await clic('#nuevaTarea'); await p.fill('#tT', 'Llamar a Hotel Brisas'); await clic('#okTarea');
  ok('tarea asignada', (await p.textContent('.v-gerente')).includes('Llamar a Hotel Brisas')); await foto('gerente');
  await ir('reportes'); await foto('reportes');
  await ir('ia'); await p.fill('[data-iaq="general"]', '¿Cómo va el mes?'); await clic('[data-iaenviar="general"]'); await p.waitForTimeout(800);
  ok('IA del negocio responde', (await p.textContent('#iaChat-general')).includes('Respuesta de prueba')); await foto('ia');
  await ir('impuestos'); await foto('fiscal');
  // Chat del equipo
  await clic('#btnChatInt'); await p.fill('#wTexto', 'Hola equipo, reunión a las 9'); await clic('#wEnviar'); await p.waitForTimeout(500);
  ok('chat del equipo envía', (await p.textContent('#wmsgs')).includes('reunión a las 9')); await foto('chat-equipo'); await p.keyboard.press('Escape');
  await ir('inicio'); await p.waitForTimeout(500); await foto('inicio');
  await clic('#btnAvisos'); await foto('notificaciones'); await clic('#btnAvisos');
  // Trabajadora: entra y ve solo lo suyo
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: ESC === 1 ? 1 : 2 }); const c = await ctx2.newPage();
  c.on('pageerror', e => err.push('celular: ' + e.message));
  await c.goto(B + '/'); await c.waitForSelector('#lUsuario'); await c.fill('#lUsuario', 'araceli.kaizen'); await c.fill('#lClave', 'AraceliClave1'); await c.click('button[type=submit]'); await c.waitForURL(/\/desk/); await c.waitForSelector('.hero'); await c.waitForTimeout(1500);
  const menu = await c.textContent('#side'); ok('la trabajadora (redes) ve solo Inicio, Bandeja, Clientes y Calendario', menu.includes('Bandeja') && !menu.includes('Negocio') && !menu.includes('Gastos'));
  for (const v of ['inicio', 'bandeja', 'clientes', 'agenda']) { await c.evaluate(v => { location.hash = v; }, v); await c.waitForTimeout(700); const w = await c.evaluate(() => document.documentElement.scrollWidth); if (w > 392) err.push('ancho celular ' + v + ' ' + w); await c.screenshot({ path: `${OUT}/${String(n++).padStart(2, '0')}-celular-${v}.png` }); }
  // celular del dueño
  const c3 = await ctx.browser().newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: ESC === 1 ? 1 : 2 }); const d3 = await c3.newPage(); d3.on('pageerror', e => err.push('celular dueño: ' + e.message));
  await d3.goto(B + '/desk'); await d3.fill('#lgUsuario', 'kaizen'); await d3.fill('#lgClave', 'ClaveKaizen123'); await d3.click('#entrar'); await d3.waitForSelector('.hero');
  for (const v of ['negocio', 'ventas', 'gastos', 'inventario', 'gerente', 'equipo', 'impuestos', 'reportes', 'ia', 'catalogo', 'compras']) { await d3.evaluate(v => { location.hash = v; }, v); await d3.waitForTimeout(500); const w = await d3.evaluate(() => document.documentElement.scrollWidth); if (w > 392) err.push('ancho celular ' + v + ' ' + w); }
  await d3.evaluate(() => { location.hash = 'negocio'; }); await d3.waitForTimeout(500); await d3.screenshot({ path: `${OUT}/${String(n++).padStart(2, '0')}-celular-negocio.png` });
  console.log(pasos.join('\n')); console.log('errores', JSON.stringify(err)); console.log(pasos.filter(x => x.startsWith('FALLA')).length || err.length ? 'HAY FALLAS' : 'TODO OK ' + pasos.length);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
