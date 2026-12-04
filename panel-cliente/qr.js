// © 2026 Kaizen Consulting IA · Zentralia App. Software propietario con licencia de uso: ver LICENCIA.md (no se copia ni se distribuye sin permiso).
// Códigos QR sin librerías (4 dic) — Zentralia · Kaizen IA.
// Modo byte (UTF-8), corrección de errores nivel M, versiones 1 a 10 (hasta ~210 letras: alcanza para una dirección de verificación).
// Copia en panel-cliente/qr.js y panel/plataforma/qr.js: si cambias una, cambia la otra.
// qrMatriz(texto) → arreglo de filas con true = cuadrito negro. qrSvg(texto, { tam }) → SVG listo para poner en una página.

const ECC_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];      // códigos de corrección por bloque (nivel M)
const BLOQUES_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];            // cantidad de bloques (nivel M)

function modulosDeDatos(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
  return r;
}
const capacidad = v => Math.floor(modulosDeDatos(v) / 8) - ECC_M[v] * BLOQUES_M[v];

// Aritmética en GF(256) con el polinomio 0x11D (Reed-Solomon de los QR)
function mult(x, y) { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xFF; }
function divisor(grado) {
  const r = new Array(grado).fill(0); r[grado - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grado; i++) {
    for (let j = 0; j < r.length; j++) { r[j] = mult(r[j], raiz); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
    raiz = mult(raiz, 0x02);
  }
  return r;
}
function resto(datos, div) {
  const r = div.map(() => 0);
  for (const b of datos) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mult(c, f); }); }
  return r;
}

function codificar(texto) {
  const bytes = [...Buffer.from(String(texto), 'utf8')];
  let v = 1;
  while (v <= 10 && 4 + (v < 10 ? 8 : 16) + 8 * bytes.length > capacidad(v) * 8) v++;
  if (v > 10) throw new Error('El texto es demasiado largo para el QR.');
  const bits = [];
  const poner = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
  poner(4, 4); poner(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => poner(b, 8));
  const cap = capacidad(v) * 8;
  poner(0, Math.min(4, cap - bits.length));
  poner(0, (8 - bits.length % 8) % 8);
  for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) poner(p, 8);
  const datos = [];
  for (let i = 0; i < bits.length; i += 8) datos.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  // Bloques con su corrección y entrelazado
  const nb = BLOQUES_M[v], ecc = ECC_M[v], total = Math.floor(modulosDeDatos(v) / 8);
  const cortos = nb - total % nb, largoCorto = Math.floor(total / nb), div = divisor(ecc);
  const bloques = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = datos.slice(k, k + largoCorto - ecc + (i < cortos ? 0 : 1)); k += d.length;
    const e = resto(d, div);
    if (i < cortos) d.push(0);
    bloques.push(d.concat(e));
  }
  const salida = [];
  for (let i = 0; i < bloques[0].length; i++) bloques.forEach((b, j) => { if (i !== largoCorto - ecc || j >= cortos) salida.push(b[i]); });
  return { v, palabras: salida };
}

function qrMatriz(texto) {
  const { v, palabras } = codificar(texto);
  const n = v * 4 + 17;
  const m = Array.from({ length: n }, () => new Array(n).fill(false));
  const fija = Array.from({ length: n }, () => new Array(n).fill(false));
  const poner = (x, y, negro) => { m[y][x] = !!negro; fija[y][x] = true; };
  // Patrones fijos: tiempos, buscadores, alineación
  for (let i = 0; i < n; i++) { poner(6, i, i % 2 === 0); poner(i, 6, i % 2 === 0); }
  const buscador = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
    if (x >= 0 && x < n && y >= 0 && y < n) poner(x, y, d !== 2 && d !== 4);
  } };
  buscador(3, 3); buscador(n - 4, 3); buscador(3, n - 4);
  if (v > 1) {
    const na = Math.floor(v / 7) + 2, paso = Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2;
    const pos = [6]; for (let p = n - 7; pos.length < na; p -= paso) pos.splice(1, 0, p);
    pos.forEach((a, i) => pos.forEach((b, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) poner(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
  }
  const formato = mascara => {
    const dato = (0 << 3) | mascara;           // nivel M = 00
    let r = dato; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((dato << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) poner(8, i, bit(i));
    poner(8, 7, bit(6)); poner(8, 8, bit(7)); poner(7, 8, bit(8));
    for (let i = 9; i < 15; i++) poner(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) poner(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) poner(8, n - 15 + i, bit(i));
    poner(8, n - 8, true);
  };
  formato(0);
  if (v >= 7) {
    let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) { const bit = ((b >>> i) & 1) === 1, a = n - 11 + i % 3, c = Math.floor(i / 3); poner(a, c, bit); poner(c, a, bit); }
  }
  // Datos en zigzag
  let k = 0;
  for (let der = n - 1; der >= 1; der -= 2) {
    if (der === 6) der = 5;
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = der - j, sube = ((der + 1) & 2) === 0, y = sube ? n - 1 - vert : vert;
      if (!fija[y][x] && k < palabras.length * 8) { m[y][x] = ((palabras[k >>> 3] >>> (7 - (k & 7))) & 1) === 1; k++; }
    }
  }
  // Máscara: se prueban las 8 y se queda la de menor penalidad
  const regla = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0
  ];
  const aplicar = q => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fija[y][x] && regla[q](x, y)) m[y][x] = !m[y][x]; };
  const penalidad = () => {
    let p = 0, negros = 0;
    for (let a = 0; a < n; a++) {
      let cf = 1, cc = 1;
      for (let b = 1; b < n; b++) {
        if (m[a][b] === m[a][b - 1]) { cf++; if (cf === 5) p += 3; else if (cf > 5) p++; } else cf = 1;
        if (m[b][a] === m[b - 1][a]) { cc++; if (cc === 5) p += 3; else if (cc > 5) p++; } else cc = 1;
      }
    }
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
    // Figuras parecidas a las esquinas (1:1:3:1:1 con 4 claros al lado) confunden a los lectores: penalidad alta.
    const A = '10111010000', B = '00001011101';
    for (let a = 0; a < n; a++) {
      const fila = '0000' + m[a].map(c => (c ? 1 : 0)).join('') + '0000', col = '0000' + m.map(f => (f[a] ? 1 : 0)).join('') + '0000';
      for (const t of [fila, col]) for (let i = 0; i + 11 <= t.length; i++) { const s = t.substr(i, 11); if (s === A || s === B) p += 40; }
    }
    m.forEach(f => f.forEach(c => { if (c) negros++; }));
    return p + Math.floor(Math.abs(negros * 20 - n * n * 10) / (n * n)) * 10;
  };
  let mejor = 0, menor = Infinity;
  for (let q = 0; q < 8; q++) { aplicar(q); formato(q); const p = penalidad(); if (p < menor) { menor = p; mejor = q; } aplicar(q); }
  aplicar(mejor); formato(mejor);
  return m;
}

function qrSvg(texto, { tam = 120, margen = 2 } = {}) {
  const m = qrMatriz(texto), n = m.length + margen * 2;
  let d = '';
  m.forEach((f, y) => f.forEach((c, x) => { if (c) d += `M${x + margen} ${y + margen}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${tam}" height="${tam}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

module.exports = { qrMatriz, qrSvg };
