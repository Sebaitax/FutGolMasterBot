// Partido Relámpago (prueba): la previa (tus cartas con sus especiales) y la pantalla del partido.
(() => {
'use strict';
const RL = window.FGM_RL, D = window.RL_DATOS;
if (!RL || !D || !document.getElementById('rl-once')) return;
const { esc, api, toast } = FGM;
const $ = s => document.querySelector(s);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ETQ = { PAC: 'VEL', SHO: 'TIR', PAS: 'PAS', DRI: 'REG', DEF: 'DEF', PHY: 'FIS' };
const ROL_TXT = { POR: 'Arquero', DEF: 'Central', LAT: 'Lateral', MCD: 'Volante defensivo', MED: 'Volante', EXT: 'Extremo', DEL: 'Delantero' };
const estrellas = n => '★'.repeat(n) + '☆'.repeat(5 - n);
const colorAire = s => s > 60 ? '#2fd07a' : s > 35 ? '#f2c94c' : '#ff5f57';
const qNorm = f => clamp((f - 0.96) / 0.09, 0, 1);    // factor de química (0,96 a 1,05) -> 0..1 para el anillo de la carta
const foto = (url, clase = 'rl-foto') => url ? `<img class="${clase}" src="${url}" alt="" loading="lazy">` : `<span class="rl-sil">${FGM_ICO('user-round')}</span>`;
const IC = e => FGM_ICO((e && e.icono) || 'sparkle');   // ícono de línea de una jugada o rasgo

// ================================================================== previa
let elegido = D.yo.estrella;
function pintarPrevia() {
  const yo = D.yo, once = $('#rl-once');
  once.querySelectorAll('.rl-pos').forEach(e => e.remove());
  yo.titulares.forEach((j, i) => {
    const [x, y] = yo.coordenadas[i], e = j.especial, r = j.rasgo;
    const div = document.createElement('div');
    div.className = 'rl-pos' + (i === elegido ? ' activo' : '');
    div.style.left = x + '%'; div.style.top = (y * .96 + 1) + '%';
    div.style.zIndex = Math.round(100 - y);   // el de más arriba queda encima: el arquero no tapa el nombre de los centrales
    div.innerHTML = FGM.carta(j, { puesto: j.puesto, quimica: qNorm(j.quimica) })
      + `<div class="rl-badge">${IC(e)}<b>${'★'.repeat(e.potencia)}</b>${r ? `<span class="rl-rasgo" title="${esc(r.nombre)}">${IC(r)}</span>` : ''}${i === yo.capitan ? '<span title="Capitán">©</span>' : ''}</div>`;
    div.onclick = () => { elegido = i; pintarPrevia(); };
    once.appendChild(div);
  });
  // enlaces de química (como en Plantel)
  $('#rl-enlaces').innerHTML = (yo.enlaces || []).map(([a, b, v]) => {
    const [x1, y1] = yo.coordenadas[a], [x2, y2] = yo.coordenadas[b];
    const col = v === 2 ? '#2fd07a' : v === 1 ? '#f2c94c' : '#ff5f57';
    return `<line x1="${x1}" y1="${y1 * .96 + 1}" x2="${x2}" y2="${y2 * .96 + 1}" stroke="${col}" stroke-width="${v === 2 ? .9 : .6}" stroke-opacity=".75" />`;
  }).join('');
  $('#rl-info').innerHTML = `<span>Formación <b>${esc(yo.formacion)}</b></span><span>Química <b>${yo.quimica}</b></span>
    <span>Capitán <b>${esc(yo.titulares[yo.capitan].nombre)}</b></span><span>Estrella ${FGM_ICO('star')} <b>${esc(yo.titulares[yo.estrella].nombre)}</b></span>
    <span>${esc(D.cancha.titulo)} · ${FGM_ICO('copa')} ${D.copas}</span>`;
  pintarDetalle(elegido);
  // mazo
  const chips = yo.titulares.map(j => ({ e: j.especial, quien: j.nombre }))
    .concat([{ e: yo.arenga, quien: yo.titulares[yo.capitan].nombre }, { e: yo.presion, quien: 'Equipo' }]);
  $('#rl-mazo').innerHTML = chips.map(c => `<span class="rl-chip" title="${esc(c.e.texto)}"><span class="rl-cost">${c.e.costo}</span>${IC(c.e)} ${esc(c.e.nombre)} <small class="tenue">${esc(c.quien)}</small></span>`).join('');
  $('#rl-rasgos').innerHTML = Object.values(D.rasgos).map(r => `${IC(r)} <b>${esc(r.nombre)}</b>: ${esc(r.texto)}`).join('<br>');
  pintarTecnico();
  // jugadas potenciadas por el estilo del técnico
  $('#rl-mazo').querySelectorAll('.rl-chip').forEach((el, i) => {
    const e = i < 11 ? yo.titulares[i].especial : i === 11 ? yo.arenga : yo.presion;
    if (e.tecnico) { el.insertAdjacentHTML('beforeend', ` <span class="rl-marca-dt" title="Potenciada por el estilo de tu técnico">${FGM_ICO('clipboard-list')} DT</span>`); }
  });
}

// ---------------------------------------------------------------- técnico
const NOMBRE_LIGA = { chile: 'Chile', argentina: 'Argentina', brasil: 'Brasil', espana: 'España', inglaterra: 'Inglaterra', italia: 'Italia',
  alemania: 'Alemania', francia: 'Francia', mls: 'MLS' };
const fotoDT = (t, clase = '') => t.foto ? `<img class="${clase}" src="${t.foto}" alt="">` : `<span class="rl-sil">${FGM_ICO('user-round')}</span>`;
function formacionesHTML(t) {
  return `<div class="rl-forms">${Object.entries(t.formaciones || {}).map(([f, n]) =>
    `<span class="${f === t.formacion ? 'pref' : ''}">${esc(f)} <i>×${n}</i></span>`).join('')}</div>`;
}
function pintarTecnico() {
  const t = D.yo.tecnico, caja = $('#rl-dt');
  if (!t) {
    caja.innerHTML = `<div class="rl-dt-foto"><span class="rl-sil" style="display:flex;height:100%;align-items:center;justify-content:center;font-size:2rem">${FGM_ICO('user-round')}</span></div>
      <div><h3>Sin técnico</h3><small>Juegas con tu alineación guardada (${esc(D.yo.formacion)}).</small>
        <p class="rl-dt-est">Los técnicos son cartas que salen en los <a href="/tienda">sobres</a>: con uno juegas su formación preferida y su estilo potencia algunas jugadas.</p>
        <div class="rl-dt-acc"><button class="primario" id="rl-dt-elegir">Mis técnicos (${D.n_tecnicos})</button></div></div>`;
  } else {
    const q = t.quimica || { bono: 0, socios: [] }, c = t.campana || {};
    const distinta = D.yo.formacion !== D.yo.formacion_guardada;
    caja.innerHTML = `<div class="rl-dt-foto">${fotoDT(t)}<b>${t.media}</b><span>DT</span></div>
      <div><h3>${esc(t.nombre)}</h3>
        <small>${esc(t.nacion || '')}${t.edad ? ` · ${t.edad} años` : ''} · ${esc(t.club)} (${c.puesto ? c.puesto + '.º, ' : ''}${c.g ?? 0}G ${c.e ?? 0}E ${c.p ?? 0}P)</small>
        <p class="rl-dt-est">${FGM_ICO(t.estilo_icono)} <b>${esc(t.estilo_nombre)}</b> (fuerza ×${t.fuerza}): ${esc(t.estilo_texto)}</p>
        <small>Formaciones en sus últimos ${t.partidos_mirados} partidos:</small>${formacionesHTML(t)}
        <small>Química con tu plantel: <b style="color:var(--texto)">+${q.bono}</b>${q.socios.length ? ' (' + q.socios.map(s => `${esc(s.nombre)} por ${s.por}`).join(', ') + ')' : ' · ninguno comparte país ni club'}</small>
        ${distinta ? `<p class="rl-dt-nota">Juegas con su ${esc(D.yo.formacion)}: se arma el mejor once para esa formación (tu alineación guardada ${esc(D.yo.formacion_guardada)} no cambia).</p>` : ''}
        <div class="rl-dt-acc"><button class="rl-boton" id="rl-dt-elegir">Mis técnicos (${D.n_tecnicos} de ${D.total_tecnicos})</button><button class="rl-boton" id="rl-dt-quitar">Sin técnico</button></div></div>`;
  }
  $('#rl-dt-elegir').onclick = abrirModalDT;
  const q = $('#rl-dt-quitar'); if (q) q.onclick = () => elegirDT(null);
}
let listaDT = null;
async function abrirModalDT() {
  $('#rl-modal-dt').hidden = false;
  if (!listaDT) {
    try { listaDT = await (await fetch('/api/relampago/tecnicos')).json(); }
    catch { $('#rl-dt-lista').innerHTML = '<p class="alerta error">No se pudieron cargar los técnicos.</p>'; return; }
    const pr = listaDT.probabilidad || {}, pct = k => Math.round((pr[k] || 0) * 100) + '%';
    $('#rl-dt-resumen').innerHTML = `Tienes <b>${listaDT.tecnicos.length}</b> de ${listaDT.total} técnicos reales (365Scores). Salen en los
      <a href="/tienda">sobres</a>, sin repetirse: ${pct('basico')} en el básico, ${pct('super')} en el súper y ${pct('premium')} en el premium
      (los de media alta, en los mejores sobres). Su formación es la que más usó en sus últimos partidos.`;
    const ligas = [...new Set(listaDT.tecnicos.map(t => t.liga))];
    $('#rl-dt-liga').innerHTML = '<option value="">Todas las ligas</option>' + ligas.map(l => `<option value="${l}" ${l === D.pais ? 'selected' : ''}>${esc(NOMBRE_LIGA[l] || l)}</option>`).join('');
    $('#rl-dt-estilo').innerHTML = '<option value="">Todos los estilos</option>' + Object.entries(listaDT.estilos).map(([k, e]) => `<option value="${k}">${esc(e.nombre)}</option>`).join('');
    const forms = [...new Set(listaDT.tecnicos.map(t => t.formacion))].sort();
    $('#rl-dt-form').innerHTML = '<option value="">Todas las formaciones</option>' + forms.map(f => `<option>${f}</option>`).join('');
    ['#rl-dt-liga', '#rl-dt-estilo', '#rl-dt-form', '#rl-dt-buscar'].forEach(s => $(s).oninput = pintarListaDT);
  }
  pintarListaDT();
}
function pintarListaDT() {
  const liga = $('#rl-dt-liga').value, est = $('#rl-dt-estilo').value, form = $('#rl-dt-form').value;
  const txt = $('#rl-dt-buscar').value.trim().toLowerCase();
  const actual = D.yo.tecnico && String(D.yo.tecnico.id_365);
  const lista = listaDT.tecnicos.filter(t => (!liga || t.liga === liga) && (!est || t.estilo === est) && (!form || t.formacion === form)
    && (!txt || `${t.nombre} ${t.club} ${t.nacion}`.toLowerCase().includes(txt))).sort((a, b) => b.media - a.media);
  $('#rl-dt-lista').innerHTML = lista.map(t => `<button class="rl-dt-item ${String(t.id_365) === actual ? 'actual' : ''}" data-id="${t.id_365}">
      ${fotoDT(t)}<span><b>${esc(t.nombre)}</b><small>${esc(t.club)} · ${esc(t.nacion || '')}</small>
      <small>${FGM_ICO(t.estilo_icono)} ${esc(t.estilo_nombre)} · <b style="display:inline;color:#b9c7ff">${esc(t.formacion)}</b>${Object.keys(t.formaciones || {}).length > 1 ? ` (+${Object.keys(t.formaciones).length - 1})` : ''}</small></span>
      <span class="rl-dt-media">${t.media}</span></button>`).join('')
    || `<p class="tenue">${listaDT.tecnicos.length ? 'No tienes técnicos con esos filtros.' : 'Todavía no tienes técnicos: ábrelos en los sobres.'}</p>`;
  $('#rl-dt-lista').querySelectorAll('[data-id]').forEach(b => b.onclick = () => elegirDT(b.dataset.id));
}
async function elegirDT(id) {
  try {
    const r = await api('/api/relampago/tecnico', { id });
    D.yo = r.yo; elegido = D.yo.estrella;
    $('#rl-modal-dt').hidden = true;
    pintarPrevia();
    toast(id ? `Ahora dirige ${D.yo.tecnico.nombre}: ${D.yo.formacion}` : 'Sin técnico: juegas con tu alineación guardada');
  } catch (e) { toast(e.message, { error: true }); }
}
$('#rl-dt-cerrar').onclick = () => { $('#rl-modal-dt').hidden = true; };
$('#rl-modal-dt').onclick = e => { if (e.target.id === 'rl-modal-dt') $('#rl-modal-dt').hidden = true; };
function pintarDetalle(i) {
  const yo = D.yo, j = yo.titulares[i], e = j.especial, r = j.rasgo;
  const usa = { atajada: null, barrida: 'DEF', desborde: j.rol === 'LAT' ? 'PAC' : 'DRI', pase: 'PAS', remate: 'SHO' }[e.tipo];
  const barras = j.arquero ? `<span>Media</span><i><span style="width:${j.ovr}%"></span></i><em class="usa">${j.ovr}</em>`
    : Object.entries(ETQ).map(([k, n]) => `<span class="${k === usa ? 'usa' : ''}">${n}</span><i><span style="width:${j.stats[k] || 0}%;${k === usa ? 'background:var(--oro)' : ''}"></span></i><em class="${k === usa ? 'usa' : ''}">${j.stats[k] || 0}</em>`).join('');
  const afin = Math.round(j.afinidad * 100), quim = Math.round((j.quimica - 1) * 100);
  $('#rl-detalle').innerHTML = `
    <div>${FGM.carta(j, { puesto: j.puesto, quimica: qNorm(j.quimica) })}</div>
    <div>
      <h3>${esc(j.completo || j.nombre)}</h3>
      <small class="tenue">${esc(ROL_TXT[j.rol] || j.rol)} (${esc(FGM.pos(j.puesto))}) · ${esc(j.club)}${i === yo.capitan ? ' · Capitán' : ''}${i === yo.estrella ? ' · Estrella de la jugada maestra' : ''}</small>
      <div class="rl-esp"><span class="rl-cost">${e.costo}</span><b>${IC(e)} ${esc(e.nombre)}</b> <span style="color:var(--oro)">${estrellas(e.potencia)}</span>
        <p>${esc(e.texto)}</p><p class="tenue">Potencia por su ${esc(e.stat)} ${e.valor}.${e.tecnico ? ` <span class="rl-marca-dt">${FGM_ICO('clipboard-list')} Potenciada por el estilo de ${esc(e.tecnico)}.</span>` : ''}</p></div>
      ${r ? `<div class="rl-ras"><b>${IC(r)} Rasgo: ${esc(r.nombre)}</b><p>${esc(r.texto)}</p></div>` : ''}
      <div class="rl-barras">${barras}</div>
      <p class="tenue" style="font-size:.8rem;margin:6px 0 0">Rinde: puesto ${afin}%${afin < 100 ? ' (fuera de su posición)' : ''} · química ${quim >= 0 ? '+' : ''}${quim}%</p>
    </div>`;
}
pintarPrevia();
if (D.regalo) setTimeout(() => toast(`🎁 Tu primer técnico: ${D.regalo.nombre} (${D.regalo.formacion}). Consigue más en los sobres.`, { ms: 5000 }), 600);

// ================================================================== partido
const cv = $('#rl-cv'), ctx = cv.getContext('2d');
let datosPartido = null, elegida = null, manoClave = '', vistoJugadas = 0, consejo = null, consejosVistos = new Set(), corriendo = false, geo = { s: 1, ox: 0, oy: 0 };
let partidosJugados = 0;
try { partidosJugados = +(localStorage.getItem('fgm_rl_partidos') || 0); } catch { /* sin almacenamiento */ }
const fotos = {};
function imagen(url) {
  if (!url) return null;
  if (!fotos[url]) { const im = new Image(); im.src = url; fotos[url] = im; }
  const im = fotos[url];
  return im.complete && im.naturalWidth ? im : null;
}

async function empezar() {
  const btn = $('#rl-jugar'); btn.disabled = true;
  try {
    datosPartido = await api('/api/relampago/iniciar', {});
  } catch (e) { toast(e.message, { error: true }); btn.disabled = false; return; }
  btn.disabled = false;
  const prueba = new URLSearchParams(location.search);   // solo para pruebas: ?auto&avanzar=segundos
  RL.nuevo(datosPartido, { auto: prueba.has('auto') });
  for (const [i, eq] of [[0, datosPartido.yo], [1, datosPartido.rival]]) {
    $('#rl-n' + i).textContent = eq.nombre;
    $('#rl-dt' + i).textContent = eq.tecnico ? `DT ${eq.tecnico.nombre} · ${eq.formacion}` : eq.formacion;
  }
  elegida = null; manoClave = ''; vistoJugadas = 0; consejo = null; consejosVistos = new Set();
  $('#rl-jugadas').innerHTML = '';
  ['#rl-final', '#rl-capa-cambios'].forEach(s => $(s).classList.remove('si'));
  if (prueba.has('penales')) { RL.M.goles = [1, 1]; RL.M.t = RL.M.dur - .05; }
  for (let i = 0, n = Math.round(+(prueba.get('avanzar') || 0) * 30); i < n && !RL.M.fin; i++) RL.paso(1 / 30);
  $('#rl-juego').hidden = false;
  document.body.style.overflow = 'hidden';
  golesVistos = 0;
  modoCelular(true);
  [...datosPartido.yo.titulares, ...datosPartido.rival.titulares, ...datosPartido.yo.banca].forEach(j => imagen(j.render));
  if (!corriendo) { corriendo = true; antes = performance.now(); requestAnimationFrame(cuadro); }
}
$('#rl-jugar').onclick = empezar;
$('#rl-revancha').onclick = empezar;
$('#rl-volver').onclick = () => { modoCelular(false); location.reload(); };
if (innerWidth >= 1024) $('#rl-como').open = true;   // en el celular la tabla parte plegada

// ---------------------------------------------------------------- celular: pantalla completa, pantalla encendida, vibración
let candado = null, golesVistos = 0;
const tactil = matchMedia('(pointer: coarse)').matches;
async function modoCelular(on) {
  try {
    if (on) {
      if (tactil && document.fullscreenEnabled && !document.fullscreenElement)
        await $('#rl-juego').requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      if ('wakeLock' in navigator) candado = await navigator.wakeLock.request('screen').catch(() => null);
    } else {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      if (candado) { await candado.release().catch(() => {}); candado = null; }
    }
  } catch { /* el navegador no lo permite: se juega igual */ }
}
document.addEventListener('visibilitychange', () => {   // al volver a la app, la pantalla se vuelve a mantener encendida
  if (document.visibilityState === 'visible' && RL.M && !RL.M.fin && !$('#rl-juego').hidden && 'wakeLock' in navigator)
    navigator.wakeLock.request('screen').then(c => { candado = c; }).catch(() => {});
});
const vibrar = patron => { try { if (tactil && navigator.vibrate) navigator.vibrate(patron); } catch {} };
addEventListener('beforeunload', e => {   // salir en pleno partido: el navegador pregunta antes
  if (RL.M && !RL.M.fin && !$('#rl-juego').hidden) { e.preventDefault(); e.returnValue = ''; }
});

RL.alTerminar = async M => {
  if (candado) { candado.release().catch(() => {}); candado = null; }
  vibrar(M.ganador === 0 ? [60, 40, 60, 40, 160] : 120);
  const gane = M.ganador === 0, perdi = M.ganador === 1;
  const txt = $('#rl-fin-txt');
  txt.textContent = gane ? '¡Ganaste!' : perdi ? 'Perdiste' : 'Empate';
  txt.className = 'rl-fin-txt ' + (gane ? 'ok' : perdi ? 'mal' : 'emp');
  const pen = M.penales ? [RL.sumaPen(0), RL.sumaPen(1)] : null;
  $('#rl-fin-res').innerHTML = `${M.goles[0]} - ${M.goles[1]}` + (pen ? `<small style="display:block;font-size:1rem;color:var(--oro)">penales ${pen[0]} - ${pen[1]}</small>` : '');
  const posT = M.posT[0] + M.posT[1] || 1;
  const goles = t => M.goleadores.filter(g => g.t === t).map(g => `${esc(g.nombre)} ${g.minuto}'`).join('<br>') || '—';
  const dt = t => M.eq[t].tecnico ? `${esc(M.eq[t].tecnico.nombre)}<br><small class="tenue">${esc(M.eq[t].formacion)} · ${FGM_ICO(M.eq[t].tecnico.estilo_icono)} ${esc(M.eq[t].tecnico.estilo_nombre)}</small>` : `—<br><small class="tenue">${esc(M.eq[t].formacion)}</small>`;
  const filas = [['Técnico', dt(0), dt(1)], ['Goles', goles(0), goles(1)], ['Posesión', Math.round(M.posT[0] / posT * 100) + '%', Math.round(M.posT[1] / posT * 100) + '%'],
    ['Remates', M.tiros[0], M.tiros[1]], ['Al arco', M.puerta[0], M.puerta[1]], ['Quites', M.quites[0], M.quites[1]],
    ['Jugadas', M.cartasUsadas[0], M.cartasUsadas[1]], ['Combos de química', M.combos[0], M.combos[1]],
    ['Jugadas maestras', M.maestras[0], M.maestras[1]], ['Cambios', M.cambios[0], M.cambios[1]]];
  $('#rl-fin-est').innerHTML = '<tr><td><b>Tú</b></td><td></td><td><b>Rival</b></td></tr>' + filas.map(f => `<tr><td>${f[1]}</td><td>${f[0]}</td><td>${f[2]}</td></tr>`).join('');
  $('#rl-premios').innerHTML = '<p class="tenue" style="text-align:center">Guardando resultado…</p>';
  $('#rl-final').classList.add('si');
  try { localStorage.setItem('fgm_rl_partidos', String(++partidosJugados)); } catch { /* sin almacenamiento */ }
  try {
    const r = await api('/api/relampago/terminar', { token: datosPartido.token, goles: M.goles[0], goles_rival: M.goles[1], penales: pen,
      stats: { jugadas: M.cartasUsadas[0], maestras: M.maestras[0], cambios: M.cambios[0] } });
    const c = r.cancha_info, prog = c.hasta ? (r.copas - c.desde) / (c.hasta - c.desde) : 1;
    $('#rl-premios').innerHTML = `
      <div class="rl-premio"><span class="gr">🏆</span><div style="flex:1"><b>${r.delta >= 0 ? '+' : ''}${r.delta} copas</b>
        <small>${esc(c.titulo)} · ${r.copas}${c.hasta ? ' / ' + c.hasta : ''}${r.sube ? ' · ¡SUBISTE DE CANCHA!' : ''}</small>
        <div class="rl-prog"><i style="width:${clamp(prog, 0, 1) * 100}%"></i></div></div></div>
      <div class="rl-premio"><span class="gr">🪙</span><div><b>+${r.monedas.toLocaleString('es-CL')} monedas</b><small>Tienes ${r.monedas_total.toLocaleString('es-CL')}</small></div></div>
      <div class="rl-premio"><span class="gr">🎁</span><div><b>${r.sobre ? 'Ganaste un sobre ' + esc(r.sobre) : r.sin_espacio ? 'Sin espacio para sobres' : 'Gana para llevarte un sobre'}</b>
        <small>Se abren en Sobres, como los de la escalera</small></div></div>`;
    if (gane) FGM.confeti(80);
  } catch (e) {
    $('#rl-premios').innerHTML = `<p class="alerta error">${esc(e.message)}</p>`;
  }
};

// ---------------------------------------------------------------- mano de cartas
function pintarMano() {
  const M = RL.M, mz = M.mazo[0], yo = M.eq[0];
  const clave = mz.mano.map(c => c.tipo + c.slot).join() + '|' + mz.cola[0].tipo + '|' + M.jug[0].map(p => p.id).join();
  if (clave !== manoClave) {
    manoClave = clave;
    $('#rl-mano').innerHTML = mz.mano.map((c, i) => {
      const e = RL.espDe(0, c);
      const p = c.tipo === 'presion' ? null : M.jug[0][c.tipo === 'arenga' ? yo.capitan : c.slot];
      return `<button class="rl-carta" data-i="${i}" title="${esc(e.texto || '')}"><span class="rl-relleno"></span><span class="rl-cost">${e.costo}</span>
        ${p ? foto(p.render) : `<span class="rl-sil">${FGM_ICO('flame')}</span>`}<span class="rl-ico">${IC(e)}</span>
        <b>${esc(e.nombre)}</b><small>${p ? esc(p.nombre) : 'Todo el equipo'}</small><span class="rl-pot">${'★'.repeat(e.potencia || 3)}</span>
        ${p && c.tipo !== 'arenga' ? '<span class="rl-sta"><i></i></span>' : ''}</button>`;
    }).join('') + `<div class="rl-sig">Sigue<div>${IC(RL.espDe(0, mz.cola[0]))}</div></div>`;
    $('#rl-mano').querySelectorAll('.rl-carta').forEach(b => b.onclick = () => tocarCarta(+b.dataset.i));
  }
  $('#rl-mano').querySelectorAll('.rl-carta').forEach(b => {
    const i = +b.dataset.i, c = mz.mano[i], e = RL.espDe(0, c);
    b.classList.toggle('caro', M.en[0] < e.costo || !!M.penales);
    b.classList.toggle('elegida', elegida === i);
    b.classList.toggle('recomendada', RL.valorCarta(0, c).v >= 2.2);
    b.querySelector('.rl-relleno').style.height = (Math.min(1, M.en[0] / e.costo) * 100) + '%';
    const st = b.querySelector('.rl-sta i');
    if (st) { const p = M.jug[0][c.slot]; st.style.width = p.sta + '%'; st.style.background = colorAire(p.sta); }
  });
}
function tocarCarta(i) {
  const M = RL.M; if (!M || M.fin) return;
  const c = M.mazo[0].mano[i], e = RL.espDe(0, c);
  if (elegida === i) { elegida = null; return; }
  if (M.en[0] < e.costo) return;
  if (c.tipo === 'barrida' || c.tipo === 'pase') { elegida = i; return; }
  RL.jugar(0, i, null); elegida = null;
}
document.addEventListener('keydown', e => {
  const M = RL.M; if ($('#rl-juego').hidden || !M) return;
  if (M.penales) {
    const l = { ArrowLeft: 'izq', ArrowUp: 'centro', ArrowRight: 'der' }[e.key];
    if (l) { RL.elegirPenal(l); e.preventDefault(); }
    return;
  }
  if (['1', '2', '3', '4'].includes(e.key)) tocarCarta(+e.key - 1);
  if (e.key === '5') RL.jugarMaestra(0);
  if (e.key === 'Escape') elegida = null;
});
cv.addEventListener('pointerdown', e => {
  const M = RL.M; if (!M || M.fin) return;
  $('#rl-emotes').classList.remove('si');
  const r = cv.getBoundingClientRect(), dpr = cv.width / r.width;
  const fx = ((e.clientX - r.left) * dpr - geo.ox) / geo.s, fy = ((e.clientY - r.top) * dpr - geo.oy) / geo.s;
  if (elegida != null) { if (RL.jugar(0, elegida, { x: fx, y: fy })) elegida = null; return; }
  const p = M.jug[0].filter(j => j.rol !== 'POR').sort((a, b) => Math.hypot(a.x - fx, a.y - fy) - Math.hypot(b.x - fx, b.y - fy))[0];
  if (p && Math.hypot(p.x - fx, p.y - fy) < 4) abrirCambios(p.slot);
});
$('#rl-maestra').onclick = () => RL.jugarMaestra(0);
$('#rl-btn-emote').onclick = () => $('#rl-emotes').classList.toggle('si');
$('#rl-emotes').querySelectorAll('button').forEach(b => b.onclick = () => {
  const M = RL.M; if (!M) return;
  M.emote[0] = { txt: b.textContent, ttl: 2.4 }; $('#rl-emotes').classList.remove('si');
  if (Math.random() < .45) setTimeout(() => { if (RL.M && !RL.M.emote[1]) RL.M.emote[1] = { txt: ['👏', '😎', '🙏', '😤'][Math.floor(Math.random() * 4)], ttl: 2.4 }; }, 900);
});
$('#rl-penales').querySelectorAll('[data-l]').forEach(b => b.onclick = () => RL.elegirPenal(b.dataset.l));

// ---------------------------------------------------------------- cambios
$('#rl-btn-cambios').onclick = () => abrirCambios(null);
$('#rl-cerrar-cambios').onclick = () => $('#rl-capa-cambios').classList.remove('si');
function fila(p, sta, extra = '') {
  return `${foto(p.render)}<span style="flex:1">${esc(p.nombre)} <em>${esc(FGM.pos(p.pos))} · ${p.ovr}</em>${extra}</span>
    <span class="rl-barra"><i style="width:${sta}%;background:${colorAire(sta)}"></i></span><em>${Math.round(sta)}%</em>`;
}
function abrirCambios(slot) {
  const M = RL.M; if (!M || M.fin || M.penales) return;
  const lista = $('#rl-lista-cambios'), quedan = 3 - M.cambios[0];
  $('#rl-capa-cambios').classList.add('si');
  if (slot == null) {
    $('#rl-cambios-tit').textContent = `Cambios (${quedan} disponibles)`;
    $('#rl-cambios-sub').textContent = 'Elige quién sale. Cada cambio cuesta 2 de energía. El partido sigue mientras eliges.';
    lista.innerHTML = M.jug[0].map(p => `<button data-s="${p.slot}" ${p.rol === 'POR' || !quedan ? 'disabled' : ''}>${fila(p, p.sta)}</button>`).join('');
    lista.querySelectorAll('button').forEach(b => b.onclick = () => abrirCambios(+b.dataset.s));
  } else {
    const sale = M.jug[0][slot];
    $('#rl-cambios-tit').textContent = `Sale ${sale.nombre} (${Math.round(sale.sta)}% de aire)`;
    $('#rl-cambios-sub').textContent = `Puesto ${FGM.pos(sale.puesto)}. El que entra trae su propia jugada para ese puesto.`;
    lista.innerHTML = M.banca[0].map((d, i) => {
      const e = d.especiales[sale.rol], af = Math.round(RL.afinidad(d.pos, sale.puesto) * 100);
      return `<button data-b="${i}" ${M.en[0] < 2 || !quedan ? 'disabled' : ''}>${fila(d, 100, `<br><em>${IC(e)} ${esc(e.nombre)} ${'★'.repeat(e.potencia)}${af < 100 ? ` · rinde ${af}% ahí` : ''}</em>`)}</button>`;
    }).join('') || '<p class="tenue">No quedan suplentes.</p>';
    lista.querySelectorAll('button').forEach(b => b.onclick = () => {
      if (RL.hacerCambio(0, slot, +b.dataset.b)) { $('#rl-capa-cambios').classList.remove('si'); manoClave = ''; }
    });
  }
}

// ---------------------------------------------------------------- consejos (primeros 3 partidos)
function consejos() {
  const M = RL.M;
  if (M.fin || M.penales || partidosJugados >= 3) return;
  const decir = (k, t) => { if (!consejosVistos.has(k) && !consejo) { consejosVistos.add(k); consejo = { txt: t, ttl: 270 }; } };
  const mano = M.mazo[0].mano;
  if (M.t > 1.5) decir('cartas', 'Toca una jugada para usarla. Las que brillan son buen momento.');
  if (RL.activo(1, 'desborde') && mano.some(c => c.tipo === 'barrida')) decir('resp', 'El rival desborda por su banda: tira una Barrida justo ahí.');
  if (RL.activo(1, 'remate') && mano.some(c => c.tipo === 'atajada')) decir('ataj', 'Viene un Remate potente: la Atajada heroica lo frena.');
  const cansado = M.jug[0].find(p => p.rol !== 'POR' && p.sta < 35);
  if (cansado && M.cambios[0] < 3) decir('camb', `${cansado.nombre} está cansado (sudor): tócalo en la cancha para cambiarlo.`);
  if (M.climax[0] >= 100) decir('maes', `¡Jugada maestra lista! ${RL.estrellaDe(0).nombre} recibe y define (tecla 5).`);
}

// ---------------------------------------------------------------- aviso de cada jugada (la carta del jugador)
function avisosJugadas() {
  const M = RL.M;
  while (vistoJugadas < M.jugadas.length) {
    const j = M.jugadas[vistoJugadas++], p = j.jugador;
    const div = document.createElement('div');
    div.className = 'rl-jugada ' + (j.t === 0 ? 'mia' : 'suya');
    div.innerHTML = `${p ? foto(p.render, '') : `<span class="rl-sil">${FGM_ICO('flame')}</span>`}<div><b>${IC(j.esp)} ${esc(j.esp.nombre)}</b><small>${p ? esc(p.nombre) : 'Todo el equipo'}${j.t ? ' · rival' : ''}${j.esp.tecnico ? ` · <span class="rl-marca-dt">${FGM_ICO('clipboard-list')} estilo DT</span>` : ''}</small></div>`;
    const cont = $('#rl-jugadas');
    cont.querySelectorAll('.rl-jugada.' + (j.t === 0 ? 'mia' : 'suya')).forEach(x => x.remove());
    cont.appendChild(div);
    setTimeout(() => div.remove(), 1700);
  }
}

// ---------------------------------------------------------------- dibujo
function estrella(ctx, x, y, r) {   // estrella de 5 puntas (sin emojis en el canvas)
  ctx.fillStyle = '#f2c94c'; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function dibujar() {
  const M = RL.M, { W, L, PALO } = RL;
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const w = cv.width, h = cv.height, s = Math.min(w / (W + 4), h / (L + 6));
  const sh = M.sacudir * 16 * dpr;
  geo = { s, ox: (w - W * s) / 2 + (Math.random() * 2 - 1) * sh, oy: (h - L * s) / 2 + (Math.random() * 2 - 1) * sh };
  const P = (x, y) => [geo.ox + x * s, geo.oy + y * s];
  // cancha: pasto con franjas de corte suaves, viñeta y líneas de cal (no colores planos)
  ctx.fillStyle = '#0b1a13'; ctx.fillRect(0, 0, w, h);
  { const [x0, y0] = P(-1.5, -2), g = ctx.createLinearGradient(0, y0, 0, y0 + (L + 4) * s);
    g.addColorStop(0, '#2a8a49'); g.addColorStop(.5, '#24803f'); g.addColorStop(1, '#1f7438');
    ctx.fillStyle = g; ctx.fillRect(x0, y0, (W + 3) * s, (L + 4) * s); }
  for (let i = 0; i < 12; i++) { if (i % 2) continue; const [x, y] = P(0, i * L / 12); ctx.fillStyle = 'rgba(255,255,255,.045)'; ctx.fillRect(x, y, W * s, L / 12 * s); }
  { const [cx, cy] = P(W / 2, L / 2), v = ctx.createRadialGradient(cx, cy, Math.min(W, L) * s * .35, cx, cy, Math.max(W, L) * s * .75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.28)'); ctx.fillStyle = v; ctx.fillRect(0, 0, w, h); }
  ctx.strokeStyle = 'rgba(255,255,255,.62)'; ctx.lineWidth = Math.max(1.2, s * .22); ctx.lineCap = 'round';
  const rect = (x, y, ww, hh) => { const [a, b] = P(x, y); ctx.strokeRect(a, b, ww * s, hh * s); };
  rect(0, 0, W, L); rect(W / 2 - 20.15, 0, 40.3, 16.5); rect(W / 2 - 20.15, L - 16.5, 40.3, 16.5); rect(W / 2 - 9.16, 0, 18.32, 5.5); rect(W / 2 - 9.16, L - 5.5, 18.32, 5.5);
  ctx.beginPath(); { const [a, b] = P(0, L / 2), [c] = P(W, L / 2); ctx.moveTo(a, b); ctx.lineTo(c, b); } ctx.stroke();
  ctx.beginPath(); { const [a, b] = P(W / 2, L / 2); ctx.arc(a, b, 9.15 * s, 0, Math.PI * 2); } ctx.stroke();
  const punto = (x, y) => { const [a, b] = P(x, y); ctx.beginPath(); ctx.arc(a, b, Math.max(1.5, s * .3), 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill(); };
  punto(W / 2, L / 2); punto(W / 2, 11); punto(W / 2, L - 11);
  // medias lunas del área y esquinas
  const arcoLinea = (x, y, r, a1, a2) => { const [a, b] = P(x, y); ctx.beginPath(); ctx.arc(a, b, r * s, a1, a2); ctx.stroke(); };
  const ang = Math.acos(5.5 / 9.15);
  arcoLinea(W / 2, 11, 9.15, Math.PI / 2 - ang, Math.PI / 2 + ang); arcoLinea(W / 2, L - 11, 9.15, -Math.PI / 2 - ang, -Math.PI / 2 + ang);
  arcoLinea(0, 0, 1, 0, Math.PI / 2); arcoLinea(W, 0, 1, Math.PI / 2, Math.PI); arcoLinea(0, L, 1, -Math.PI / 2, 0); arcoLinea(W, L, 1, Math.PI, Math.PI * 1.5);
  // arcos con red
  for (const [y, sg] of [[0, -1], [L, 1]]) {
    const [a, b] = P(W / 2 - PALO, y), top = sg < 0 ? b - 2 * s : b, ancho = PALO * 2 * s, alto = 2 * s;
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(a, top, ancho, alto);
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let k = 1; k < 8; k++) { ctx.moveTo(a + ancho * k / 8, top); ctx.lineTo(a + ancho * k / 8, top + alto); }
    ctx.moveTo(a, top + alto / 2); ctx.lineTo(a + ancho, top + alto / 2); ctx.stroke();
    ctx.strokeStyle = '#f4f7f5'; ctx.lineWidth = Math.max(1.5, s * .4); ctx.strokeRect(a, top, ancho, alto);
  }
  const pulso = .5 + .5 * Math.sin(performance.now() / 180);
  // efectos de las jugadas (se ven las de los dos equipos)
  for (const e of M.ef) {
    const col = e.team === 0 ? '47,208,122' : '255,95,87', p = RL.jugadorPorId(e.pid);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (e.zona) {
      const [x, y] = P(e.zona.x, e.zona.y);
      ctx.fillStyle = `rgba(${col},${e.tipo === 'barrida' ? .2 : .14})`; ctx.strokeStyle = `rgba(${col},.9)`;
      ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, e.zona.r * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = `rgba(${col},.95)`; ctx.beginPath(); ctx.arc(x, y, Math.max(3, s * .6), 0, Math.PI * 2); ctx.fill();
    }
    if (e.tipo === 'desborde' && p) {
      const x = e.lado < 0 ? 5 : W - 5, [a, b] = P(x, p.y), [, c] = P(x, RL.goalY(e.team) - RL.dirA(e.team) * 16);
      ctx.strokeStyle = `rgba(${col},.85)`; ctx.lineWidth = Math.max(3, s * .9); ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a, c); ctx.stroke();
      const dy = Math.sign(c - b) * s * 2.5; ctx.fillStyle = `rgba(${col},.95)`;
      ctx.beginPath(); ctx.moveTo(a, c + dy); ctx.lineTo(a - s * 2, c); ctx.lineTo(a + s * 2, c); ctx.closePath(); ctx.fill();
    }
    if (e.tipo === 'remate' && p) {
      const [x, y] = P(W / 2, RL.goalY(e.team) - RL.dirA(e.team) * 12);
      ctx.strokeStyle = `rgba(${col},${.5 + .5 * pulso})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, s * 3, 0, Math.PI * 2); ctx.moveTo(x - s * 4.5, y); ctx.lineTo(x + s * 4.5, y); ctx.moveTo(x, y - s * 4.5); ctx.lineTo(x, y + s * 4.5); ctx.stroke();
    }
    if (e.tipo === 'atajada') {
      const [x, y] = P(W / 2, RL.propioY(e.team));
      ctx.strokeStyle = `rgba(${col},${.5 + .5 * pulso})`; ctx.lineWidth = Math.max(3, s); ctx.beginPath();
      ctx.arc(x, y, s * 6, e.team === 0 ? Math.PI : 0, e.team === 0 ? Math.PI * 2 : Math.PI); ctx.stroke();
    }
    if (e.tipo === 'presion') {
      const [a, b] = P(2, e.team === 0 ? L * .52 : L * .48);
      ctx.fillStyle = `rgba(${col},.9)`; ctx.font = `700 ${Math.max(11, s * 2.2)}px Arial Narrow, sans-serif`; ctx.textAlign = 'left'; ctx.fillText('PRESIÓN ALTA', a, b);
    }
  }
  // jugadores: con la foto de su carta adentro del círculo
  const rad = Math.max(8, s * 1.9), b = M.ball;
  for (const t of [1, 0]) for (const p of M.jug[t]) {
    const [x, y] = P(p.x, p.y);
    const conJugada = M.ef.some(e => e.pid === p.id) || RL.activo(t, 'arenga');
    if (conJugada) { ctx.fillStyle = `rgba(242,201,76,${.15 + .2 * pulso})`; ctx.beginPath(); ctx.arc(x, y, rad * 1.8, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x + rad * .2, y + rad * .35, rad, rad * .7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = p.aturdido > 0 ? .55 : 1;
    const base = p.rol === 'POR' ? (t === 0 ? ['#ffe08a', '#d9a826'] : ['#a9bcff', '#5872e0']) : (t === 0 ? ['#4fe08f', '#179a52'] : ['#ff8a80', '#c9372f']);
    const brillo = ctx.createRadialGradient(x - rad * .35, y - rad * .4, rad * .1, x, y, rad);
    brillo.addColorStop(0, base[0]); brillo.addColorStop(1, base[1]);
    ctx.fillStyle = brillo; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    const im = imagen(p.render);
    if (im) {
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, rad * .86, 0, Math.PI * 2); ctx.clip();
      const k = (rad * 2.1) / im.naturalWidth;
      ctx.drawImage(im, x - im.naturalWidth * k / 2, y - rad * .95, im.naturalWidth * k, im.naturalHeight * k);
      ctx.restore();
    } else {
      ctx.fillStyle = t === 0 && p.rol !== 'POR' ? '#03140b' : '#fff';
      ctx.font = `700 ${rad * 1.05}px Arial Narrow, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.num, x, y + 1);
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(2, rad * .26);
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x, y, rad + ctx.lineWidth * .7, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = colorAire(p.sta); ctx.beginPath(); ctx.arc(x, y, rad + ctx.lineWidth * .7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.sta / 100); ctx.stroke();
    if (p.sta < 35) {
      ctx.fillStyle = '#9fd3ff'; const k = (performance.now() / 400 + p.slot) % 1;
      ctx.beginPath(); ctx.ellipse(x + rad * 1.1, y - rad * .6 + k * rad, rad * .18, rad * .28, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (b.owner === p || conJugada) {   // nombre del que tiene la pelota o la jugada
      ctx.font = `700 ${Math.max(10, rad * .95)}px Arial Narrow, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(p.nombre, x, y + rad * 1.45); ctx.fillStyle = '#fff'; ctx.fillText(p.nombre, x, y + rad * 1.45);
    }
    if (b.owner === p) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, rad * 1.6, 0, Math.PI * 2); ctx.stroke(); }
  }
  for (const e of M.ef) if (e.tipo === 'maestra') {
    const p = RL.jugadorPorId(e.pid); if (!p) continue;
    const [x, y] = P(p.x, p.y);
    ctx.strokeStyle = `rgba(242,201,76,${.6 + .4 * pulso})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, rad * (2.2 + pulso * .5), 0, Math.PI * 2); ctx.stroke();
    estrella(ctx, x, y - rad * 2.7, Math.max(6, rad * .75));
  }
  const [bx, by] = P(b.x, b.y), br = Math.max(3.5, s * .75) * (1 + b.z * .35);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(bx, by + 2, br, br * .6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by - b.z * s * 1.2, br, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#222'; ctx.lineWidth = 1; ctx.stroke();
  for (const o of M.ondas) {
    const [x, y] = P(o.x, o.y), u = 1 - o.ttl / .6;
    ctx.strokeStyle = o.team === 0 ? `rgba(125,255,182,${1 - u})` : `rgba(255,143,136,${1 - u})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, s * (2 + u * 9), 0, Math.PI * 2); ctx.stroke();
  }
  for (const q of M.part) { const [x, y] = P(q.x, q.y); ctx.globalAlpha = clamp(q.ttl, 0, 1); ctx.fillStyle = q.color; ctx.fillRect(x, y, q.r * s, q.r * s * .6); }
  ctx.globalAlpha = 1;
  for (const x of M.textos) {
    const [a, c] = P(x.x, x.y);
    ctx.globalAlpha = clamp(x.ttl / .4, 0, 1);
    ctx.font = `700 ${x.grande ? Math.max(28, s * 6.5) : Math.max(13, s * 2.6)}px Arial Narrow, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.strokeText(x.txt, a, c); ctx.fillStyle = x.color; ctx.fillText(x.txt, a, c);
    ctx.globalAlpha = 1;
  }
  if (elegida != null) { ctx.fillStyle = 'rgba(242,201,76,.08)'; ctx.fillRect(geo.ox, geo.oy, W * s, L * s); }
}

// ---------------------------------------------------------------- marcador, botones y penales
const NOMBRE_LADO = { izq: 'izquierda', centro: 'al centro', der: 'derecha' };
function hud() {
  const M = RL.M;
  $('#rl-goles').textContent = `${M.goles[0]} - ${M.goles[1]}`;
  const totalGoles = M.goles[0] + M.goles[1];
  if (totalGoles > golesVistos) { golesVistos = totalGoles; vibrar(M.saque === 1 ? [80, 50, 140] : 60); }   // gol tuyo: vibración larga
  const sg = Math.max(0, Math.ceil(M.dur - M.t));
  $('#rl-reloj').textContent = M.penales ? 'PENALES' : `${Math.floor(sg / 60)}:${String(sg % 60).padStart(2, '0')}`;
  $('#rl-x2').classList.toggle('si', !M.penales && M.dur - M.t <= 60);
  $('#rl-en-num').textContent = Math.floor(M.en[0]);
  $('#rl-en-barra').style.width = (M.en[0] * 10) + '%';
  $('#rl-energia').classList.toggle('llena', M.en[0] >= 10);
  $('#rl-btn-cambios').textContent = `Cambios ${3 - M.cambios[0]}`;
  const cl = Math.floor(M.climax[0]), ma = $('#rl-maestra');
  ma.style.setProperty('--p', cl + '%'); ma.classList.toggle('lista', cl >= 100); $('#rl-maestra-p').textContent = cl >= 100 ? '¡YA!' : cl + '%';
  const ap = $('#rl-apuntar');
  if (elegida != null && M.mazo[0].mano[elegida]) {
    const c = M.mazo[0].mano[elegida];
    ap.textContent = (c.tipo === 'pase' ? 'Toca dónde quieres el pase' : 'Toca la zona a cerrar') + ' · toca la carta para cancelar';
    ap.classList.add('si');
  } else ap.classList.remove('si');
  for (const t of [0, 1]) {
    const bu = $('#rl-burbuja-' + t), e = M.emote[t];
    if (e) { if (bu.textContent !== e.txt || !bu.classList.contains('si')) { bu.textContent = e.txt; bu.classList.add('si'); } } else bu.classList.remove('si');
  }
  $('#rl-vineta').classList.toggle('si', M.lento > 0);
  consejos();
  const co = $('#rl-consejo');
  if (consejo) { consejo.ttl--; co.textContent = consejo.txt; co.classList.add('si'); if (consejo.ttl <= 0) consejo = null; } else co.classList.remove('si');
  // penales
  const caja = $('#rl-penales'), Pn = M.penales;
  caja.classList.toggle('si', !!Pn && !M.fin);
  if (Pn) {
    caja.classList.toggle('arriba', Pn.turno === 1);
    for (const t of [0, 1]) {
      const g = Pn.g[t], n = Math.max(3, g.length, Pn.g[1 - t].length);
      $('#rl-pen-' + t).innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < g.length ? (g[i] ? 'gol' : 'no') : ''}"></i>`).join('');
    }
    const yoPateo = Pn.turno === 0, mia = yoPateo ? Pn.el.pat : Pn.el.arq;
    let txt;
    if (Pn.fase === 'eligiendo') txt = mia ? `Elegiste ${NOMBRE_LADO[mia]}…` : yoPateo ? `Patea ${Pn.pat.nombre}: ¿a qué lado?` : `Patea ${Pn.pat.nombre}. ¿Hacia dónde se tira ${Pn.por.nombre}?`;
    else txt = yoPateo ? `Pateaste ${NOMBRE_LADO[Pn.el.pat]} · el arquero fue ${NOMBRE_LADO[Pn.el.arq]}` : `Pateó ${NOMBRE_LADO[Pn.el.pat]} · ${Pn.por.nombre} fue ${NOMBRE_LADO[Pn.el.arq]}`;
    $('#rl-pen-txt').textContent = txt;
    $('#rl-pen-reloj').style.width = (Pn.fase === 'eligiendo' ? clamp(Pn.reloj / Pn.limite, 0, 1) * 100 : 0) + '%';
    caja.querySelectorAll('[data-l]').forEach(b => { b.disabled = Pn.fase !== 'eligiendo' || !!mia; b.classList.toggle('elegido', mia === b.dataset.l); });
  }
  pintarMano();
  avisosJugadas();
}

if (['auto', 'penales'].some(k => new URLSearchParams(location.search).has(k))) empezar();
let antes = performance.now(), acum = 0;
function cuadro(ahora) {
  if ($('#rl-juego').hidden) { corriendo = false; return; }
  acum += Math.min(.1, (ahora - antes) / 1000); antes = ahora;
  while (acum >= 1 / 30) { RL.paso(1 / 30); acum -= 1 / 30; }
  dibujar(); hud();
  requestAnimationFrame(cuadro);
}
})();
