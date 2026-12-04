// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// PDF sencillo sin librerías (copia de panel/plataforma/pdf-simple.js: si cambias una, cambia la otra). Se usa para el cierre de caja del Desk.
// Se usa para los manuales del alta de clientes. Los emojis no existen en esa fuente: se quitan.
const ANCHO = 595, ALTO = 842, MARGEN = 56;

function latin1(t) {
  return String(t == null ? '' : t)
    .replace(/[‘’]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/→/g, '->').replace(/•/g, '-')
    // Símbolos de moneda y signos que la fuente no tiene: se escriben con letras (revisión 4 dic: antes se perdían).
    .replace(/€/g, 'EUR ').replace(/₡/g, 'CRC ').replace(/₲/g, 'PYG ').replace(/₱/g, 'PHP ').replace(/₹/g, 'INR ').replace(/[−‒]/g, '-').replace(/≈/g, '~').replace(/×/g, 'x')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}
const escapar = t => latin1(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

// Ancho aproximado de Helvetica (promedio por letra); alcanza para cortar renglones sin pasarse del margen.
function cortar(texto, tam, ancho, negrita) {
  const porLetra = tam * (negrita ? 0.56 : 0.52);
  const max = Math.max(10, Math.floor(ancho / porLetra));
  const salida = [];
  for (const parrafo of latin1(texto).split('\n')) {
    let linea = '';
    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      if ((linea + ' ' + palabra).trim().length > max) { if (linea) salida.push(linea); linea = palabra; }
      else linea = (linea + ' ' + palabra).trim();
    }
    salida.push(linea);
  }
  return salida;
}

// bloques: [{ tipo: 'titulo'|'subtitulo'|'texto'|'vineta'|'paso'|'nota', texto, n }]
// sello (4 dic): { codigo, url, matriz, aviso } de sello.js → al final va el QR, el código para verificar y «© Kaizen Consulting IA · Zentralia App».
// autor: quién hizo el documento (va dentro del archivo, en sus propiedades). marcaAgua: texto en diagonal muy claro en cada página (opcional).
const AUTORIA = 'Kaizen Consulting IA - Zentralia App';
function crearPdf({ titulo = '', pie = '', bloques = [], sello = null, autor = '', marcaAgua = '' }) {
  const paginas = [];
  let ops = [], y = ALTO - MARGEN;
  const nueva = () => { if (ops.length) paginas.push(ops); ops = []; y = ALTO - MARGEN; };
  const escribir = (t, x, tam, negrita, color) => {
    if (y < MARGEN + 30) nueva();
    ops.push(`BT /${negrita ? 'F2' : 'F1'} ${tam} Tf ${color || '0.13 0.15 0.2'} rg ${x} ${y.toFixed(1)} Td (${escapar(t)}) Tj ET`);
  };
  for (const b of bloques) {
    const conf = {
      titulo: { tam: 20, neg: true, antes: 4, despues: 10, color: '0.06 0.35 0.62' },
      subtitulo: { tam: 13.5, neg: true, antes: 12, despues: 4, color: '0.06 0.35 0.62' },
      texto: { tam: 10.5, neg: false, antes: 2, despues: 4 },
      vineta: { tam: 10.5, neg: false, antes: 1, despues: 2, sangria: 14, marca: '-' },
      paso: { tam: 10.5, neg: false, antes: 1, despues: 3, sangria: 18 },
      nota: { tam: 9.5, neg: false, antes: 4, despues: 4, color: '0.4 0.42 0.48' }
    }[b.tipo] || { tam: 10.5, antes: 2, despues: 4 };
    y -= conf.antes;
    const x = MARGEN + (conf.sangria || 0);
    const lineas = cortar(b.texto, conf.tam, ANCHO - MARGEN - x, conf.neg);
    lineas.forEach((l, i) => {
      if (i === 0 && b.tipo === 'vineta') escribir('-', MARGEN + 4, conf.tam, true);
      if (i === 0 && b.tipo === 'paso') escribir(String(b.n || '') + '.', MARGEN, conf.tam, true, '0.06 0.35 0.62');
      escribir(l, x, conf.tam, conf.neg, conf.color);
      y -= conf.tam * 1.35;
    });
    y -= conf.despues;
  }
  // Sello de verificación al final: si no entra en la última hoja, va en una nueva.
  if (sello && sello.matriz) {
    if (y < MARGEN + 120) nueva();
    const lado = 78, x0 = ANCHO - MARGEN - lado, y0 = 46, n = sello.matriz.length, m = lado / n;
    let q = '0 0 0 rg';
    sello.matriz.forEach((fila, r) => fila.forEach((c, k) => { if (c) q += ` ${(x0 + k * m).toFixed(2)} ${(y0 + lado - (r + 1) * m).toFixed(2)} ${m.toFixed(2)} ${m.toFixed(2)} re`; }));
    ops.push(q + ' f');
    ops.push(`0.9 0.92 0.95 RG 0.8 w ${MARGEN} ${y0 + lado + 10} m ${ANCHO - MARGEN} ${y0 + lado + 10} l S`);
    const lin = (txt, yy, tam, neg) => ops.push(`BT /${neg ? 'F2' : 'F1'} ${tam} Tf 0.2 0.22 0.28 rg ${MARGEN} ${yy} Td (${escapar(txt)}) Tj ET`);
    lin('Documento verificable', y0 + lado - 8, 10, true);
    lin('Código: ' + (sello.codigo || ''), y0 + lado - 24, 10, true);
    lin('Escanea el QR o entra a:', y0 + lado - 40, 8.5);
    lin(String(sello.url || ''), y0 + lado - 52, 8.5);
    lin(sello.aviso || '', y0 + lado - 70, 8.5, true);
  }
  nueva();
  // Encabezado y pie en cada página
  paginas.forEach((p, i) => {
    p.unshift(`0.06 0.35 0.62 rg ${MARGEN} ${ALTO - 34} ${ANCHO - 2 * MARGEN} 2 re f`);
    if (marcaAgua) p.unshift(`q BT /F2 54 Tf 0.93 0.94 0.96 rg 0.7071 0.7071 -0.7071 0.7071 150 230 Tm (${escapar(marcaAgua)}) Tj ET Q`);
    p.push(`BT /F1 8.5 Tf 0.45 0.47 0.52 rg ${MARGEN} 30 Td (${escapar(pie)}) Tj ET`);
    p.push(`BT /F1 8.5 Tf 0.45 0.47 0.52 rg ${ANCHO - MARGEN - 60} 30 Td (${escapar('Página ' + (i + 1) + ' de ' + paginas.length)}) Tj ET`);
  });
  // Armar el archivo
  const objs = [];
  const agregar = s => { objs.push(s); return objs.length; };
  const catalogo = agregar(null), arbol = agregar(null);
  const f1 = agregar('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = agregar('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const hijos = [];
  for (const p of paginas) {
    const cont = Buffer.from(p.join('\n'), 'latin1');
    const c = agregar({ stream: cont });
    hijos.push(agregar(`<< /Type /Page /Parent ${arbol} 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`));
  }
  objs[catalogo - 1] = `<< /Type /Catalog /Pages ${arbol} 0 R >>`;
  objs[arbol - 1] = `<< /Type /Pages /Kids [${hijos.map(h => h + ' 0 R').join(' ')}] /Count ${hijos.length} >>`;
  const info = agregar(`<< /Title (${escapar(titulo)}) /Author (${escapar(autor || AUTORIA)}) /Creator (${escapar(AUTORIA)}) /Producer (Zentralia App) /Subject (${escapar(sello && sello.codigo ? 'Verificable: ' + sello.codigo : 'Documento de Zentralia App')}) /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z) >>`);
  const partes = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  let pos = partes[0].length;
  const xref = [];
  objs.forEach((o, i) => {
    xref.push(pos);
    const cab = Buffer.from(`${i + 1} 0 obj\n`, 'latin1');
    const cuerpo = o && o.stream ? Buffer.concat([Buffer.from(`<< /Length ${o.stream.length} >>\nstream\n`, 'latin1'), o.stream, Buffer.from('\nendstream', 'latin1')]) : Buffer.from(String(o), 'latin1');
    const fin = Buffer.from('\nendobj\n', 'latin1');
    partes.push(cab, cuerpo, fin); pos += cab.length + cuerpo.length + fin.length;
  });
  const tabla = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + xref.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<< /Size ${objs.length + 1} /Root ${catalogo} 0 R /Info ${info} 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  partes.push(Buffer.from(tabla, 'latin1'));
  return Buffer.concat(partes);
}

module.exports = { crearPdf, latin1 };
