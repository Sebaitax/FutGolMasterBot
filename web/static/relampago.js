// Partido Relámpago (prueba): 3 minutos en tiempo real con las jugadas especiales de tus cartas.
// El motor (sin DOM) corre en el navegador; el servidor arma los equipos (juego/relampago.py) y entrega las copas.
// Todos los números de las especiales vienen del servidor (esp.dura, esp.aguante, esp.radio, esp.bono...).
(() => {
'use strict';
const W = 68, L = 105, PALO = 3.66;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const azar = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mezclar = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
function distSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l, 0, 1);
  return { d: Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y), x: a.x + dx * t, y: a.y + dy * t };
}

// ------------------------------------------------------------------ datos de juego
const LINEA = { GK: 'POR', CB: 'DEF', LB: 'DEF', RB: 'DEF', LWB: 'DEF', RWB: 'DEF', CDM: 'MED', CM: 'MED', CAM: 'MED', LM: 'MED', RM: 'MED', LW: 'DEL', RW: 'DEL', ST: 'DEL', CF: 'DEL' };
const ORDEN = ['POR', 'DEF', 'MED', 'DEL'];
const ROL = { GK: 'POR', CB: 'DEF', LB: 'LAT', RB: 'LAT', LWB: 'LAT', RWB: 'LAT', CDM: 'MCD', CM: 'MED', CAM: 'MED', LM: 'EXT', RM: 'EXT', LW: 'EXT', RW: 'EXT', ST: 'DEL', CF: 'DEL' };
function afinidad(nat, puesto) {   // igual que partidos/motor.py
  if (nat === puesto) return 1;
  const a = LINEA[nat] || 'MED', b = LINEA[puesto] || 'MED';
  if (a === 'POR' || b === 'POR') return 0.25;
  if (a === b) return 0.92;
  return Math.abs(ORDEN.indexOf(a) - ORDEN.indexOf(b)) === 1 ? 0.8 : 0.65;
}
const DIF = { reac: [.5, 1.1], umbral: 2.2 };
const NUMS = [1, 2, 4, 3, 6, 8, 5, 10, 7, 9, 11];

let M = null;
const goalY = t => t === 0 ? 0 : L;
const propioY = t => t === 0 ? L : 0;
const dirA = t => t === 0 ? -1 : 1;

// ------------------------------------------------------------------ armar el partido
function nuevo(datos, opciones = {}) {
  // datos: {yo, rival, duracion} tal como los manda /api/relampago/iniciar
  M = {
    t: 0, dur: opciones.duracion || datos.duracion || 180, fin: false, penales: null, ganador: null,
    goles: [0, 0], tiros: [0, 0], puerta: [0, 0], posT: [0, 0], quites: [0, 0], cartasUsadas: [0, 0],
    en: [4, 4], cambios: [0, 0], eq: [datos.yo, datos.rival], jug: [[], []], banca: [[], []], chem: [0, 0],
    ball: { x: W / 2, y: L / 2, z: 0, owner: null, vuelo: null, vx: 0, vy: 0 }, ef: [], textos: [], pausa: 0, saque: null,
    mazo: [null, null], botSig: [1.5, 1.5], auto: !!opciones.auto, climax: [0, 0], maestras: [0, 0], golesMaestra: [0, 0],
    lento: 0, sacudir: 0, part: [], ondas: [], ultCarta: [null, null], combos: [0, 0], emote: [null, null], jugadas: [],
    goleadores: [], remates: [],
  };
  for (const t of [0, 1]) {
    const eq = M.eq[t];
    eq.puestos = eq.titulares.map(j => j.puesto);
    M.jug[t] = eq.titulares.map((d, i) => crearJugador(d, t, i));
    M.banca[t] = eq.banca.map(d => d);
    M.chem[t] = eq.quimica || 45;
    M.mazo[t] = crearMazo(t);
  }
  saqueInicial(Math.random() < .5 ? 0 : 1);
  return M;
}
function crearJugador(d, t, slot, dorsal) {
  const p = { id: d.id ?? `${t}-${slot}-${Math.random()}`, datos: d, nombre: d.nombre, render: d.render, ovr: d.ovr, pos: d.pos,
    team: t, slot, num: dorsal || NUMS[slot] || slot + 1, rasgo: d.rasgo ? d.rasgo.clave : null, quim: d.quimica || 1,
    x: 0, y: 0, tx: 0, ty: 0, sta: 100, dec: 0, aturdido: 0, recibir: false, corre: 0, goles: 0 };
  ponerEnPuesto(p, M.eq[t].puestos[slot]);
  return p;
}
function ponerEnPuesto(p, puesto) {
  const d = p.datos, s = d.stats || {};
  p.puesto = puesto; p.rol = ROL[puesto] || 'MED';
  p.afin = afinidad(d.pos, puesto);
  if (d.arquero) { p.pac = p.dri = p.pas = p.sho = p.def = 30; p.gk = d.ovr; p.phy = 60; }
  else { p.pac = s.PAC || 60; p.dri = s.DRI || 60; p.pas = s.PAS || 60; p.sho = s.SHO || 60; p.def = s.DEF || 60; p.phy = s.PHY || 60; p.gk = 20; }
  p.esp = d.especial && d.puesto === puesto ? d.especial : (d.especiales || {})[p.rol] || d.especial;
}
function base(p) {
  const [cx, cy] = M.eq[p.team].coordenadas[p.slot];
  const d = (100 - cy) / 100 * 0.74;      // profundidad desde el propio arco
  return p.team === 0 ? { x: cx / 100 * W, y: L * (1 - d) } : { x: W - cx / 100 * W, y: L * d };
}
function crearMazo(t) {
  const cartas = M.jug[t].map((p, i) => ({ tipo: p.esp.tipo, slot: i }));
  cartas.push({ tipo: 'arenga', slot: M.eq[t].capitan }, { tipo: 'presion', slot: null });
  mezclar(cartas);
  return { mano: cartas.splice(0, 4), cola: cartas };
}
function espDe(t, c) {
  if (c.tipo === 'arenga') return M.eq[t].arenga;
  if (c.tipo === 'presion') return M.eq[t].presion;
  return M.jug[t][c.slot].esp;
}
function saqueInicial(t) {
  for (const eq of [0, 1]) for (const p of M.jug[eq]) {
    const b = base(p);
    p.x = b.x; p.y = eq === 0 ? Math.max(b.y, L / 2 + 2) : Math.min(b.y, L / 2 - 2);
    p.aturdido = 0; p.recibir = false;
  }
  const b = M.ball;
  b.x = W / 2; b.y = L / 2; b.z = 0; b.vuelo = null; b.vx = b.vy = 0;
  const saca = M.jug[t].filter(p => p.rol !== 'POR').sort((a, c) => dist(a, b) - dist(c, b))[0];
  saca.x = W / 2; saca.y = L / 2 - dirA(t) * 1;
  darBalon(saca); saca.dec = 1.0;
}

const activo = (t, tipo) => M.ef.find(e => e.team === t && e.tipo === tipo && e.hasta > M.t);
const arquero = t => M.jug[t].find(p => p.rol === 'POR');
function factor(p) {
  const ar = activo(p.team, 'arenga');
  return (0.55 + 0.45 * p.sta / 100) * p.afin * p.quim * (ar ? 1 + ar.esp.bono : 1);
}
const stat = (p, k) => p[k] * factor(p);
const velocidad = p => (3.6 + p.pac / 100 * 3.6) * factor(p) * (p.rasgo === 'PAC' ? 1.08 : 1);
function posesion() { const b = M.ball; return b.owner ? b.owner.team : b.vuelo ? b.vuelo.team : null; }
function texto(txt, x, y, color = '#fff', grande = false) { M.textos.push({ txt, x, y, color, grande, ttl: grande ? 1.8 : 1.3 }); }
function jugadorPorId(id) { for (const eq of M.jug) for (const p of eq) if (p.id === id) return p; return null; }
const cargar = (t, n) => { M.climax[t] = Math.min(100, M.climax[t] + n); };

// ------------------------------------------------------------------ jugar cartas
function jugar(t, i, zona) {
  const mz = M.mazo[t], c = mz.mano[i];
  if (!c || M.fin || M.pausa > 0 || M.penales) return false;
  const esp = espDe(t, c);
  const conZona = c.tipo === 'barrida' || c.tipo === 'pase';
  if (M.en[t] < esp.costo || (conZona && !zona)) return false;
  M.en[t] -= esp.costo;
  mz.mano[i] = mz.cola.shift(); mz.cola.push(c);
  M.cartasUsadas[t]++;
  cargar(t, 1.5);
  const p = c.slot != null ? M.jug[t][c.slot] : null;
  if (p && c.tipo !== 'arenga') p.sta = Math.max(0, p.sta - 12 * (1 - M.chem[t] * .003));
  // combo de química: dos cartas seguidas de jugadores del mismo club o país devuelven 1 de energía
  const u = M.ultCarta[t];
  if (p && c.tipo !== 'arenga' && u && M.t - u.t < 2.5) {
    const q = jugadorPorId(u.pid);
    if (q && q !== p && ((q.datos.club && q.datos.club === p.datos.club) || (q.datos.nacion && q.datos.nacion === p.datos.nacion))) {
      M.en[t] = Math.min(10, M.en[t] + 1); M.combos[t]++;
      texto('¡Combo de química! +1', p.x, p.y - 7, '#f2c94c');
    }
  }
  M.ultCarta[t] = p && c.tipo !== 'arenga' ? { t: M.t, pid: p.id } : null;
  const ef = { tipo: c.tipo, team: t, pid: p ? p.id : null, hasta: M.t + (esp.dura || 6), desde: M.t, esp };
  if (conZona) ef.zona = { x: clamp(zona.x, 3, W - 3), y: clamp(zona.y, 3, L - 3), r: c.tipo === 'barrida' ? esp.radio : 7 };
  if (c.tipo === 'desborde') ef.lado = p.x < W / 2 ? -1 : 1;
  if (c.tipo === 'arenga') M.jug[t].forEach(j => j.sta = Math.min(100, j.sta + 8));
  M.ef = M.ef.filter(e => !(e.team === t && e.tipo === c.tipo));
  M.ef.push(ef);
  const donde = ef.zona || (p ? p : { x: W / 2, y: L / 2 });
  texto(esp.nombre, donde.x, donde.y - 3, t === 0 ? '#7dffb6' : '#ff8f88');
  M.ondas.push({ x: donde.x, y: donde.y, ttl: .6, team: t });
  M.jugadas.push({ t, esp, jugador: c.tipo === 'arenga' ? M.jug[t][M.eq[t].capitan] : p, ts: M.t });
  return true;
}

function hacerCambio(t, slot, bi) {
  if (M.cambios[t] >= 3 || M.en[t] < 2 || M.fin || M.penales) return false;
  const sale = M.jug[t][slot], d = M.banca[t][bi];
  if (!d || sale.rol === 'POR') return false;
  M.en[t] -= 2; M.cambios[t]++;
  const nuevo = crearJugador({ ...d, quimica: 1 }, t, slot, 12 + M.cambios[t] + (t ? 20 : 0));
  nuevo.x = sale.x; nuevo.y = sale.y;
  M.jug[t][slot] = nuevo;
  M.banca[t].splice(bi, 1);
  if (M.ball.owner === sale) darBalon(nuevo);
  if (M.ball.vuelo && M.ball.vuelo.recibe === sale) M.ball.vuelo.recibe = nuevo;
  M.ef.forEach(e => { if (e.pid === sale.id) e.pid = nuevo.id; });
  texto(`Entra ${nuevo.nombre}`, nuevo.x, nuevo.y - 3, t === 0 ? '#7dffb6' : '#ff8f88');
  return true;
}

// ------------------------------------------------------------------ jugada maestra
const estrellaDe = t => M.jug[t][M.eq[t].estrella].rol !== 'POR' ? M.jug[t][M.eq[t].estrella]
  : M.jug[t].filter(p => p.rol !== 'POR').sort((a, b) => (b.sho + b.dri + b.pac) - (a.sho + a.dri + a.pac))[0];
function jugarMaestra(t) {
  if (!M || M.climax[t] < 100 || M.fin || M.pausa > 0 || M.penales) return false;
  M.climax[t] = 0; M.maestras[t]++;
  const est = estrellaDe(t), b = M.ball;
  est.sta = Math.min(100, est.sta + 20);
  M.ef = M.ef.filter(e => !(e.team === t && e.tipo === 'maestra'));
  M.ef.push({ tipo: 'maestra', team: t, pid: est.id, hasta: M.t + 8, desde: M.t, esp: { ico: '⭐', nombre: 'Jugada maestra' } });
  if (b.owner && b.owner.team !== t) {
    b.owner.aturdido = 1.2; b.owner = null;
    const dx = est.x - b.x, dy = est.y - b.y, d = Math.hypot(dx, dy) || 1;
    b.vx = dx / d * 11; b.vy = dy / d * 11;
  } else if (b.owner && b.owner !== est) pasar(b.owner, est, { filtrado: true, corte: .3 });
  M.lento = 1.6;
  texto('JUGADA MAESTRA', W / 2, L / 2 - 6, '#f2c94c', true);
  texto(est.nombre, W / 2, L / 2 + 3, '#fff', true);
  M.jugadas.push({ t, esp: { ico: '⭐', nombre: 'Jugada maestra', texto: 'Recibe, encara y define.' }, jugador: est, ts: M.t, maestra: true });
  return true;
}

// ------------------------------------------------------------------ simulación
function paso(dt) {
  if (!M || M.fin) return;
  textosPaso(dt);
  efectosPaso(dt);
  if (M.penales) return penalesPaso(dt);
  if (M.pausa > 0) {
    M.pausa -= dt;
    if (M.pausa <= 0) saqueInicial(M.saque);
    return;
  }
  if (M.lento > 0) { M.lento -= dt; dt *= .45; }
  M.t += dt;
  for (const t of [0, 1]) cargar(t, dt * .22);
  if (M.t >= M.dur) {
    if (M.goles[0] === M.goles[1]) return iniciarPenales();
    return terminar();
  }
  const x2 = M.dur - M.t <= 60 ? 2 : 1;
  for (const t of [0, 1]) M.en[t] = Math.min(10, M.en[t] + dt / 2.8 * x2 * (1 + M.chem[t] * .002));
  for (const t of [0, 1]) if (t === 1 || M.auto) bot(t);
  M.ef = M.ef.filter(e => e.hasta > M.t);
  const pos = posesion(); if (pos != null) M.posT[pos] += dt;
  objetivos();
  mover(dt);
  quites(dt);
  pelota(dt);
}

function objetivos() {
  const b = M.ball, pos = posesion();
  for (const t of [0, 1]) {
    const atk = pos === t, dir = dirA(t), pres = activo(t, 'presion');
    const desplY = clamp((b.y - L / 2) * .55, -28, 28);
    const empuje = atk ? 9 * dir : (pres ? 10 * dir : -3 * dir);
    for (const p of M.jug[t]) {
      p.corre = 0;
      if (p.rol === 'POR') {
        const cerca = Math.abs(b.y - propioY(t)) < 25;
        p.tx = clamp(W / 2 + (b.x - W / 2) * .25, W / 2 - 5, W / 2 + 5);
        p.ty = propioY(t) + dir * (cerca ? 4 : 2.5);
        continue;
      }
      const bs = base(p);
      const sube = atk && (p.rol === 'DEL' || p.rol === 'EXT') ? dir * 6 : atk && p.rol === 'LAT' ? dir * 3 : 0;
      p.tx = clamp(bs.x + (b.x - W / 2) * .3, 2, W - 2);
      p.ty = clamp(bs.y + desplY * .85 + empuje + sube, 3, L - 3);
      // en el último tercio: los extremos se cierran al área y los volantes llegan de frente
      if (atk && Math.abs(b.y - goalY(t)) < 38) {
        if (p.rol === 'EXT') { p.tx += (W / 2 - p.tx) * .45; p.ty = clamp(p.ty + dir * 4, 3, L - 3); }
        if (p.rol === 'MED') p.ty = clamp(p.ty + dir * 8, 3, L - 3);
      }
    }
    for (const e of M.ef) {
      if (e.team !== t) continue;
      const p = jugadorPorId(e.pid); if (!p || p === b.owner) continue;
      if (e.tipo === 'desborde') { p.tx = e.lado < 0 ? 5 : W - 5; p.ty = goalY(t) - dir * 16; p.corre = 1; }
      if (e.tipo === 'remate') { p.tx = W / 2 + (p.x - W / 2) * .3; p.ty = goalY(t) - dir * 13; p.corre = 1; }
      if (e.tipo === 'barrida') { p.tx = e.zona.x; p.ty = e.zona.y; p.corre = 1; }
      if (e.tipo === 'maestra') { p.tx = W / 2 + (p.x - W / 2) * .4; p.ty = goalY(t) - dir * 18; p.corre = 1; }
    }
    if (!atk) {
      // marca: defensores y volante defensivo se pegan al atacante más cercano de su zona (del lado de su arco)
      const marcados = new Set();
      for (const p of M.jug[t]) {
        if (!['DEF', 'MCD', 'LAT'].includes(p.rol)) continue;
        let rival = null, md = 14;
        for (const o of M.jug[1 - t]) {
          if (o === b.owner || o.rol === 'POR' || marcados.has(o)) continue;
          const d = Math.hypot(o.x - p.tx, o.y - p.ty);
          if (d < md) { md = d; rival = o; }
        }
        if (rival) {
          marcados.add(rival);
          const mx = rival.x, my = rival.y - dir * 1.6;          // entre el atacante y su arco
          p.tx += (mx - p.tx) * .7; p.ty += (my - p.ty) * .7;
        }
      }
      const objetivo = b.owner || (!b.vuelo ? b : null);
      if (objetivo) {
        const n = pres ? 2 : 1;
        M.jug[t].filter(p => p.rol !== 'POR' && p.aturdido <= 0).sort((a, c) => dist(a, objetivo) - dist(c, objetivo))
          .slice(0, n).forEach(p => { p.tx = objetivo.x; p.ty = objetivo.y; p.corre = 1; });
      }
    }
    for (const p of M.jug[t]) if (p.recibir && b.vuelo) { p.tx = b.vuelo.a.x; p.ty = b.vuelo.a.y; p.corre = 1; }
  }
  if (!b.owner && !b.vuelo) for (const t of [0, 1]) {
    const p = M.jug[t].filter(j => j.aturdido <= 0).sort((a, c) => dist(a, b) - dist(c, b))[0];
    if (p) { p.tx = b.x; p.ty = b.y; p.corre = 1; }
  }
}

function mover(dt) {
  const b = M.ball;
  for (const t of [0, 1]) for (const p of M.jug[t]) {
    if (p.aturdido > 0) p.aturdido -= dt;
    let avance;
    if (p === b.owner) avance = conducir(p, dt);
    else {
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
      const sp = velocidad(p) * (p.corre ? 1.05 : .72) * (p.aturdido > 0 ? .4 : 1);
      avance = Math.min(d, sp * dt);
      if (d > .01) { p.x += dx / d * avance; p.y += dy / d * avance; }
    }
    p.x = clamp(p.x, 1, W - 1); p.y = clamp(p.y, 1, L - 1);
    if (p.rol !== 'POR') {
      // el físico (FIS) decide cuánto se cansa; el rasgo Pulmón, un 35% menos
      const gasto = avance * .13 * (1.45 - p.phy / 100) * (activo(t, 'presion') ? 1.5 : 1) * (1 - M.chem[t] * .002) * (p.rasgo === 'PHY' ? .65 : 1);
      p.sta = clamp(p.sta - gasto + (avance / dt < 1.6 ? .5 * dt : 0), 0, 100);
    }
  }
}

function conducir(p, dt) {
  const t = p.team, dir = dirA(t), g = { x: W / 2, y: goalY(t) }, dG = dist(p, g), b = M.ball;
  if (p.rol === 'POR') { p.dec -= dt; if (p.dec <= 0) decidir(p); b.x = p.x; b.y = p.y + dir * .9; return 0; }
  const des = activo(t, 'desborde'), ma = activo(t, 'maestra');
  const desbordando = des && des.pid === p.id, estrella = ma && ma.pid === p.id;
  let tx = p.x, ty = p.y + dir * 10;
  if (estrella) tx = p.x + (W / 2 - p.x) * .35;
  else if (desbordando && dG > 22) tx = des.lado < 0 ? 5 : W - 5;
  else if (dG < 32) tx = p.x + (W / 2 - p.x) * .5;
  const opp = cercano(1 - t, p);
  if (opp && dist(opp, p) < 5 && (opp.y - p.y) * dir > 0) tx += (p.x > opp.x ? 1 : -1) * 4;
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
  const avance = velocidad(p) * .8 * (estrella ? 1.3 : desbordando ? 1.15 : 1) * dt;
  p.x += dx / d * avance; p.y += dy / d * avance;
  p.x = clamp(p.x, 1.5, W - 1.5); p.y = clamp(p.y, 1.5, L - 1.5);
  b.x = p.x + dx / d * .9; b.y = p.y + dy / d * .9; b.z = 0;
  p.dec -= dt;
  if (opp && dist(opp, p) < 2.2) p.dec -= dt;
  if (p.dec <= 0) decidir(p);
  return avance;
}
function cercano(t, q) { let m = null, md = 1e9; for (const p of M.jug[t]) { const d = dist(p, q); if (d < md) { md = d; m = p; } } return m; }

function decidir(p) {
  const t = p.team, dir = dirA(t), g = { x: W / 2, y: goalY(t) }, dG = dist(p, g);
  p.dec = p.rol === 'POR' ? .7 : azar(.45, .9);
  const ma = activo(t, 'maestra');
  if (ma) {
    if (ma.pid === p.id) { if (dG < 30) { ma.hasta = 0; return rematar(p, .3, true); } p.dec = .25; return; }
    const est = jugadorPorId(ma.pid);
    if (est) return pasar(p, est, { filtrado: true, corte: .3 });
  }
  const pf = activo(t, 'pase');
  if (pf) {
    const rec = M.jug[t].filter(j => j !== p && j.rol !== 'POR').sort((a, c) => dist(a, pf.zona) - dist(c, pf.zona))[0];
    if (rec) { pf.hasta = 0; return pasar(p, rec, { zona: pf.zona, filtrado: true, corte: pf.esp.corte }); }
  }
  const rm = activo(t, 'remate');
  if (rm && rm.pid === p.id && dG < 32) { rm.hasta = 0; return rematar(p, rm.esp.bono); }
  if (p.rol !== 'POR') {
    // el 9 define adentro del área; los demás también se animan si les queda la pelota cerca
    const marcado = (() => { const o = cercano(1 - t, p); return o ? dist(o, p) : 99; })() < 2;
    if (dG < 19 && Math.random() < (p.rol === 'DEL' ? .5 : .5) * (marcado ? .55 : 1)) return rematar(p, 0);
    if (dG < 27 && Math.random() < (p.rol === 'DEL' ? .12 : .16)) return rematar(p, 0);
  }
  const des = activo(t, 'desborde');
  let mejor = null, mScore = -1e9;
  for (const m of M.jug[t]) {
    if (m === p || (m.rol === 'POR' && p.rol !== 'POR')) continue;
    const d = dist(p, m); if (d > 38 || d < 4) continue;
    const avance = (m.y - p.y) * dir;
    let libre = 9;
    for (const o of M.jug[1 - t]) libre = Math.min(libre, distSeg(o, p, m).d, dist(o, m) * .8);
    let s = avance * .06 + Math.min(libre, 6) * .4 - d * .02;
    // compañero libre cerca del arco (sea quien sea): buena opción; el 9 bien marcado, no tanto
    if (dist(m, { x: W / 2, y: goalY(t) }) < 24 && libre > 3) s += 1;
    if (m.rol === 'DEL' && libre < 2.5) s -= .8;
    if (des && des.pid === m.id) s += 2;
    if (rm && rm.pid === m.id) s += 2.5;
    if (s > mScore) { mScore = s; mejor = m; }
  }
  const apurado = (() => { const o = cercano(1 - t, p); return o ? dist(o, p) : 99; })();
  if (mejor && (p.rol === 'POR' || mScore > 1.3 || (apurado < 2.4 && mScore > .3)) && Math.random() < .85) pasar(p, mejor, {});
}

function pasar(de, a, o) {
  const t = de.team, b = M.ball;
  const destino = o.zona ? { x: o.zona.x, y: o.zona.y } : { x: a.x + (a.tx - a.x) * .25, y: a.y + (a.ty - a.y) * .25 };
  const desde = { x: b.x, y: b.y };
  const reduce = (o.filtrado ? (o.corte ?? .35) : 1) * (de.rasgo === 'PAS' ? .75 : 1);
  let corta = null, punto = null;
  for (const op of mezclar([...M.jug[1 - t]])) {
    const s = distSeg(op, desde, destino);
    if (s.d < 2.6) {
      const r = (2.6 - s.d) / 2.6 * .4 * (stat(op, 'def') / 75) * reduce * (1.2 - stat(de, 'pas') / 250);
      if (Math.random() < r) { corta = op; punto = s; break; }
    }
  }
  const fin = corta ? { x: punto.x, y: punto.y } : destino;
  b.owner = null;
  b.vuelo = { tipo: 'pase', team: t, de: desde, a: fin, t: 0, dur: Math.max(.25, dist(desde, fin) / (o.filtrado ? 24 : 21)), recibe: corta || a, corte: !!corta, pasador: de };
  (corta || a).recibir = true;
}

function rematar(p, extra, maestra = false) {
  const t = p.team, g = { x: W / 2, y: goalY(t) }, d = dist(p, g), por = arquero(1 - t), b = M.ball;
  // TIR del que remata contra la media del arquero; la distancia pesa más que el atributo
  let pg = .05 + (stat(p, 'sho') - 65) / 230 + clamp(1 - d / 32, 0, 1) * .33 - (por ? (stat(por, 'gk') - 65) / 150 : 0) + extra;
  if (!extra && p.rasgo === 'SHO') pg += .03;
  // rematar con un defensor encima: le tapan buena parte del arco
  const encima = cercano(1 - t, p);
  if (encima && encima.rol !== 'POR' && dist(encima, p) < 2.2) pg *= .7;
  if (por && por.rasgo === 'GK') pg -= .05;
  const at = activo(1 - t, 'atajada');
  if (at) { pg -= at.esp.bono; at.hasta = 0; }
  pg = clamp(pg, .03, .8);
  const r = Math.random(), res = r < pg ? 'gol' : r < pg + (1 - pg) * .55 ? 'atajada' : 'afuera';
  let a;
  if (res === 'gol') a = { x: W / 2 + azar(-PALO + .5, PALO - .5), y: goalY(t) + dirA(t) * 1 };
  else if (res === 'atajada') a = { x: por ? por.x + azar(-.8, .8) : W / 2, y: por ? por.y : goalY(t) };
  else a = { x: W / 2 + (Math.random() < .5 ? -1 : 1) * azar(PALO + .8, PALO + 6), y: goalY(t) + dirA(t) * 1 };
  M.tiros[t]++; if (res !== 'afuera') M.puerta[t]++;
  M.remates.push({ t, nombre: p.nombre, rol: p.rol, dist: Math.round(d), res });
  b.owner = null;
  b.vuelo = { tipo: 'tiro', team: t, res, de: { x: b.x, y: b.y }, a, t: 0, dur: Math.max(.3, dist(b, a) / 30), potente: extra > 0, at: !!at, maestra, tirador: p };
  texto(extra > 0 ? `¡${p.nombre} le pega!` : 'Remate', p.x, p.y - 3, '#fff');
}

function quites(dt) {
  const b = M.ball, o = b.owner; if (!o) return;
  const t = 1 - o.team;
  const des = activo(o.team, 'desborde'), bar = activo(t, 'barrida'), pres = activo(t, 'presion'), ma = activo(o.team, 'maestra');
  for (const d of M.jug[t]) {
    if (d.aturdido > 0 || dist(d, o) > 1.8) continue;
    let rate = .6 * stat(d, 'def') / Math.max(30, stat(o, 'dri'));
    if (o.rol === 'POR') rate *= .5;
    if (des && des.pid === o.id) rate /= des.esp.aguante;
    if (ma && ma.pid === o.id) rate /= 3;
    if (o.rasgo === 'DRI') rate /= 1.25;
    if (d.rasgo === 'DEF') rate *= 1.2;
    const enZona = bar && dist(o, bar.zona) < bar.zona.r;
    if (enZona) rate *= bar.pid === d.id ? bar.esp.fuerza + 1 : bar.esp.fuerza;
    if (pres) rate *= 1.3;
    if (Math.random() < rate * dt) {
      M.quites[t]++;
      cargar(t, 7);
      o.aturdido = .8;
      if (Math.random() < .7) { darBalon(d); texto(enZona ? `¡${bar.esp.nombre}!` : '¡Quite!', d.x, d.y - 3, t === 0 ? '#7dffb6' : '#ff8f88'); }
      else { b.owner = null; const a = azar(0, Math.PI * 2); b.vx = Math.cos(a) * 7; b.vy = Math.sin(a) * 7; }
      d.sta = Math.max(0, d.sta - 3);
      return;
    }
  }
}

function darBalon(p) { const b = M.ball; b.owner = p; b.vuelo = null; b.vx = b.vy = 0; p.dec = Math.max(p.dec, azar(.3, .6)); M.jug.flat().forEach(j => j.recibir = false); }

function pelota(dt) {
  const b = M.ball;
  if (b.owner) return;
  if (b.vuelo) {
    const v = b.vuelo; v.t += dt;
    const u = Math.min(1, v.t / v.dur);
    b.x = v.de.x + (v.a.x - v.de.x) * u; b.y = v.de.y + (v.a.y - v.de.y) * u;
    b.z = Math.sin(u * Math.PI) * (v.tipo === 'tiro' ? 1.4 : v.dur > .9 ? 1.6 : .4);
    if (u < 1) return;
    b.vuelo = null; b.z = 0;
    if (v.tipo === 'tiro') {
      if (v.res === 'gol') { if (v.maestra) M.golesMaestra[v.team]++; return gol(v.team, v.tirador); }
      const por = arquero(1 - v.team);
      darBalon(por); por.dec = .9;
      if (v.res === 'atajada') cargar(1 - v.team, 10);
      texto(v.res === 'atajada' ? (v.at ? '¡Atajada heroica!' : '¡Atajada!') : 'Afuera', b.x, b.y + (v.team === 0 ? 4 : -4), '#fff');
    } else {
      const r = v.recibe;
      r.recibir = false;
      if (r && dist(r, b) < 3.5) { darBalon(r); if (v.corte) texto('¡Cortada!', r.x, r.y - 3, r.team === 0 ? '#7dffb6' : '#ff8f88'); }
      else { b.vx = (v.a.x - v.de.x) / v.dur * .25; b.vy = (v.a.y - v.de.y) / v.dur * .25; }
    }
    return;
  }
  b.x += b.vx * dt; b.y += b.vy * dt;
  const roce = Math.pow(.25, dt); b.vx *= roce; b.vy *= roce;
  if (b.x < 1 || b.x > W - 1) { b.vx *= -.5; b.x = clamp(b.x, 1, W - 1); }
  if (b.y < 1 || b.y > L - 1) { b.vy *= -.5; b.y = clamp(b.y, 1, L - 1); }
  let m = null, md = 1.3;
  for (const p of M.jug.flat()) { if (p.aturdido > 0) continue; const d = dist(p, b); if (d < md) { md = d; m = p; } }
  if (m) darBalon(m);
}

function gol(t, tirador) {
  M.goles[t]++;
  if (tirador) { tirador.goles++; M.goleadores.push({ t, nombre: tirador.nombre, minuto: Math.min(90, Math.ceil(M.t / M.dur * 90)) }); }
  texto('¡GOL!', W / 2, L / 2 - 3, t === 0 ? '#2fd07a' : '#ff5f57', true);
  if (tirador) texto(tirador.nombre, W / 2, L / 2 + 5, '#fff', true);
  M.pausa = 2; M.saque = 1 - t;
  cargar(1 - t, 30);
  M.sacudir = .6; M.lento = 0;
  const col = t === 0 ? ['#2fd07a', '#f2c94c', '#ffffff'] : ['#ff5f57', '#f2c94c', '#ffffff'];
  for (let i = 0; i < 60; i++) M.part.push({ x: W / 2 + azar(-6, 6), y: goalY(t), vx: azar(-14, 14), vy: -dirA(t) * azar(6, 26), ttl: azar(1, 1.8), color: col[i % 3], r: azar(.4, .8) });
  if (Math.random() < .55 && typeof setTimeout !== 'undefined') setTimeout(() => { if (M) M.emote[1] = { txt: t === 1 ? ['😎', '👏'][Math.floor(Math.random() * 2)] : ['😱', '😤'][Math.floor(Math.random() * 2)], ttl: 2.4 }; }, 700);
}
function terminar() {
  M.fin = true;
  if (M.ganador == null) M.ganador = M.goles[0] > M.goles[1] ? 0 : M.goles[1] > M.goles[0] ? 1 : null;
  if (typeof API.alTerminar === 'function') API.alTerminar(M);
}
function textosPaso(dt) { M.textos.forEach(x => { x.ttl -= dt; x.y -= dt * (x.grande ? 0 : 2.5); }); M.textos = M.textos.filter(x => x.ttl > 0); }
function efectosPaso(dt) {
  M.sacudir = Math.max(0, M.sacudir - dt);
  M.part.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .97; p.vy *= .97; p.ttl -= dt; });
  M.part = M.part.filter(p => p.ttl > 0);
  M.ondas.forEach(o => o.ttl -= dt); M.ondas = M.ondas.filter(o => o.ttl > 0);
  for (const t of [0, 1]) if (M.emote[t]) { M.emote[t].ttl -= dt; if (M.emote[t].ttl <= 0) M.emote[t] = null; }
}

// ------------------------------------------------------------------ penales: mejor de 3, después muerte súbita
const ladoAzar = () => { const r = Math.random(); return r < .42 ? 'izq' : r < .58 ? 'centro' : 'der'; };
const sumaPen = t => M.penales.g[t].filter(Boolean).length;
function iniciarPenales() {
  M.ef = []; M.lento = 0; M.ball.vuelo = null; M.ball.owner = null; M.ball.vx = M.ball.vy = 0;
  M.penales = { g: [[], []], turno: Math.random() < .5 ? 0 : 1 };
  texto('¡PENALES!', W / 2, L / 2 - 4, '#f2c94c', true);
  texto('Mejor de 3', W / 2, L / 2 + 4, '#fff', true);
  prepararPenal(2.2);
}
function prepararPenal(extra = 0) {
  const P = M.penales, t = P.turno, dir = dirA(t), gy = goalY(t);
  for (const eq of [0, 1]) M.jug[eq].forEach((p, i) => { p.x = W / 2 - 16 + i * 3.2; p.y = L / 2 + (eq === 0 ? 2.5 : -2.5); p.aturdido = 0; });
  const lista = M.jug[t].filter(p => p.rol !== 'POR').sort((a, b) => b.sho - a.sho);
  P.pat = lista[P.g[t].length % lista.length];
  P.por = arquero(1 - t);
  P.pat.x = W / 2; P.pat.y = gy - dir * 12.5;
  P.por.x = W / 2; P.por.y = gy - dir * .8;
  P.punto = { x: W / 2, y: gy - dir * 11 };
  Object.assign(M.ball, { x: P.punto.x, y: P.punto.y, z: 0 });
  P.el = { pat: null, arq: null };
  P.limite = 6 + extra; P.reloj = P.limite;
  P.botT = [azar(.8, 2.2), azar(.8, 2.2)];
  P.fase = 'eligiendo';
}
function elegirPenal(lado) {
  const P = M && M.penales;
  if (!P || P.fase !== 'eligiendo' || M.auto) return false;
  if (P.turno === 0 && !P.el.pat) P.el.pat = lado;
  else if (P.turno === 1 && !P.el.arq) P.el.arq = lado;
  else return false;
  return true;
}
function penalesPaso(dt) {
  const P = M.penales;
  if (P.fase === 'eligiendo') {
    P.reloj -= dt;
    const usado = P.limite - P.reloj;
    const maquinaPatea = M.auto || P.turno === 1, maquinaAtaja = M.auto || P.turno === 0;
    if (maquinaPatea && !P.el.pat && usado > P.botT[0]) P.el.pat = ladoAzar();
    if (maquinaAtaja && !P.el.arq && usado > P.botT[1]) P.el.arq = ladoAzar();
    if (P.reloj <= 0) { P.el.pat = P.el.pat || ladoAzar(); P.el.arq = P.el.arq || ladoAzar(); }
    if (P.el.pat && P.el.arq) resolverPenal();
  } else if (P.fase === 'tiro') {
    P.u = Math.min(1, P.u + dt / .75);
    const e = 1 - Math.pow(1 - P.u, 2);
    M.ball.x = P.desde.x + (P.a.x - P.desde.x) * e; M.ball.y = P.desde.y + (P.a.y - P.desde.y) * e;
    M.ball.z = Math.sin(P.u * Math.PI) * (P.fuera && P.el.pat === 'centro' ? 2.5 : .9);
    P.por.x = W / 2 + (P.tirada - W / 2) * Math.min(1, P.u * 1.6);
    if (P.u >= 1) {
      P.fase = 'res'; P.reloj = 1.3;
      const t = P.turno;
      P.g[t].push(P.gol);
      if (P.gol) {
        texto('¡GOL!', W / 2, L / 2, t === 0 ? '#2fd07a' : '#ff5f57', true); M.sacudir = .35;
        const col = t === 0 ? ['#2fd07a', '#f2c94c', '#fff'] : ['#ff5f57', '#f2c94c', '#fff'];
        for (let i = 0; i < 30; i++) M.part.push({ x: W / 2 + azar(-4, 4), y: goalY(t), vx: azar(-12, 12), vy: -dirA(t) * azar(5, 20), ttl: azar(.8, 1.4), color: col[i % 3], r: azar(.4, .8) });
      } else texto(P.fuera ? (P.el.pat === 'centro' ? '¡Por arriba!' : '¡Afuera!') : '¡ATAJÓ!', W / 2, L / 2, t === 0 ? '#ff5f57' : '#2fd07a', true);
    }
  } else if (P.fase === 'res') {
    P.reloj -= dt;
    if (P.reloj <= 0) siguientePenal();
  }
}
function resolverPenal() {
  const P = M.penales, lp = P.el.pat, la = P.el.arq;
  const atina = clamp(.86 + (P.pat.sho - 70) / 300, .72, .96);
  const ataja = lp === 'centro' ? .9 : clamp(.62 + (P.por.gk - 70) / 200, .5, .82);
  if (lp === la) { P.gol = Math.random() > ataja; P.fuera = false; }
  else { P.gol = Math.random() < atina; P.fuera = !P.gol; }
  const xLado = { izq: W / 2 - 2.6, centro: W / 2, der: W / 2 + 2.6 };
  const t = P.turno, gy = goalY(t), dir = dirA(t);
  P.desde = { x: P.punto.x, y: P.punto.y };
  if (P.fuera) P.a = { x: lp === 'izq' ? W / 2 - PALO - 1.6 : lp === 'der' ? W / 2 + PALO + 1.6 : W / 2, y: gy + dir * 1.5 };
  else if (P.gol) P.a = { x: xLado[lp], y: gy + dir * 1.2 };
  else P.a = { x: xLado[lp], y: gy - dir * .8 };
  P.tirada = xLado[la];
  P.u = 0; P.fase = 'tiro';
}
function siguientePenal() {
  const P = M.penales, a = sumaPen(0), b = sumaPen(1), na = P.g[0].length, nb = P.g[1].length;
  if (na <= 3 && nb <= 3) {
    if (a + (3 - na) < b || b + (3 - nb) < a) return finPenales();
    if (na === 3 && nb === 3 && a !== b) return finPenales();
    if (na === 3 && nb === 3) texto('¡Muerte súbita!', W / 2, L / 2, '#f2c94c', true);
  } else if (na === nb && a !== b) return finPenales();
  P.turno = 1 - P.turno;
  prepararPenal(na === 3 && nb === 3 && a === b ? 1.2 : 0);
}
function finPenales() { M.ganador = sumaPen(0) > sumaPen(1) ? 0 : 1; M.penales.fase = 'fin'; terminar(); }

// ------------------------------------------------------------------ la máquina (también hace brillar tus cartas)
function valorCarta(t, c) {
  const b = M.ball, pos = posesion(), dir = dirA(t), en = M.en[t];
  const enAtaque = Math.abs(goalY(t) - b.y), aMiArco = Math.abs(b.y - propioY(t));
  const rivalDes = activo(1 - t, 'desborde');
  let v = 0, zona = null;
  if (activo(t, c.tipo)) return { v: 0, zona };
  switch (c.tipo) {
    case 'desborde': if (pos === t && enAtaque < 75 && enAtaque > 25) v = 2.4; break;
    case 'pase': if (pos === t && enAtaque > 30) {
      const corredor = M.jug[t].filter(j => j.rol === 'DEL' || j.rol === 'EXT').sort((a, c2) => (a.y - c2.y) * -dir)[0];
      if (corredor) { v = 2.6; zona = { x: clamp(corredor.x, 6, W - 6), y: clamp(corredor.y + dir * 8, 8, L - 8) }; }
    } break;
    case 'remate': if (pos === t && enAtaque < 40) v = 3; break;
    case 'barrida':
      if (rivalDes) { const pr = jugadorPorId(rivalDes.pid); if (pr) { v = 3.4; zona = { x: rivalDes.lado < 0 ? 10 : W - 10, y: clamp(pr.y - dir * 6, 8, L - 8) }; } }
      else if (pos === 1 - t && aMiArco < 50) { v = 2.8; zona = { x: b.x, y: clamp(b.y - dir * 3, 4, L - 4) }; }
      break;
    case 'atajada': if (activo(1 - t, 'remate') || activo(1 - t, 'maestra') || (pos === 1 - t && aMiArco < 28)) v = 3.1; break;
    case 'presion': if (pos === 1 - t && aMiArco > 60) v = 2.3; break;
    case 'arenga': if (en >= 8) v = 2.1; break;
  }
  if (v && en >= 9.5) v += .6;
  return { v, zona };
}
function bot(t) {
  if (M.t < M.botSig[t]) return;
  M.botSig[t] = M.t + azar(...DIF.reac);
  const en = M.en[t], b = M.ball;
  if (M.cambios[t] < 3 && en >= 4) {
    const cansado = M.jug[t].filter(p => p.rol !== 'POR' && p.sta < 32).sort((a, c) => a.sta - c.sta)[0];
    if (cansado && M.banca[t].length) {
      let bi = M.banca[t].findIndex(d => ROL[d.pos] === cansado.rol); if (bi < 0) bi = M.banca[t].findIndex(d => !d.arquero);
      if (bi >= 0 && hacerCambio(t, cansado.slot, bi)) return;
    }
  }
  if (M.climax[t] >= 100 && (posesion() === t || (b.y - L / 2) * dirA(t) > 0) && jugarMaestra(t)) return;
  let mejor = null, mv = 0;
  M.mazo[t].mano.forEach((c, i) => {
    if (espDe(t, c).costo > en) return;
    const { v, zona } = valorCarta(t, c);
    if (v > mv) { mv = v; mejor = { i, zona }; }
  });
  if (mejor && mv >= DIF.umbral) jugar(t, mejor.i, mejor.zona);
}

const API = {
  W, L, PALO, nuevo, paso, jugar, jugarMaestra, hacerCambio, elegirPenal, valorCarta, espDe, activo, posesion, goalY, propioY,
  dirA, jugadorPorId, sumaPen, estrellaDe, afinidad, ROL, alTerminar: null, get M() { return M; },
};
(typeof window !== 'undefined' ? window : globalThis).FGM_RL = API;
})();
