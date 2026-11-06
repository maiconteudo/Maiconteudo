/* =========================================================
   Corre do Dia — controle diário do motoboy
   Tudo salvo no celular (localStorage). Sem servidor.
   ========================================================= */
'use strict';

/* ---------- Categorias (símbolos de referência) ---------- */
const CAT_GANHO = {
  ifood:      { ico: '🍔', nome: 'iFood',      cor: '#ea1d2c', rapidos: [6, 7, 8, 10, 12, 15] },
  food99:     { ico: '🟡', nome: '99Food',     cor: '#facc15', rapidos: [6, 7, 8, 10, 12, 15] },
  grupo:      { ico: '📱', nome: 'Grupo',      cor: '#25d366', rapidos: [7, 8, 10, 12, 15, 20] },
  particular: { ico: '🤝', nome: 'Particular', cor: '#3b82f6', rapidos: [10, 15, 20, 25, 30, 50] },
  fixo:       { ico: '📌', nome: 'Fixo do dia', cor: '#a855f7', rapidos: [50, 80, 100, 120, 150, 200] },
  gorjeta:    { ico: '💵', nome: 'Gorjeta',    cor: '#22c55e', rapidos: [2, 3, 5, 10] },
};
const CAT_GASTO = {
  gasolina:   { ico: '⛽', nome: 'Gasolina',   cor: '#ef4444', rapidos: [10, 20, 30, 50] },
  marmita:    { ico: '🍱', nome: 'Marmita',    cor: '#f97316', rapidos: [15, 20, 25, 30] },
  bebida:     { ico: '🥤', nome: 'Bebida',     cor: '#06b6d4', rapidos: [3, 5, 7, 10] },
  manutencao: { ico: '🔧', nome: 'Manutenção', cor: '#94a3b8', rapidos: [20, 50, 100] },
  celular:    { ico: '📶', nome: 'Celular/Dados', cor: '#8b5cf6', rapidos: [5, 10, 20] },
  outros:     { ico: '📦', nome: 'Outros',     cor: '#64748b', rapidos: [5, 10, 20] },
};
const catInfo = (e) => (e.tipo === 'ganho' ? CAT_GANHO : CAT_GASTO)[e.cat] || { ico: '❔', nome: e.cat };

/* ---------- Estado / armazenamento ---------- */
const STORE_KEY = 'corredodia.v1';
const DEFAULTS = {
  settings: { kmPorLitro: 35, precoGasolina: 6.19, metaDia: 200, manterTela: true },
  shift: null,      // turno em andamento
  history: [],      // turnos fechados (mais recente primeiro)
};

let state = load();

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY));
    if (raw) return { ...DEFAULTS, ...raw, settings: { ...DEFAULTS.settings, ...raw.settings } };
  } catch (_) { /* dados corrompidos: começa do zero */ }
  return structuredClone(DEFAULTS);
}
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

/* ---------- Utilidades ---------- */
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brlCurto = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
const km1 = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function hms(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return [h, m, x].map((n) => String(n).padStart(2, '0')).join(':');
}
function hm(ms) {
  const min = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`;
}
const hora = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dataLonga = (t) => new Date(t).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });

function parseValor(txt) {
  const limpo = String(txt).replace(/[^\d,.-]/g, '');
  // "1.234,56" -> 1234.56 | "12,5" -> 12.5 | "12.5" -> 12.5
  const norm = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const n = parseFloat(norm);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2200);
}
function vibrar(ms = 30) { if (navigator.vibrate) navigator.vibrate(ms); }

function confirmar(texto, labelSim = 'Confirmar') {
  return new Promise((resolve) => {
    $('#confirmText').textContent = texto;
    $('#confirmYes').textContent = labelSim;
    const sheet = $('#confirmSheet');
    sheet.classList.remove('hidden');
    const fim = (r) => { sheet.classList.add('hidden'); $('#confirmYes').onclick = $('#confirmNo').onclick = null; resolve(r); };
    $('#confirmYes').onclick = () => fim(true);
    $('#confirmNo').onclick = () => fim(false);
  });
}

/* ---------- Cálculos do dia ---------- */
function tempos(shift, agora = Date.now()) {
  const fim = shift.endedAt || agora;
  const total = fim - shift.startedAt;
  let pausa = 0;
  for (const p of shift.pausas) pausa += (p.fim || fim) - p.inicio;
  return { total, pausa, rodando: total - pausa };
}

function calcular(shift, settings = state.settings) {
  const ganhos = {}, gastos = {};
  let totalGanho = 0, gastoSemGasolina = 0, gasolinaLancada = 0, entregas = 0;

  for (const e of shift.entries) {
    if (e.tipo === 'ganho') {
      ganhos[e.cat] = (ganhos[e.cat] || { valor: 0, qtd: 0 });
      ganhos[e.cat].valor += e.valor; ganhos[e.cat].qtd++;
      totalGanho += e.valor;
      if (e.cat !== 'fixo' && e.cat !== 'gorjeta') entregas++;
    } else {
      gastos[e.cat] = (gastos[e.cat] || { valor: 0, qtd: 0 });
      gastos[e.cat].valor += e.valor; gastos[e.cat].qtd++;
      if (e.cat === 'gasolina') gasolinaLancada += e.valor; else gastoSemGasolina += e.valor;
    }
  }

  const kmL = settings.kmPorLitro || 35;
  const preco = settings.precoGasolina || 0;
  const litros = shift.km / kmL;
  const gasolinaEstimada = litros * preco;
  // Regra: se lançou abastecimento, usa o valor lançado; se não, estima pelo km rodado.
  const usaLancada = gasolinaLancada > 0;
  const gasolina = usaLancada ? gasolinaLancada : gasolinaEstimada;

  const totalGasto = gastoSemGasolina + gasolina;
  const lucro = totalGanho - totalGasto;
  const t = tempos(shift);
  const horasRodando = t.rodando / 3600000;

  return {
    ganhos, gastos, totalGanho, totalGasto, lucro, entregas,
    gasolina, gasolinaEstimada, gasolinaLancada, usaLancada, litros, kmL, preco,
    tempos: t,
    porHora: horasRodando > 0.05 ? lucro / horasRodando : 0,
    porKm: shift.km > 0.5 ? lucro / shift.km : 0,
    mediaEntrega: entregas ? (totalGanho - (ganhos.fixo?.valor || 0) - (ganhos.gorjeta?.valor || 0)) / entregas : 0,
  };
}

/* ---------- GPS: contagem de km ---------- */
let watchId = null;
const GPS_PRECISAO_MAX = 35;  // metros: ignora leituras piores que isso
const GPS_PASSO_MIN = 12;     // metros: ignora tremidas do GPS parado
const GPS_VEL_MAX = 45;       // m/s (~160 km/h): ignora saltos impossíveis

function distanciaM(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function gpsBadge(cls, txt) {
  const b = $('#gpsBadge');
  b.className = 'badge ' + cls;
  b.textContent = txt;
}

function iniciarGPS() {
  if (!('geolocation' in navigator)) { gpsBadge('badge-err', '📍 Sem GPS'); return; }
  if (watchId !== null) return;
  gpsBadge('badge-weak', '📍 Procurando…');
  watchId = navigator.geolocation.watchPosition(onPosicao, onErroGPS, {
    enableHighAccuracy: true, maximumAge: 0, timeout: 20000,
  });
}
function pararGPS() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  gpsBadge('badge-off', '📍 GPS desligado');
}

function onPosicao(pos) {
  const s = state.shift;
  if (!s) return;
  const { latitude: lat, longitude: lng, accuracy } = pos.coords;
  const acc = Math.round(accuracy);

  if (accuracy > GPS_PRECISAO_MAX) { gpsBadge('badge-weak', `📍 Sinal fraco (±${acc} m)`); return; }
  gpsBadge('badge-ok', `📍 GPS ok (±${acc} m)`);

  const p = { lat, lng, t: pos.timestamp || Date.now() };
  if (!s.lastPos) { s.lastPos = p; s.track.push([lat, lng, p.t]); save(); return; }

  const d = distanciaM(s.lastPos, p);
  if (d < GPS_PASSO_MIN) return;                 // parado / tremida
  const dt = (p.t - s.lastPos.t) / 1000;
  if (dt > 0 && d / dt > GPS_VEL_MAX) return;    // salto impossível

  s.km += d / 1000;
  s.lastPos = p;
  // trilha resumida (para mapa no futuro): um ponto a cada ~50 m
  const ult = s.track[s.track.length - 1];
  if (!ult || distanciaM({ lat: ult[0], lng: ult[1] }, p) >= 50) {
    s.track.push([+lat.toFixed(6), +lng.toFixed(6), p.t]);
    if (s.track.length > 5000) s.track = s.track.filter((_, i) => i % 2 === 0);
  }
  save();
  renderStats();
}

function onErroGPS(err) {
  if (err.code === err.PERMISSION_DENIED) {
    gpsBadge('badge-err', '📍 GPS bloqueado');
    toast('⚠️ Permita a localização para contar os km');
  } else {
    gpsBadge('badge-weak', '📍 Sem sinal');
  }
}

/* ---------- Tela sempre ligada (Wake Lock) ---------- */
let wakeLock = null;
async function pedirTelaLigada() {
  if (!state.settings.manterTela || !('wakeLock' in navigator) || !state.shift) return;
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch (_) { /* sem suporte */ }
}
function soltarTela() { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.shift) { pedirTelaLigada(); renderAll(); }
});

/* ---------- Turno: ligar / pausar / desligar ---------- */
function ligar() {
  state.shift = {
    id: uid(), startedAt: Date.now(), endedAt: null,
    pausas: [], entries: [], km: 0, lastPos: null, track: [],
  };
  save();
  iniciarGPS();
  pedirTelaLigada();
  vibrar(60);
  toast('🟢 Turno ligado. Bom corre!');
  renderAll();
}

function alternarDisponivel() {
  const s = state.shift;
  if (!s) return;
  const aberta = s.pausas.find((p) => !p.fim);
  if (aberta) { aberta.fim = Date.now(); toast('🟢 Disponível de novo'); }
  else { s.pausas.push({ inicio: Date.now(), fim: null }); toast('🟡 Em pausa'); }
  vibrar();
  save();
  renderAll();
}

async function desligar() {
  const s = state.shift;
  if (!s) return;
  const ok = await confirmar('⏻ Desligar e fechar o dia?', 'Desligar');
  if (!ok) return;
  const agora = Date.now();
  s.pausas.forEach((p) => { if (!p.fim) p.fim = agora; });
  s.endedAt = agora;
  delete s.lastPos;
  state.history.unshift(s);
  state.shift = null;
  save();
  pararGPS();
  soltarTela();
  vibrar([60, 60, 60]);
  renderAll();
  abrirResumo(s, true);
}

/* ---------- Lançamentos ---------- */
let sheetTipo = 'ganho', sheetCat = 'ifood';

function abrirLancamento(tipo) {
  if (!state.shift) { toast('⏻ Ligue o turno primeiro'); return; }
  sheetTipo = tipo;
  const cats = tipo === 'ganho' ? CAT_GANHO : CAT_GASTO;
  // lembra a última categoria usada desse tipo
  const ultima = [...state.shift.entries].reverse().find((e) => e.tipo === tipo);
  sheetCat = ultima ? ultima.cat : Object.keys(cats)[0];

  $('#sheetTitle').textContent = tipo === 'ganho' ? '➕ Nova entrega / ganho' : '➖ Novo gasto';
  $('#btnSaveEntry').className = 'btn btn-big ' + (tipo === 'ganho' ? 'btn-primary' : 'btn-danger');
  $('#btnSaveEntry').style.width = '100%';
  $('#amount').value = '';
  $('#note').value = '';
  renderChips();
  $('#entrySheet').classList.remove('hidden');
  setTimeout(() => $('#amount').focus(), 150);
}

function renderChips() {
  const cats = sheetTipo === 'ganho' ? CAT_GANHO : CAT_GASTO;
  $('#catChips').innerHTML = Object.entries(cats).map(([k, c]) =>
    `<button class="chip ${k === sheetCat ? 'sel' : ''}" data-cat="${k}" style="--chip:${c.cor}"><b>${c.ico}</b>${c.nome}</button>`
  ).join('');
  $('#quickValues').innerHTML = cats[sheetCat].rapidos.map((v) =>
    `<button data-v="${v}">R$ ${v}</button>`
  ).join('');
}

function salvarLancamento() {
  const valor = parseValor($('#amount').value);
  if (!(valor > 0)) { toast('Digite um valor'); $('#amount').focus(); return; }
  state.shift.entries.push({
    id: uid(), tipo: sheetTipo, cat: sheetCat, valor,
    nota: $('#note').value.trim(), t: Date.now(),
  });
  save();
  fecharFolhas();
  vibrar();
  const c = catInfo({ tipo: sheetTipo, cat: sheetCat });
  toast(`${c.ico} ${sheetTipo === 'ganho' ? '+' : '−'} ${brl(valor)}`);
  renderAll();
}

async function apagarLancamento(id) {
  const e = state.shift?.entries.find((x) => x.id === id);
  if (!e) return;
  const c = catInfo(e);
  if (!(await confirmar(`🗑️ Apagar ${c.ico} ${c.nome} ${brl(e.valor)}?`, 'Apagar'))) return;
  state.shift.entries = state.shift.entries.filter((x) => x.id !== id);
  save();
  renderAll();
}

function fecharFolhas() { $$('.sheet-backdrop').forEach((s) => s.classList.add('hidden')); }

/* ---------- Resumo do dia ---------- */
function abrirResumo(shift, acabouDeFechar = false) {
  const r = calcular(shift);
  const meta = state.settings.metaDia || 0;
  const pct = meta ? Math.min(100, Math.max(0, (r.lucro / meta) * 100)) : 0;

  const linhas = (obj, cats, sinal) => Object.entries(obj)
    .sort((a, b) => b[1].valor - a[1].valor)
    .map(([k, v]) => {
      const c = cats[k] || { ico: '❔', nome: k };
      return `<div class="sum-line"><span>${c.ico} ${c.nome} <small class="muted">×${v.qtd}</small></span><span class="${sinal}">${brl(v.valor)}</span></div>`;
    }).join('');

  const gastosSemGas = { ...r.gastos }; delete gastosSemGas.gasolina;
  const notaGas = r.usaLancada
    ? `Usando o abastecimento lançado. Pelos km rodados seria ~${brl(r.gasolinaEstimada)}.`
    : `Estimado: ${km1(shift.km)} km ÷ ${r.kmL} km/l × ${brl(r.preco)} = ${r.litros.toFixed(2).replace('.', ',')} L.`;

  $('#summaryTitle').textContent = acabouDeFechar ? '🏁 Dia fechado!' : '📊 Resumo do dia';
  $('#summaryBody').innerHTML = `
    <p class="muted" style="margin-top:0">📅 ${dataLonga(shift.startedAt)} · ${hora(shift.startedAt)} → ${hora(shift.endedAt || Date.now())}</p>

    <div class="sum-hero">
      <div class="lbl">💰 LUCRO LÍQUIDO</div>
      <div class="big ${r.lucro >= 0 ? 'pos' : 'neg'}">${brl(r.lucro)}</div>
      ${meta ? `<div class="lbl">🎯 Meta ${brl(meta)} · ${Math.round(pct)}%</div><div class="goal-bar"><div style="width:${pct}%"></div></div>` : ''}
    </div>

    <div class="sum-grid">
      <div class="stat"><span class="stat-ico">⏱️</span><span class="stat-val">${hm(r.tempos.total)}</span><span class="stat-lbl">ligado (🟡 pausa ${hm(r.tempos.pausa)})</span></div>
      <div class="stat"><span class="stat-ico">🛣️</span><span class="stat-val">${km1(shift.km)} km</span><span class="stat-lbl">rodados</span></div>
      <div class="stat"><span class="stat-ico">⚡</span><span class="stat-val">${brl(r.porHora)}</span><span class="stat-lbl">por hora rodando</span></div>
      <div class="stat"><span class="stat-ico">📍</span><span class="stat-val">${brl(r.porKm)}</span><span class="stat-lbl">por km</span></div>
      <div class="stat"><span class="stat-ico">📦</span><span class="stat-val">${r.entregas}</span><span class="stat-lbl">entregas</span></div>
      <div class="stat"><span class="stat-ico">🧮</span><span class="stat-val">${brl(r.mediaEntrega)}</span><span class="stat-lbl">média por entrega</span></div>
    </div>

    <div class="sum-sec">
      <h3>🟢 Ganhos</h3>
      ${linhas(r.ganhos, CAT_GANHO, 'pos') || '<div class="muted">Nenhum ganho lançado.</div>'}
      <div class="sum-line total"><span>Total ganho</span><span class="pos">${brl(r.totalGanho)}</span></div>
    </div>

    <div class="sum-sec">
      <h3>🔴 Gastos</h3>
      <div class="sum-line"><span>⛽ Gasolina ${r.usaLancada ? '<small class="muted">(lançada)</small>' : '<small class="muted">(pelo km)</small>'}</span><span class="neg">${brl(r.gasolina)}</span></div>
      <div class="sum-note">${notaGas}</div>
      ${linhas(gastosSemGas, CAT_GASTO, 'neg')}
      <div class="sum-line total"><span>Total gasto</span><span class="neg">${brl(r.totalGasto)}</span></div>
    </div>

    <div class="sum-line total" style="font-size:1.15rem"><span>💰 Ganhos − Gastos</span><span class="${r.lucro >= 0 ? 'pos' : 'neg'}">${brl(r.lucro)}</span></div>

    ${shift.endedAt ? `<div class="row" style="margin-top:14px">
      <button class="btn" data-share="${shift.id}">📤 Compartilhar</button>
      <button class="btn btn-danger" data-delday="${shift.id}">🗑️ Apagar dia</button>
    </div>` : ''}
  `;
  $('#summarySheet').classList.remove('hidden');
}

function textoResumo(shift) {
  const r = calcular(shift);
  const l = [`🏍️ *Corre do dia* — ${dataLonga(shift.startedAt)}`,
    `⏱️ ${hm(r.tempos.total)} ligado · 🛣️ ${km1(shift.km)} km · 📦 ${r.entregas} entregas`, ''];
  for (const [k, v] of Object.entries(r.ganhos)) l.push(`${CAT_GANHO[k]?.ico || ''} ${CAT_GANHO[k]?.nome || k}: ${brl(v.valor)}`);
  l.push(`⛽ Gasolina: −${brl(r.gasolina)}`);
  for (const [k, v] of Object.entries(r.gastos)) if (k !== 'gasolina') l.push(`${CAT_GASTO[k]?.ico || ''} ${CAT_GASTO[k]?.nome || k}: −${brl(v.valor)}`);
  l.push('', `💰 *Lucro: ${brl(r.lucro)}* (${brl(r.porHora)}/h)`);
  return l.join('\n');
}

async function compartilhar(id) {
  const s = state.history.find((x) => x.id === id);
  if (!s) return;
  const text = textoResumo(s);
  if (navigator.share) { try { await navigator.share({ text }); return; } catch (_) { /* cancelado */ } }
  try { await navigator.clipboard.writeText(text); toast('📋 Resumo copiado'); } catch (_) { toast('Não foi possível copiar'); }
}

async function apagarDia(id) {
  if (!(await confirmar('🗑️ Apagar este dia do histórico?', 'Apagar'))) return;
  state.history = state.history.filter((x) => x.id !== id);
  save();
  fecharFolhas();
  renderAll();
}

/* ---------- Renderização ---------- */
function renderStats() {
  const s = state.shift;
  if (!s) { $('#kmVal').textContent = '0,0'; $('#countVal').textContent = '0'; $('#netVal').textContent = 'R$ 0'; return; }
  const r = calcular(s);
  $('#kmVal').textContent = km1(s.km);
  $('#countVal').textContent = r.entregas;
  const nv = $('#netVal');
  nv.textContent = brlCurto(r.lucro);
  nv.className = 'stat-val ' + (r.lucro >= 0 ? 'pos' : 'neg');
}

function renderTimer() {
  const s = state.shift;
  const card = $('#shiftCard');
  if (!s) {
    card.className = 'card shift-card';
    $('#shiftStatus').textContent = '⚪ Turno desligado';
    $('#timer').textContent = '00:00:00';
    $('#timerSub').textContent = 'Aperte LIGAR para começar o dia';
    return;
  }
  const t = tempos(s);
  const pausado = s.pausas.some((p) => !p.fim);
  card.className = 'card shift-card ' + (pausado ? 'paused' : 'on');
  $('#shiftStatus').textContent = pausado ? '🟡 Em pausa (indisponível)' : '🟢 Disponível — rodando';
  $('#timer').textContent = hms(t.total);
  $('#timerSub').textContent = `Ligado às ${hora(s.startedAt)} · 🟢 ${hm(t.rodando)} · 🟡 ${hm(t.pausa)}`;
}

function renderEntries() {
  const list = $('#entryList');
  const items = state.shift ? [...state.shift.entries].reverse() : [];
  $('#entryEmpty').classList.toggle('hidden', items.length > 0);
  list.innerHTML = items.map((e) => {
    const c = catInfo(e);
    const sinal = e.tipo === 'ganho' ? '+' : '−';
    return `<li class="entry">
      <span class="entry-ico">${c.ico}</span>
      <div class="entry-main">
        <div class="entry-cat">${c.nome}</div>
        <div class="entry-meta">${hora(e.t)}${e.nota ? ' · ' + escapeHtml(e.nota) : ''}</div>
      </div>
      <span class="entry-val ${e.tipo === 'ganho' ? 'pos' : 'neg'}">${sinal} ${brl(e.valor)}</span>
      <button class="del" data-del="${e.id}" aria-label="Apagar">🗑️</button>
    </li>`;
  }).join('');
}

function renderHistory() {
  const h = state.history;
  $('#historyEmpty').classList.toggle('hidden', h.length > 0);
  $('#historyList').innerHTML = h.map((s) => {
    const r = calcular(s);
    return `<li class="hist" data-day="${s.id}">
      <span class="entry-ico">📅</span>
      <div class="entry-main">
        <div class="entry-cat">${dataLonga(s.startedAt)}</div>
        <div class="entry-meta">⏱️ ${hm(r.tempos.total)} · 🛣️ ${km1(s.km)} km · 📦 ${r.entregas}</div>
      </div>
      <span class="entry-val ${r.lucro >= 0 ? 'pos' : 'neg'}">${brl(r.lucro)}</span>
    </li>`;
  }).join('');

  // total dos últimos 7 dias
  const limite = Date.now() - 7 * 864e5;
  const semana = h.filter((s) => s.startedAt >= limite);
  if (!semana.length) { $('#weekTotal').innerHTML = ''; return; }
  let lucro = 0, km = 0, ms = 0;
  for (const s of semana) { const r = calcular(s); lucro += r.lucro; km += s.km; ms += r.tempos.total; }
  $('#weekTotal').innerHTML = `🗓️ <b>Últimos 7 dias</b> (${semana.length} ${semana.length > 1 ? 'dias' : 'dia'})<br>
    💰 <b class="${lucro >= 0 ? 'pos' : 'neg'}">${brl(lucro)}</b> · ⏱️ ${hm(ms)} · 🛣️ ${km1(km)} km`;
}

function renderControls() {
  const on = !!state.shift;
  const btn = $('#btnPower');
  btn.className = 'btn-power ' + (on ? 'on' : 'off');
  btn.textContent = on ? '⏻ DESLIGAR' : '⏻ LIGAR';
  const av = $('#btnAvail');
  av.classList.toggle('hidden', !on);
  if (on) {
    const pausado = state.shift.pausas.some((p) => !p.fim);
    av.classList.toggle('paused', pausado);
    av.textContent = pausado ? '🟡 Em pausa — tocar p/ ficar disponível' : '🟢 Disponível — tocar p/ pausar';
  }
  $$('.quick').forEach((b) => (b.disabled = !on));
}

function renderAll() { renderControls(); renderTimer(); renderStats(); renderEntries(); renderHistory(); }

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- Ajustes e backup ---------- */
function carregarAjustes() {
  const s = state.settings;
  $('#setKmL').value = s.kmPorLitro;
  $('#setFuel').value = s.precoGasolina;
  $('#setGoal').value = s.metaDia;
  $('#setWake').checked = s.manterTela;
}
function salvarAjustes() {
  const n = (sel, def) => { const v = parseFloat($(sel).value); return Number.isFinite(v) && v >= 0 ? v : def; };
  state.settings.kmPorLitro = n('#setKmL', 35) || 35;
  state.settings.precoGasolina = n('#setFuel', 6.19);
  state.settings.metaDia = n('#setGoal', 0);
  state.settings.manterTela = $('#setWake').checked;
  save();
  if (state.settings.manterTela) pedirTelaLigada(); else soltarTela();
  toast('💾 Ajustes salvos');
  renderAll();
}

function baixar(nome, conteudo, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportar() {
  baixar(`corre-do-dia-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state), 'application/json');
}
function exportarCsv() {
  const cab = ['data', 'inicio', 'fim', 'horas_ligado', 'horas_pausa', 'km', 'entregas', 'ganhos', 'gasolina', 'outros_gastos', 'lucro'];
  const linhas = state.history.map((s) => {
    const r = calcular(s);
    const f = (v) => v.toFixed(2).replace('.', ',');
    return [new Date(s.startedAt).toLocaleDateString('pt-BR'), hora(s.startedAt), hora(s.endedAt),
      f(r.tempos.total / 36e5), f(r.tempos.pausa / 36e5), f(s.km), r.entregas,
      f(r.totalGanho), f(r.gasolina), f(r.totalGasto - r.gasolina), f(r.lucro)].join(';');
  });
  baixar('corre-do-dia.csv', '﻿' + [cab.join(';'), ...linhas].join('\n'), 'text/csv');
}
function importar(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const dados = JSON.parse(reader.result);
      if (!Array.isArray(dados.history)) throw new Error('formato');
      if (!(await confirmar('⬆️ Substituir os dados atuais pelo backup?', 'Importar'))) return;
      state = { ...DEFAULTS, ...dados, settings: { ...DEFAULTS.settings, ...dados.settings } };
      save();
      carregarAjustes();
      if (state.shift) iniciarGPS(); else pararGPS();
      renderAll();
      toast('✅ Backup importado');
    } catch (_) { toast('❌ Arquivo inválido'); }
  };
  reader.readAsText(file);
}

/* ---------- Eventos ---------- */
function irPara(view) {
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === view));
  if (view === 'settings') carregarAjustes();
  window.scrollTo(0, 0);
}

$('#btnPower').addEventListener('click', () => (state.shift ? desligar() : ligar()));
$('#btnAvail').addEventListener('click', alternarDisponivel);
$$('[data-open]').forEach((b) => b.addEventListener('click', () => abrirLancamento(b.dataset.open)));
$$('.tab').forEach((t) => t.addEventListener('click', () => irPara(t.dataset.view)));

$('#catChips').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-cat]');
  if (!b) return;
  sheetCat = b.dataset.cat;
  renderChips();
});
$('#quickValues').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-v]');
  if (b) $('#amount').value = b.dataset.v.replace('.', ',');
});
$('#btnSaveEntry').addEventListener('click', salvarLancamento);
$('#amount').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') salvarLancamento(); });

$('#entryList').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-del]');
  if (b) apagarLancamento(b.dataset.del);
});
$('#historyList').addEventListener('click', (ev) => {
  const li = ev.target.closest('[data-day]');
  const s = li && state.history.find((x) => x.id === li.dataset.day);
  if (s) abrirResumo(s);
});
$('#summaryBody').addEventListener('click', (ev) => {
  const sh = ev.target.closest('[data-share]');
  if (sh) return compartilhar(sh.dataset.share);
  const del = ev.target.closest('[data-delday]');
  if (del) apagarDia(del.dataset.delday);
});

// fechar folhas: botão ✕ ou toque fora
$$('.sheet-backdrop').forEach((bd) => bd.addEventListener('click', (ev) => {
  if (bd.id === 'confirmSheet') return;
  if (ev.target === bd || ev.target.closest('[data-close]')) bd.classList.add('hidden');
}));

$('#btnSaveSettings').addEventListener('click', salvarAjustes);
$('#btnExport').addEventListener('click', exportar);
$('#btnCsv').addEventListener('click', exportarCsv);
$('#btnImport').addEventListener('click', () => $('#importFile').click());
$('#importFile').addEventListener('change', (ev) => { if (ev.target.files[0]) importar(ev.target.files[0]); ev.target.value = ''; });

/* ---------- Início ---------- */
renderAll();
setInterval(renderTimer, 1000);

// Se o app foi fechado com o turno ligado, retoma de onde parou.
if (state.shift) { iniciarGPS(); pedirTelaLigada(); }

// Funciona offline depois da primeira abertura.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
