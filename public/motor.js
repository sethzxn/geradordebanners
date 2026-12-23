// Motor do gerador: monta o banner em camadas. Medidas sempre em 1600x640; k é a escala de saída.
const W = 1600, H = 640;
const tela2 = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const cx = c => c.getContext('2d', { willReadFrequently: true });
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgb = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lim = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const OSSO = [238, 232, 220], PRETO = [14, 12, 13];
function semente(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- retícula de impressão ---------- */
const PT = 6.2, F = .7071 * 2 * Math.PI / PT;
function reticula(k) { // valor 0..1 do ponto em cada pixel, por tabela
  const n = (W + H) * k + 4, a = new Float32Array(n), b = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) a[i] = Math.cos(i / k * F) / 4 + .5;
  for (let i = -n; i < n; i++) b[i + n] = Math.cos(i / k * F) / 4;
  return (x, y) => a[x + y] + b[x - y + n];
}
const cob = (d, t, k) => { const v = (d - t) * 3.2 * k + .5; return v < 0 ? 0 : v > 1 ? 1 : v; }; // borda suave do ponto

/* ---------- utilidades de imagem ---------- */
function borra(a, w, h, s) { // três médias móveis = desfoque gaussiano
  let r = Math.max(1, Math.round(s * .95)), A = a, B = new Float32Array(a.length);
  for (let p = 0; p < 2; p++) {
    for (let y = 0; y < h; y++) { let o = y * w, sm = A[o] * (r + 1); for (let i = 1; i <= r; i++) sm += A[o + Math.min(i, w - 1)]; for (let x = 0; x < w; x++) { B[o + x] = sm / (2 * r + 1); sm += A[o + Math.min(x + r + 1, w - 1)] - A[o + Math.max(x - r, 0)]; } }
    const C = p ? A : new Float32Array(a.length);
    for (let x = 0; x < w; x++) { let sm = B[x] * (r + 1); for (let i = 1; i <= r; i++) sm += B[Math.min(i, h - 1) * w + x]; for (let y = 0; y < h; y++) { C[y * w + x] = sm / (2 * r + 1); sm += B[Math.min(y + r + 1, h - 1) * w + x] - B[Math.max(y - r, 0) * w + x]; } }
    A = C;
  }
  return A;
}
function distancia(m, w, h) { // distância exata até a silhueta (m: alfa 0..255)
  const INF = 1e9, d = new Float32Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float32Array(n + 1), f = new Float32Array(n);
  for (let i = 0; i < d.length; i++) d[i] = m[i] > 8 ? (1 - m[i] / 255) ** 2 : INF; // a borda parcial vira fração de pixel
  const passa = (o, st, len) => {
    for (let i = 0; i < len; i++) f[i] = d[o + i * st];
    let q = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let i = 1; i < len; i++) { let s; do { const p = v[q]; s = (f[i] + i * i - f[p] - p * p) / (2 * i - 2 * p); } while (s <= z[q] && --q >= 0); q++; if (q < 0) q = 0; v[q] = i; z[q] = q ? s : -INF; z[q + 1] = INF; }
    q = 0; for (let i = 0; i < len; i++) { while (z[q + 1] < i) q++; const p = v[q]; d[o + i * st] = (i - p) * (i - p) + f[p]; }
  };
  for (let x = 0; x < w; x++) passa(x, w, h);
  for (let y = 0; y < h; y++) passa(y * w, 1, w);
  for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]);
  return d;
}
function silhueta(c, pad) { // recorta a caixa útil e mede distâncias
  const w = c.width, h = c.height, D = cx(c).getImageData(0, 0, w, h).data; let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (D[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) return null;
  const X = x0 - pad, Y = y0 - pad, BW = x1 - x0 + 1 + 2 * pad, BH = y1 - y0 + 1 + 2 * pad, m = new Uint8ClampedArray(BW * BH);
  for (let y = Math.max(0, Y); y < Math.min(h, Y + BH); y++) for (let x = Math.max(0, X); x < Math.min(w, X + BW); x++) m[(y - Y) * BW + x - X] = D[(y * w + x) * 4 + 3];
  const dist = distancia(m, BW, BH);
  const pinta = (r, cor) => { const o = tela2(BW, BH), g = cx(o), I = g.createImageData(BW, BH), q = I.data, [R, G, B] = cor; for (let i = 0; i < dist.length; i++) { const a = r <= 0 ? m[i] : lim(r + 1 - dist[i]) * 255; if (a > 0) { const j = i * 4; q[j] = R; q[j + 1] = G; q[j + 2] = B; q[j + 3] = a; } } g.putImageData(I, 0, 0); return o; };
  return { X, Y, w: BW, h: BH, m, pinta };
}
const memoRuido = new Map();
function ruido(k, ex, ey, sd) { // manchas suaves, 0..1
  const id = [k, ex, ey, sd].join(); if (memoRuido.has(id)) return memoRuido.get(id);
  const w = Math.ceil(W / ex) + 2, h = Math.ceil(H / ey) + 2, c = tela2(w, h), g = cx(c), I = g.createImageData(w, h), r = semente(sd);
  for (let i = 0; i < w * h; i++) { const v = r() * 255; I.data.set([v, v, v, 255], i * 4); } g.putImageData(I, 0, 0);
  const o = tela2(W * k, H * k), q = cx(o); q.imageSmoothingEnabled = true; q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, W / ex, H / ey, 0, 0, o.width, o.height);
  const D = q.getImageData(0, 0, o.width, o.height).data, a = new Float32Array(o.width * o.height); for (let i = 0; i < a.length; i++) a[i] = D[i * 4] / 255;
  if (memoRuido.size > 14) memoRuido.delete(memoRuido.keys().next().value); memoRuido.set(id, a); return a;
}

/* ---------- cenários aprovados ---------- */
const E = {
  eventos: { nome: 'Eventos', titulo: 'EVENTOS', letra: 'serifa', pessoa: 'barou', pes: [810, 44, 665], cx: [100, 848, 330, 150, 0], cores: ['#CE1420'], rot: ['Cor de destaque'], esc: ['#76101A'], mapa: p => [OSSO, p[0], p.d0], embed: 0, cont: { fio: 1 }, tit: p => ({ face: OSSO, meia: null, lado: null }), mudo: 'leao' },
  jornal: { nome: 'Jornal', titulo: 'JORNAL', letra: 'recortes', pessoa: 'kunigami', pes: [942, 17, 692], cx: [26, 936, 318, 258, 0], cores: ['#F07F13'], rot: ['Cor de destaque'], esc: ['#A9480A'], mapa: p => [OSSO, p[0], p.d0, [143, 137, 126], PRETO, PRETO], embed: 0, tit: p => ({ face: OSSO, meia: p[0], lado: p.d0 }) },
  treino: { nome: 'Treino', titulo: 'TREINO', letra: 'academia', pessoa: 'treino', pes: [790, 0, 716], cx: [40, 812, 298, 236, -3], cores: ['#F07F13'], rot: ['Cor de destaque'], esc: ['#A9480A'], mapa: p => [OSSO, p[0], p.d0], frente: 1, embed: 0, tit: p => ({ face: OSSO, meia: p[0], lado: p.d0, dx: 1 }) },
  tutorial: { nome: 'Tutorial', titulo: 'Tutorial', letra: 'giz', pessoa: 'ego', pes: [1010, -4, 714], cx: [50, 900, 318, 218, -3], cores: ['#12543F', '#FFD447', '#FF7A5C'], rot: ['Lousa', 'Giz colorido', 'Marcas em X'], esc: ['#0B3528'], cla: ['#2C735C'], mapa: p => [OSSO, p[0], p.d0, p.c0, p[1], p[2]], frente: 1, embed: 0, tit: p => ({ face: [241, 239, 228], meia: p[1], lado: p.d0, dx: 1 }) },
  passe: { nome: 'Passe', titulo: 'Passe', letra: 'dourada', pessoa: 'hiori', pes: [998, 24, 615], cx: [52, 880, 318, 238, -9], cores: ['#4FD3F2', '#F7BE3B', '#0D1430'], rot: ['Faixa', 'Título e prêmios', 'Fundo'], esc: ['#1B7FA8', '#A86A0C'], cla: [null, null, '#1F4F8F'], mapa: p => [OSSO, p[0], p.d0, p[1], p[2], p.c2], embed: 1, tit: p => ({ face: p[1], meia: p.d1, lado: PRETO, luz: mix(p[1], [255, 255, 255], .72) }) },
  ranqueada: { nome: 'Ranqueada', titulo: 'Ranqueada', letra: 'velocidade', pessoa: 'yukimiya', pes: [948, -2, 653], cx: [46, 950, 300, 176, -4], cores: ['#6A2BE8', '#FF5A1F'], rot: ['Cor principal', 'Cor de apoio'], esc: ['#2B0F6B'], cla: ['#B48CFF'], mapa: p => [OSSO, p[0], p.d0, p.c0, p[1], PRETO], frente: 2, fixo: 1, embed: 0, tit: p => ({ face: OSSO, meia: p.c0, lado: p[1], dx: -1 }) },
  sofascore: { nome: 'Sofascore', titulo: 'Sofascore', letra: 'velocidade', pessoa: 'anri', pes: [1107, 9, 689], cx: [40, 566, 138, 150, -4], cores: ['#2456EE', '#3FE0FF', '#CE1420'], rot: ['Campo', 'Seu time', 'Time rival'], esc: ['#101E52'], cla: ['#6C95FF'], mapa: p => [OSSO, p[0], p.d0, p.c0, p[1], p[2]], embed: 0, cont: { cor: 0, bo: 13 }, tit: p => ({ face: OSSO, meia: p[1], lado: p[0], dx: 1 }), hexa: 1 },
};
function escurece(base, orig, alvo) { // mantém a relação clara/escura do original quando a cor muda
  if (rgb(base) === rgb(orig)) return alvo; const so = orig.reduce((a, b) => a + b) + 1, sa = alvo.reduce((a, b) => a + b), f = sa / so;
  return f <= 1 ? base.map(v => v * f) : mix(base, [255, 255, 255], lim((f - 1) * .55, .12, .6));
}
function paleta(id, cores) {
  const e = E[id], p = cores.map(hex); e.cores.forEach((c, i) => { if (e.esc?.[i]) p['d' + i] = escurece(p[i], hex(c), hex(e.esc[i])); if (e.cla?.[i]) p['c' + i] = escurece(p[i], hex(c), hex(e.cla[i])); }); return p;
}
const imgs = new Map();
const carrega = u => { if (!imgs.has(u)) imgs.set(u, new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { imgs.delete(u); no(new Error(u)); }; i.src = u; })); return imgs.get(u); };
const memoPlaca = new Map();
async function placa(id, tipo, n, cores, k) { // recolore o cenário a partir das camadas de peso
  const ch = [id, tipo, cores.join(), k].join('|'); if (memoPlaca.has(ch)) return memoPlaca.get(ch);
  const P = E[id].mapa(paleta(id, cores)), w = W * k, h = H * k, fs = await Promise.all(Array.from({ length: n }, (_, i) => carrega(`cena/${id}-${tipo}${i}.webp`))), o = tela2(w, h), g = cx(o);
  const Ds = fs.map(f => { g.clearRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(f, 0, 0, w, h); return g.getImageData(0, 0, w, h); });
  const S = Ds[0], A = S.data, B = Ds[1]?.data, d = P.map(c => c.map((v, i) => (v - PRETO[i]) / 255));
  for (let i = 0; i < A.length; i += 4) { if (!A[i + 3]) continue; const a = A[i], b = A[i + 1], c = A[i + 2], e = B ? B[i] : 0, f = B ? B[i + 1] : 0, q = B ? B[i + 2] : 0;
    for (let j = 0; j < 3; j++) A[i + j] = PRETO[j] + a * d[0][j] + b * d[1][j] + c * d[2][j] + (B ? e * d[3][j] + f * d[4][j] + q * d[5][j] : 0); }
  g.putImageData(S, 0, 0); if (memoPlaca.size > 8) memoPlaca.delete(memoPlaca.keys().next().value); memoPlaca.set(ch, o); return o;
}

/* ---------- personagem em tinta ---------- */
function hsv(r, g, b) { const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m; let h = 0; if (d) h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, M ? d / M : 0, M / 255]; }
const difH = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
function tinta(c, k, op) { // c: personagem já posicionado no tamanho do banner
  const w = c.width, h = c.height, g = cx(c), I = g.getImageData(0, 0, w, h), D = I.data, N = w * h, t = reticula(k), L = new Float32Array(N), lz = op.luz || 0, ct = 1 + (op.contraste || 0);
  for (let i = 0, j = 0; i < N; i++, j += 4) { const v = D[j + 3] ? (.3 * D[j] + .55 * D[j + 1] + .15 * D[j + 2]) / 255 : .5; L[i] = lim((v - .5) * ct + .5 + lz); }
  const B1 = borra(L, w, h, 3 * k), rs = (op.realces || []).filter(r => r.on !== false).map(r => ({ ...r, cor: hex(r.cor), esc: mix(hex(r.cor), PRETO, .5), sm: Math.max(.2, r.s * .52) }));
  const mapa = rs.length ? new Uint8Array(N) : null;
  if (mapa) { // mapa das áreas coloridas, com limites de claro e escuro de cada uma
    const hist = rs.map(() => new Uint32Array(256));
    for (let i = 0, j = 0; i < N; i++, j += 4) { if (D[j + 3] < 40) continue; const [hh, s, v] = hsv(D[j], D[j + 1], D[j + 2]); if (v < .16) continue;
      for (let q = 0; q < rs.length; q++) if (difH(hh, rs[q].h) < (rs[q].tol || 20) && s > rs[q].sm) { mapa[i] = q + 1; hist[q][L[i] * 255 | 0]++; break; } }
    rs.forEach((r, q) => { let s = 0, tot = hist[q].reduce((a, b) => a + b, 0) || 1; r.p5 = 0; r.p9 = 1; for (let i = 0, a = 0, b = 0; i < 256; i++) { s += hist[q][i]; if (!a && s > tot * .06) { r.p5 = i / 255; a = 1; } if (!b && s > tot * .93) { r.p9 = i / 255; b = 1; } } if (r.p9 - r.p5 < .12) r.p5 = r.p9 - .12; });
  }
  for (let y = 0, i = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, i++, j += 4) {
    if (!D[j + 3]) continue; const l = L[i], lf = l + .6 * (l - B1[i]), T = t(x, y); let R, G, B; const q = mapa ? mapa[i] : 0;
    if (q) { const r = rs[q - 1], n = (l + .5 * (l - B1[i]) - r.p5) / (r.p9 - r.p5), br = lim((n - 1.22) * 9), md = lim((cob(lim((n - .30) / .34), T, k))), es = lim((n + .06) * 12);
      const c0 = PRETO, m0 = [0, 1, 2].map(z => c0[z] + (r.esc[z] - c0[z]) * es); R = m0[0] + (r.cor[0] - m0[0]) * md; G = m0[1] + (r.cor[1] - m0[1]) * md; B = m0[2] + (r.cor[2] - m0[2]) * md; R += (OSSO[0] - R) * br; G += (OSSO[1] - G) * br; B += (OSSO[2] - B) * br;
    } else { let a;
      if (lf > .34) a = Math.max(lim((lf - .72) * 25), cob(lim((lf - .22) / .6, .1, .82), T, k)) * lim((lf - .33) * 40);
      else { const lt = l + 1.5 * (l - B1[i]); a = B1[i] - l > .022 ? 0 : cob(lim((lt - .155) / .36, 0, .2), T, k) * lim((lt - .16) * 60); }
      R = PRETO[0] + (OSSO[0] - PRETO[0]) * a; G = PRETO[1] + (OSSO[1] - PRETO[1]) * a; B = PRETO[2] + (OSSO[2] - PRETO[2]) * a; }
    D[j] = R; D[j + 1] = G; D[j + 2] = B;
  }
  g.putImageData(I, 0, 0); return c;
}
function coresDominantes(c) { // sugere até 3 cores do personagem, sem contar a pele
  const s = Math.min(1, 260 / Math.max(c.width, c.height)), m = tela2(c.width * s, c.height * s), g = cx(m); g.drawImage(c, 0, 0, m.width, m.height); const D = g.getImageData(0, 0, m.width, m.height).data, b = Array.from({ length: 24 }, () => [0, 0, 0, 0, 0]); let tot = 0;
  for (let j = 0; j < D.length; j += 4) { if (D[j + 3] < 200) continue; tot++; const [h, S, v] = hsv(D[j], D[j + 1], D[j + 2]); if (S < .3 || v < .28 || (h > 6 && h < 48 && S < .58)) continue; const q = b[Math.round(h / 15) % 24]; q[0]++; q[1] += D[j]; q[2] += D[j + 1]; q[3] += D[j + 2]; q[4] += S; }
  const r = []; for (let n = 0; n < 3; n++) { let best = -1; b.forEach((q, i) => { if (q[0] > tot * .035 && (best < 0 || q[0] > b[best][0])) best = i; }); if (best < 0) break; const q = b[best], cor = [1, 2, 3].map(i => q[i] / q[0]), [h, S, v] = hsv(...cor); r.push({ h, s: S, tol: 22, cor: rgb(viva(h, S, v)) }); for (const d of [-1, 0, 1]) b[(best + d + 24) % 24] = [0, 0, 0, 0, 0]; }
  return r;
}
function viva(h, s, v) { s = lim(s * 1.25, .55, .95); v = lim(v * 1.2, .72, .98); const f = n => { const q = (n + h / 60) % 6; return (v - v * s * Math.max(0, Math.min(q, 4 - q, 1))) * 255; }; return [f(5), f(3), f(1)]; }

/* ---------- letras ---------- */
const LETRAS = {
  velocidade: { nome: 'Velocidade', f: 'racing-sans-one', gap: 5, skew: -8, caps: 1.12, giro: null, kern: { fa: -24, fo: -20, fe: -20 } },
  recortes: { nome: 'Recortes' },
  dourada: { nome: 'Adesivo cursivo', f: 'shrikhand', gap: -14, skew: 0, caps: 1.05 },
  academia: { nome: 'Academia', f: 'black-ops-one', gap: 8, skew: 0, caps: 1, giro: [-1, 1, 0, 1, -1, 0], alta: 1 },
  giz: { nome: 'Marcador', f: 'permanent-marker', gap: 8, skew: 0, caps: 1.12, giro: [-3, 2, -1, 2, -2, 2, -2, 1] },
  adesivo: { nome: 'Adesivo gordo', f: 'lilita-one', gap: 4, skew: 0, caps: 1.08, giro: [-2, 2, -1, 1, -2, 2, -1] },
  serifa: { nome: 'Serifa afiada', f: 'cinzel', gap: 7, skew: 0, alta: 1 },
};
const CARTAS = ['abril-fatface', 'alfa-slab-one', 'playfair-display', 'rubik-mono-one', 'ultra', 'special-elite', 'bowlby-one'];
const FONTES = [...new Set([...Object.values(LETRAS).map(l => l.f).filter(Boolean), ...CARTAS, 'russo-one'])];
const fontes = Promise.all(FONTES.map(n => new FontFace(n, `url(fontes/${n}.woff2)`).load().then(f => document.fonts.add(f))));
const med = cx(tela2(8, 8));
function caixa(ch, f) { med.font = `1000px "${f}"`; med.textBaseline = 'alphabetic'; med.textAlign = 'left'; const m = med.measureText(ch); return { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, t: m.actualBoundingBoxAscent, b: -m.actualBoundingBoxDescent, a: m.width }; }
function escreve(txt, L, [x0, x1, cy, alt, ang], k) { // desenha o texto encaixado na caixa e devolve a máscara
  const o = tela2(W * k, H * k), g = cx(o), chs = [...txt], pal = chs.length > 1 && L.f === 'cinzel', cs = chs.map((c, i) => c === ' ' ? null : { c, b: caixa(c, L.f), e: pal ? (i === 0 || i === chs.length - 1 ? 1.34 : 1) : (i === 0 ? L.caps || 1 : 1) });
  const sem = /[ÁÂÃÀÉÊÍÓÔÕÚ]/, ref = caixa(/[a-z]/.test(txt) && !L.alta ? 'S' : 'E', L.f), topo = Math.max(ref.t, ...cs.filter(q => q && !sem.test(q.c)).map(q => q.b.t)), K = i => L.kern?.[chs[i] + chs[i + 1]] || 0;
  let larg = 0, fixo = 0; cs.forEach((q, i) => { larg += q ? (q.b.r - q.b.l) * q.e : 260; if (i < cs.length - 1) fixo += L.gap + K(i); });
  let sx = (x1 - x0 - fixo) / larg; const sy = alt / topo; let off = 0; if (sx > sy * 1.25) { const n = sy * 1.25; off = (x1 - x0 - (larg * n + fixo)) / 2; sx = n; }
  const base = cy + alt / 2, mx = (x0 + x1) / 2; let x = x0 + off; const pos = []; g.scale(k, k); g.translate(mx, cy); g.rotate(ang * Math.PI / 180); g.translate(0, alt / 2); g.transform(1, 0, Math.tan(L.skew * Math.PI / 180), 1, 0, 0); g.translate(-mx, -base); g.fillStyle = '#fff'; g.font = `1000px "${L.f}"`;
  cs.forEach((q, i) => { if (!q) { x += 260 * sx + L.gap; return; } const lw = (q.b.r - q.b.l) * q.e * sx, y = base + (pal && q.e > 1 ? alt * .143 : 0); g.save(); g.translate(x + lw / 2, y - alt / 2); if (L.giro) g.rotate(L.giro[i % L.giro.length] * Math.PI / 180); g.translate(0, alt / 2); g.scale(sx * q.e, sy * q.e); g.fillText(q.c, -(q.b.l + q.b.r) / 2, 0); g.restore(); pos.push([x, x + lw, y - alt * q.e, y, q.c]); x += lw + L.gap + K(i); });
  if (pal && pos.length) laminas(g, pos, cy);
  o.pos = pos; return o;
}
function laminas(g, pos, cy) { // pontas afiadas e estrelas da letra do Eventos
  const A = pos[0], B = pos[pos.length - 1], reta = /[BDEFHIKLMNPRTUVWXYZÉÊÍÚ]/, ponta = (x, y, s, v, r) => { const p = new Path2D(), i = r ? 12 : 34, j = r ? y + v * -16 : y; p.moveTo(x - s * (i + 26), j); p.lineTo(x - s * 4, j); p.quadraticCurveTo(x + s * 38, j + v * 2, x + s * 84, j + v * (v < 0 ? 12 : 34)); p.quadraticCurveTo(x + s * 30, j - v * 15, x - s * (i), j - v * 18); p.closePath(); g.fill(p); };
  const rA = !reta.test(A[4]), rB = !reta.test(B[4]); ponta(A[0] + (rA ? 34 : 0), A[2], -1, -1, rA); ponta(A[0] + (rA ? 34 : 0), A[3], -1, 1, rA); ponta(B[1] - (rB ? 30 : 0), B[2], 1, -1, rB); ponta(B[1] - (rB ? 30 : 0), B[3], 1, 1, rB);
  for (const [x, l, r] of [[A[0] - 74, 74, 56], [B[1] + 74, 56, 34]]) { const d = 15, p = new Path2D(), u = 60; p.moveTo(x - l, cy); p.quadraticCurveTo(x - d, cy - d * .35, x - d * .62, cy - d * .62); p.quadraticCurveTo(x - d * .35, cy - d, x, cy - u); p.quadraticCurveTo(x + d * .35, cy - d, x + d * .62, cy - d * .62); p.quadraticCurveTo(x + d, cy - d * .35, x + r, cy); p.quadraticCurveTo(x + d, cy + d * .35, x + d * .62, cy + d * .62); p.quadraticCurveTo(x + d * .35, cy + d, x, cy + u); p.quadraticCurveTo(x - d * .35, cy + d, x - d * .62, cy + d * .62); p.quadraticCurveTo(x - d, cy + d * .35, x - l, cy); p.closePath(); p.moveTo(x - 9, cy); p.lineTo(x, cy + 9); p.lineTo(x + 9, cy); p.lineTo(x, cy - 9); p.closePath(); g.fill(p, 'evenodd'); }
}
function titulo(g, txt, tipo, cxa, C, k, letra = tipo) {
  if (!txt.trim()) return; const L = LETRAS[letra]; if (L.alta) txt = txt.toLocaleUpperCase('pt-BR'); if (letra === 'recortes') return recortes(g, txt, cxa, C, k);
  const [x0, x1, cy, alt, ang] = cxa, esc = Math.min(1, alt / 170), M = mascara(txt, letra, cxa, k), S = silhueta(M, Math.ceil(44 * k)); if (!S) return;
  const mx = (x0 + x1) / 2, inc = Math.tan(ang * Math.PI / 180), T = reticula(k), lado = C.lado || mix(C.meia || C.face, PRETO, .55), meia = C.meia || C.face, dx = C.dx || 1;
  const poe = (r, cor, ox = 0, oy = 0) => g.drawImage(S.pinta(r * k, cor), S.X + ox * k, S.Y + oy * k), fio = (r, cor, n, ax, ay) => { const c = S.pinta(r * k, cor), p = Math.max(1, Math.round(n * k)); for (let q = p; q > 0; q--) g.drawImage(c, S.X + q * ax, S.Y + q * ay); };
  let engorda = 0, cor;
  const ex = 12 * esc, seco1 = () => { const a = ruido(k, 26, 2.2, 4), b = ruido(k, 7, 1.6, 5), z = ruido(k, 150, 90, 6); return i => a[i] * .6 + b[i] * .4 > .98 - .34 * z[i]; };
  if (tipo === 'serifa') { poe(6.5, PRETO); const s = seco1(); cor = (x, y, i) => s(i) ? PRETO : C.face; }
  if (tipo === 'velocidade') { fio(13, PRETO, ex, dx, 1); fio(8, lado, ex, dx, 1); poe(9, PRETO); engorda = 2.2; const a = ruido(k, 130, 1.8, 31), b = ruido(k, 40, 1.2, 32); cor = (x, y, i, X, Y) => { if (a[i] * .6 + b[i] * .4 > .72) return PRETO; const c = cy + alt * .1 + (X - mx) * inc; return mix(C.face, meia, Y > c ? cob(lim((Y - c) / (alt * .5), 0, .66), T(x, y), k) : 0); }; }
  if (tipo === 'academia') { fio(6, PRETO, ex, 1, 1); fio(5, lado, ex, 1, 1); poe(6, PRETO); const s = seco1(); cor = (x, y, i, X, Y) => { if (s(i)) return PRETO; const c = cy + (X - mx) * inc; return mix(C.face, meia, Y > c ? 1 : Y > c - alt * .15 ? cob((Y - c + alt * .15) / (alt * .17), T(x, y), k) : 0); }; }
  if (tipo === 'giz') { engorda = 4.5; poe(4.5, C.lado || mix(PRETO, C.face, .1), 9 * esc, 8 * esc); const a = ruido(k, 1.7, 1.7, 21), b = ruido(k, 16, 2.2, 22), f = mix(C.face, lado, .22); cor = (x, y, i) => a[i] * .5 + b[i] * .5 > .56 ? f : C.face; }
  if (tipo === 'dourada') { fio(28 * esc, PRETO, 18 * esc, -.6, 1); poe(31 * esc, PRETO); poe(22 * esc, OSSO); poe(15 * esc, PRETO); engorda = 3 * esc; const luz = C.luz || mix(C.face, [255, 255, 255], .7), bx = [[.27, 26], [.32, 9], [.74, 26], [.79, 9]].map(([p, l]) => [x0 + (x1 - x0) * p + cy * .45, l * esc / 2]); const som = C.meia && C.luz ? C.meia : mix(C.face, PRETO, .35); cor = (x, y, i, X, Y) => { for (const [b, l] of bx) if (Math.abs(X + Y * .45 - b) < l) return luz; const c = cy + (X - mx) * inc, t = T(x, y); return Y > c + 10 ? mix(C.face, som, cob(lim((Y - c - 10) / (alt * .63), 0, .62), t, k)) : mix(C.face, luz, cob(lim((c - 6 - Y) / (alt * .46), 0, .75), t, k)); }; }
  if (tipo === 'adesivo') { fio(17 * esc + 3, lado, ex, .5, 1); poe(16 * esc + 6, PRETO); poe(17 * esc, OSSO); poe(10 * esc, PRETO); engorda = 2; const b = C.meia || C.face; cor = (x, y, i, X, Y) => { const c = cy + (X - mx) * inc; return mix(b, OSSO, Y < c ? cob(lim((c - Y) / (alt * .4)), T(x, y), k) : 0); }; }
  const o = S.pinta(engorda * k, C.face), q = cx(o), I = q.getImageData(0, 0, S.w, S.h), D = I.data, FW = W * k, FH = H * k;
  for (let y = 0; y < S.h; y++) { const Y = y + S.Y; if (Y < 0 || Y >= FH) continue; for (let x = 0; x < S.w; x++) { const j = (y * S.w + x) * 4; if (!D[j + 3]) continue; const X = x + S.X; if (X < 0 || X >= FW) continue; const c = cor(X, Y, Y * FW + X, X / k, Y / k); D[j] = c[0]; D[j + 1] = c[1]; D[j + 2] = c[2]; } }
  q.putImageData(I, 0, 0); g.drawImage(o, S.X, S.Y);
}
function recortes(g, txt, [x0, x1, cy, alt, ang], C, k) {
  const chs = [...txt], n = chs.length, a = C.meia || C.face, e = C.lado && C.meia ? C.lado : mix(a, PRETO, .4), CO = [[PRETO, OSSO], [a, PRETO], [OSSO, PRETO], [PRETO, a], [OSSO, e], [a, OSSO]], G = [-4, 3, -2, 3, -3, 3], r = semente(70), gap = Math.max(3, 9 - n * .6), cw = Math.min((x1 - x0 - gap * (n - 1)) / n, alt * .8), tot = cw * n + gap * (n - 1), bx = x0 + (x1 - x0 - tot) / 2, f = Math.min(1, cw / 110);
  g.save(); g.scale(k, k); g.translate((x0 + x1) / 2, cy); g.rotate(ang * Math.PI / 180); g.translate(-(x0 + x1) / 2, -cy);
  chs.forEach((ch, i) => { const h0 = r(), h1 = r(), h2 = r(), h3 = r(); if (ch === ' ') return; const ft = CARTAS[(i * (n > 6 ? 5 : 1) + (n > 6 ? 1 : 0)) % CARTAS.length], [cf, ct] = CO[i % 6], hh = alt / 2 * (1 - (i % 2) * .13 - h0 * .04), hw = cw / 2; g.save(); g.translate(bx + i * (cw + gap) + hw, cy + (i % 2 ? 6 : -2) * f); g.rotate(G[i % 6] * Math.PI / 180);
    const p = new Path2D(); [[-hw, -hh], [(h1 - .5) * .6 * hw, -hh - h2 * 7 * f], [hw, -hh + (h3 - .5) * 12 * f], [hw + (h1 * 8 - 3) * f, 0], [hw - h2 * 7 * f, hh], [0, hh + (h3 * 8 - 2) * f], [-hw + h0 * 7 * f, hh]].forEach((q, j) => j ? p.lineTo(...q) : p.moveTo(...q)); p.closePath();
    g.lineJoin = 'round'; g.save(); g.translate(9 * f, 7 * f); g.fillStyle = g.strokeStyle = rgb(PRETO); g.lineWidth = 6 * f; g.fill(p); g.stroke(p); g.restore(); g.strokeStyle = '#FBF8F1'; g.lineWidth = 7 * f; g.stroke(p); g.strokeStyle = rgb(PRETO); g.lineWidth = 2.4 * f; g.stroke(p); g.fillStyle = rgb(cf); g.fill(p);
    const b = caixa(ch, ft), m = Math.max(6, 20 * f), sy = (2 * hh - 2 * m) / Math.max(b.t - b.b, 1), sx = Math.min((2 * hw - 2 * m * .8) / Math.max(b.r - b.l, 1), sy * 1.15), s2 = Math.min(sy, sx * 2.6); g.scale(sx, s2); g.font = `1000px "${ft}"`; g.fillStyle = rgb(ct); g.fillText(ch, -(b.l + b.r) / 2, (b.t + b.b) / 2); g.restore(); });
  g.restore();
}

/* ---------- hexágono de atributos ---------- */
function hexagono(g, st, P, k) {
  const RX = 846, RY = 322, RR = 200, pt = (r, i) => [RX + r * Math.sin(i * Math.PI / 3), RY - r * Math.cos(i * Math.PI / 3)], ph = r => pol([0, 1, 2, 3, 4, 5].map(i => pt(r, i))), pol = a => { const p = new Path2D(); a.forEach((q, i) => i ? p.lineTo(...q) : p.moveTo(...q)); p.closePath(); return p; };
  const risca = (p, w, c) => { g.lineWidth = w; g.strokeStyle = rgb(c); g.stroke(p); }, enche = (p, c) => { g.fillStyle = rgb(c); g.fill(p); }, A = P[0], esc = mix(A, PRETO, .45), esc2 = mix(A, PRETO, .62), cla = P.c0, T = P[1], V = P[2];
  g.save(); g.scale(k, k); g.lineJoin = 'round'; const fo = ph(RR + 20); risca(fo, 18, PRETO); risca(fo, 7, OSSO); enche(fo, PRETO); [1, .8, .6, .4, .2].forEach((r, i) => enche(ph(RR * r), i % 2 ? esc2 : esc)); [.2, .4, .6, .8, 1].forEach(r => risca(ph(RR * r), r < 1 ? 2.4 : 4.5, cla)); for (let i = 0; i < 6; i++) { const p = new Path2D(); p.moveTo(RX, RY); p.lineTo(...pt(RR, i)); risca(p, 2.4, cla); }
  const dado = st.map((s, i) => pt(RR * lim((s[1] - 40) / 60, .06, 1), i)), pd = pol(dado); enche(pd, T);
  const w = Math.round(2 * RR * k), o = tela2(w, w), q = cx(o), I = q.createImageData(w, w), t = reticula(k), X0 = Math.round((RX - RR) * k), Y0 = Math.round((RY - RR) * k); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x / k - RR, y / k - RR) / RR, a = cob(lim(.6 - d * .75, 0, .55), t(x + X0, y + Y0), k); if (a) I.data.set([A[0], A[1], A[2], a * 255], (y * w + x) * 4); } q.putImageData(I, 0, 0);
  g.save(); g.clip(pd); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(o, X0, Y0); g.restore(); risca(pd, 7, OSSO); dado.forEach(([x, y]) => { for (const [r, c] of [[14, PRETO], [9.5, OSSO]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = rgb(c); g.fill(); } });
  const mx = Math.max(...st.map(s => s[1])), top = st.map(s => s[1]).sort((a, b) => b - a)[1]; g.textAlign = 'center';
  st.forEach(([n, v], i) => { let [x, y] = pt(RR + (i % 3 ? 20 : 30), i); x += { 1: 4, 2: -2, 4: -2, 5: 10 }[i] || 0; const a = 56, b = 23, p = pol([[x - a + 9, y - b], [x + a + 9, y - b], [x + a - 9, y + b], [x - a - 9, y + b]]), f = v >= top && v >= 80; risca(p, 9, PRETO); risca(p, 3.5, OSSO); enche(p, PRETO); enche(pol([[x + 7, y - b], [x + a + 9, y - b], [x + a - 9, y + b], [x - 11, y + b]]), f ? V : T); g.fillStyle = rgb(OSSO); g.font = '25px "russo-one"'; g.fillText(String(n).slice(0, 4), x - 29, y + 9, 54); g.fillStyle = rgb(f ? OSSO : PRETO); g.font = '31px "russo-one"'; g.fillText(v, x + 27, y + 11, 52); });
  g.restore();
}

/* ---------- montagem ---------- */
let memoPes = { ch: '', o: null };
function figura(p, s, e, P, k) { // personagem: posição, tinta, contorno e sombra
  const ch = JSON.stringify([p.id, p.v, s.x, s.y, s.h, s.flip, s.luz, s.contraste, s.realces, s.bo, s.modo, s.estilo, P, k]); if (memoPes.ch === ch) return memoPes.o;
  const o = tela2(W * k, H * k), g = cx(o), w = s.h * p.c.width / p.c.height; g.imageSmoothingQuality = 'high'; g.setTransform(k, 0, 0, k, 0, 0); if (s.flip) { g.translate(2 * s.x + w, 0); g.scale(-1, 1); } g.drawImage(p.c, s.x, s.y, w, s.h); g.setTransform(1, 0, 0, 1, 0, 0);
  const pad = Math.ceil(26 * k), S = silhueta(o, pad); if (!S) return o; if (s.modo === 'cores') colorido(o, k, s, PRETO, .25); else tinta(o, k, s); const r = tela2(W * k, H * k), q = cx(r), c = e.cont || {}, bo = (s.bo ?? 1) * (c.bo || 15) / 2, put = (rr, cor, x = 0, y = 0) => q.drawImage(S.pinta(rr * k, cor), S.X + x * k, S.Y + y * k);
  // a borda não deve aparecer onde o personagem já sai do quadro
  if (c.fio) { put(7.5, PRETO); if (bo) put(3.2 * (s.bo ?? 1), P[0]); put(1, PRETO); } else { if (bo) { put(bo, PRETO, -9, 9); put(bo, c.cor != null ? P[c.cor] : OSSO); } put(2, PRETO); }
  q.drawImage(o, 0, 0); memoPes = { ch, o: r }; return r;
}
async function monta(s, pessoa, k = 1) {
  if (E[s.estilo].novo) return montaNovo(s, pessoa, k);
  await prontas(s); const e = E[s.estilo], P = paleta(s.estilo, s.cores), o = tela2(W * k, H * k), g = cx(o), n = e.mapa(P).length > 3 ? 2 : 1;
  if (e.mudo && s.semLeao) { const D = g.createImageData(o.width, o.height), t = reticula(k), c = P.d0.map(v => v * .8); for (let y = 0, j = 0; y < o.height; y++) for (let x = 0; x < o.width; x++, j += 4) { const d = Math.hypot((x / k - 1230) / 760, (y / k - 250) / 430), a = cob(lim(.62 - d * .72, 0, .5), t(x, y), k); for (let i = 0; i < 3; i++) D.data[j + i] = PRETO[i] + (c[i] - PRETO[i]) * a; D.data[j + 3] = 255; } g.putImageData(D, 0, 0); }
  else g.drawImage(await placa(s.estilo, 'f', n, s.cores, k), 0, 0);
  await itens(g, s, true, k); if (e.hexa) hexagono(g, s.stats, P, k);
  if (pessoa) g.drawImage(figura(pessoa, s, e, P, k), 0, 0);
  if (e.frente) g.drawImage(await placa(s.estilo, 'p', e.frente === 2 || n === 2 ? 2 : 1, s.cores, k), 0, 0);
  if (e.fixo) { g.imageSmoothingQuality = 'high'; g.drawImage(await carrega(`cena/${s.estilo}-x.webp`), 0, 0, o.width, o.height); }
  const [a, b, c, d, r] = e.cx, tz = s.tit, mw = (b - a) / 2 * tz.z, m = (a + b) / 2 + tz.x, area = [m - mw, m + mw, c + tz.y, d * tz.z, r + tz.r], C = e.tit(P), pr = hex(s.cores[0]); if (s.corT) { C.face = hex(s.corT); } if (s.corT2) { C.meia = hex(s.corT2); C.lado = mix(C.meia, PRETO, .5); }
  const ef = s.efeito || 'auto'; if (ef === 'auto' || s.letra === 'recortes') titulo(g, s.texto, LETRAS[s.letra].simples ? (e.letra === 'recortes' ? 'academia' : e.letra) : s.letra, area, C, k, s.letra); else if (s.texto.trim()) acabar(g, mascara(s.texto, s.letra, area, k), ef, { a: C.face, b: C.meia || pr, fundo: mix(pr, NG, .4) }, area[3], k);
  await itens(g, s, false, k); acabamento(o, s, k);
  if (k >= 1 && s.grao !== false) { const D = g.getImageData(0, 0, o.width, o.height), q = D.data; let z = 1234567; for (let i = 0; i < q.length; i += 4) { z = Math.imul(z, 1664525) + 1013904223 | 0; const v = ((z >>> 24) - 128) * .034; q[i] += v; q[i + 1] += v; q[i + 2] += v; } g.putImageData(D, 0, 0); }
  return o;
}
