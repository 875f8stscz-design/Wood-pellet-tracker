/* ProteinTracker web app — data via Google Apps Script backend (google-apps-script/Code.gs). */
'use strict';

const DEFAULT_SETTINGS = { goalG: 100 };

const state = {
  entries: [],
  settings: { ...DEFAULT_SETTINGS },
  backendUrl: localStorage.getItem('proteinBackendUrl') || ''
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const todayKey = () => new Date().toISOString().slice(0, 10);
const dayKey = (iso) => String(iso).slice(0, 10);
const fmtDay = (k) => new Date(k + 'T12:00:00').toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fmtTime = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }); };

/* ---------- Backend API (zelfde patroon als pellet-app) ---------- */
async function api(action, payload) {
  if (!state.backendUrl) throw new Error('Backend URL staat niet in Instellingen.');
  if (action === 'list') {
    const r = await fetch(state.backendUrl + '?action=list', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  const r = await fetch(state.backendUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

function setSync(text, cls) { const el = $('#syncStatus'); el.textContent = text; el.className = 'sync' + (cls ? ' ' + cls : ''); }

async function load() {
  if (!state.backendUrl) { setSync('stel backend URL in bij Instellingen', 'err'); renderAll(); return; }
  setSync('synchroniseren…');
  try {
    const res = await api('list');
    if (!res.ok) throw new Error(res.error || 'laden mislukt');
    state.entries = res.entries || [];
    state.settings = { ...DEFAULT_SETTINGS, ...(res.settings || {}) };
    if (state.settings.goalG != null) state.settings.goalG = Number(state.settings.goalG);
    setSync('gesynchroniseerd ' + new Date().toLocaleTimeString('nl-NL'), 'ok');
  } catch (err) { setSync('fout: ' + err.message, 'err'); }
  renderAll();
}

/* ---------- Data groeperen per dag ---------- */
function byDay() {
  const days = {};
  state.entries.forEach(e => { const k = dayKey(e.date); (days[k] = days[k] || []).push(e); });
  Object.values(days).forEach(list => list.sort((a, b) => (a.date < b.date ? 1 : -1)));
  return days;
}
function dayTotal(items) { return items.reduce((s, e) => s + (Number(e.proteinG) || 0), 0); }

/* ---------- Eiwit berekenen ---------- */
function calcProtein() {
  const prodName = $('#fProduct').value.trim();
  const amount = Number($('#fAmount').value) || 0;
  const unit = $('#fUnit').value;
  const food = FOODS.find(f => f.n.toLowerCase() === prodName.toLowerCase());
  if (!food || amount <= 0) return null;
  if (unit === 'g') return +(food.p100 * amount / 100).toFixed(1);
  return +(food.perPortie * amount).toFixed(1); // portie/stuk
}

/* ---------- Lichte spraak/tekst-parse: "150 g kip" of "2 eieren" ---------- */
function parseText(t) {
  const s = t.toLowerCase().replace(',', '.');
  const food = findFood(s);
  const mG = s.match(/(\d+(?:\.\d+)?)\s*(?:g|gram|grammen)\b/);
  const mP = s.match(/(\d+(?:\.\d+)?)\s*(?:portie|porties|stuks|st|stuk)\b/);
  const mEi = s.match(/(\d+)\s*(?:ei|eieren|eitje)\b/);
  if (mG) return { food, amount: Number(mG[1]), unit: 'g' };
  if (mP) return { food, amount: Number(mP[1]), unit: 'portie' };
  if (mEi) return { food: FOODS.find(f => f.n.startsWith('Ei (')), amount: Number(mEi[1]), unit: 'portie' };
  return { food, amount: null, unit: 'g' };
}

/* ---------- Spraakherkenning (alleen waar ondersteund: Android/Chrome/laptop) ---------- */
let recog = null;
function speechSupported() { return 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window; }
function initSpeech() {
  const btn = $('#micBtn');
  if (!speechSupported()) { btn.classList.add('hidden'); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  btn.addEventListener('click', () => {
    if (recog) { recog.stop(); return; }
    recog = new SR();
    recog.lang = 'nl-NL';
    recog.interimResults = false;
    recog.maxAlternatives = 1;
    btn.classList.add('listening');
    recog.onresult = (ev) => { $('#fText').value = ev.results[0][0].transcript; applyParseHint(); };
    recog.onend = () => { btn.classList.remove('listening'); recog = null; };
    recog.onerror = () => { btn.classList.remove('listening'); recog = null; };
    recog.start();
  });
}

function applyParseHint() {
  const t = $('#fText').value.trim();
  const p = parseText(t);
  const hint = $('#parseHint');
  if (!t) { hint.textContent = ''; return; }
  if (p.food && p.amount) {
    hint.textContent = `Gevonden: ${p.food.n} — ${p.amount} ${p.unit === 'g' ? 'g' : 'portie(s)'} ≈ ${p.unit === 'g' ? (p.food.p100 * p.amount / 100).toFixed(1) : (p.food.perPortie * p.amount).toFixed(1)} g eiwit. Pas evt. aan en sla op.`;
    if (!$('#fProduct').value) $('#fProduct').value = p.food.n;
    if (!$('#fAmount').value || $('#fAmount').value === '100') $('#fAmount').value = p.amount;
    $('#fUnit').value = p.unit;
    updateProteinPreview();
  } else if (p.food) {
    hint.textContent = `Product herkend: ${p.food.n}. Vul hoeveelheid in.`;
  } else {
    hint.textContent = 'Geen product herkend — kies er een uit de lijst of vul handmatig gram eiwit in.';
  }
}

function updateProteinPreview() {
  const c = calcProtein();
  if (c != null) $('#fProtein').value = c;
}

/* ---------- Rendering ---------- */
function renderAll() { renderToday(); renderDays(); renderSettings(); }

function renderToday() {
  const goal = Number(state.settings.goalG) || 100;
  const days = byDay();
  const today = days[todayKey()] || [];
  const total = dayTotal(today);
  $('#todayLabel').textContent = fmtDay(todayKey());
  const pct = Math.min(100, (total / goal) * 100);
  $('#dayCard').innerHTML =
    '<div class="muted" style="font-weight:700;color:var(--text)">Vandaag</div>' +
    '<div class="big">' + total.toFixed(0) + ' g <span class="muted" style="font-size:14px;font-weight:400">/ doel ' + goal + ' g</span></div>' +
    '<div class="goalbar"><div style="width:' + pct + '%"></div></div>' +
    '<div class="muted">' + today.length + ' maaltijd(en) · ' + (goal - total > 0 ? 'nog ' + (goal - total).toFixed(0) + ' g te gaan' : 'doel gehaald! 🎉') + '</div>';

  const list = $('#itemList');
  if (!today.length) { list.innerHTML = '<div class="empty">Nog niets ingegeven vandaag. Tik op + om te beginnen (typen mag, spreken ook).</div>'; return; }
  list.innerHTML = today.map(e =>
    '<div class="item" data-id="' + e.id + '">' +
    '<div class="body"><div class="title">' + escapeHtml(e.product || 'Vrije invoer') + '</div>' +
    '<div class="sub">' + escapeHtml([e.amountG ? e.amountG + ' g' : (e.units ? e.units + ' portie(s)' : ''), e.text].filter(Boolean).join(' · ')) + (e.date ? ' · ' + fmtTime(e.date) : '') + '</div></div>' +
    '<div class="prot">' + (Number(e.proteinG) || 0).toFixed(0) + ' g</div></div>'
  ).join('');
  $$('#itemList .item').forEach(el => el.addEventListener('click', () => openItemForm(el.dataset.id)));
}

function renderDays() {
  const goal = Number(state.settings.goalG) || 100;
  const days = byDay();
  const keys = Object.keys(days).sort().reverse();
  $('#dayList').innerHTML = keys.length ? keys.map(k => {
    const items = days[k];
    const total = dayTotal(items);
    const pct = Math.min(100, (total / goal) * 100);
    return '<div class="day"><div class="top"><span>' + fmtDay(k) + '</span><span>' + total.toFixed(0) + ' / ' + goal + ' g</span></div>' +
      '<div class="bar' + (total >= goal ? ' over' : '') + '"><div style="width:' + pct + '%"></div></div>' +
      '<div class="meta">' + items.length + ' items</div></div>';
  }).join('') : '<div class="empty">Nog geen dagen met invoer.</div>';
  drawWeekChart(days, goal);
}

function drawWeekChart(days, goal) {
  const c = $('#weekChart');
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth || 320, h = 160;
  c.width = w * dpr; c.height = h * dpr;
  const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const keys = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); keys.push(d.toISOString().slice(0, 10)); }
  const totals = keys.map(k => dayTotal(days[k] || []));
  const max = Math.max(goal, ...totals, 10);
  const bw = w / keys.length;
  // doel-lijn
  ctx.strokeStyle = '#dc2626'; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(0, h - 18 - (goal / max) * (h - 30)); ctx.lineTo(w, h - 18 - (goal / max) * (h - 30)); ctx.stroke();
  ctx.setLineDash([]);
  totals.forEach((t, i) => {
    const bh = (t / max) * (h - 30);
    ctx.fillStyle = t >= goal ? '#14532d' : '#2e9e5b';
    ctx.fillRect(i * bw + 3, h - 18 - bh, bw - 6, bh);
    ctx.fillStyle = '#6b7a6e'; ctx.font = '9px sans-serif'; ctx.textAlign = 'center';
    const d = new Date(keys[i] + 'T12:00:00');
    ctx.fillText(d.toLocaleDateString('nl-NL', { weekday: 'short' }), i * bw + bw / 2, h - 5);
    if (t > 0) { ctx.fillStyle = '#14210f'; ctx.fillText(t.toFixed(0), i * bw + bw / 2, h - 20 - bh); }
  });
  $('#weekHint').textContent = 'Laatste 7 dagen (balken) vs doel (rode stippellijn).';
}

function renderSettings() {
  $('#backendUrl').value = state.backendUrl;
  $('#goalG').value = state.settings.goalG || 100;
  // productlijst in datalist
  const dl = $('#foodList');
  dl.innerHTML = FOODS.map(f => '<option value="' + f.n + '">').join('');
}

/* ---------- Formulier ---------- */
let editingId = null;
function openItemForm(id) {
  editingId = id || null;
  const e = id ? state.entries.find(x => x.id === id) : null;
  $('#modalTitle').textContent = e ? 'Maaltijd bewerken' : 'Nieuwe maaltijd';
  $('#fProduct').value = e && e.product ? e.product : '';
  $('#fAmount').value = e ? (e.amountG != null ? e.amountG : (e.units || 1)) : 100;
  $('#fUnit').value = e && e.amountG != null ? 'g' : 'portie';
  $('#fProtein').value = e && e.proteinG != null ? e.proteinG : 0;
  $('#fText').value = e && e.text ? e.text : '';
  $('#parseHint').textContent = '';
  $('#deleteBtn').classList.toggle('hidden', !e);
  $('#modal').classList.remove('hidden');
}

async function submitItem(ev) {
  ev.preventDefault();
  const item = {
    id: editingId || undefined,
    date: editingId ? (state.entries.find(x => x.id === editingId).date) : new Date().toISOString(),
    text: $('#fText').value.trim() || null,
    product: $('#fProduct').value.trim() || null,
    amountG: $('#fUnit').value === 'g' ? (Number($('#fAmount').value) || null) : null,
    units: $('#fUnit').value === 'portie' ? (Number($('#fAmount').value) || null) : null,
    proteinG: Number($('#fProtein').value) || 0
  };
  setSync('opslaan…');
  try {
    const res = await api('saveEntry', { entry: item });
    if (!res.ok) throw new Error(res.error || 'opslaan mislukt');
    $('#modal').classList.add('hidden');
    await load();
  } catch (err) { setSync('fout: ' + err.message, 'err'); alert('Opslaan mislukt: ' + err.message); }
}

async function deleteCurrent() {
  if (!editingId) return;
  if (!confirm('Dit item verwijderen?')) return;
  try { await api('deleteEntry', { id: editingId }); $('#modal').classList.add('hidden'); await load(); }
  catch (err) { alert('Verwijderen mislukt: ' + err.message); }
}

async function submitSettings(ev) {
  ev.preventDefault();
  state.backendUrl = $('#backendUrl').value.trim().replace(/\/$/, '');
  localStorage.setItem('proteinBackendUrl', state.backendUrl);
  const s = { goalG: Number($('#goalG').value) || 100 };
  try {
    if (state.backendUrl) { const res = await api('saveSettings', { settings: s }); if (res.ok) state.settings = { ...DEFAULT_SETTINGS, ...res.settings }; }
    else state.settings = { ...DEFAULT_SETTINGS, ...s };
    await load();
    alert('Instellingen opgeslagen.');
  } catch (err) { alert('Opslaan mislukt: ' + err.message); }
}

function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* ---------- Tabs & wiring ---------- */
window.addEventListener('DOMContentLoaded', () => {
  $$('#tabbar button').forEach(b => b.addEventListener('click', () => {
    $$('#tabbar button').forEach(x => x.classList.toggle('active', x === b));
    $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + b.dataset.tab));
    if (b.dataset.tab === 'days') renderDays();
  }));
  $('#addBtn').addEventListener('click', () => openItemForm(null));
  $('#itemForm').addEventListener('submit', submitItem);
  $('#deleteBtn').addEventListener('click', deleteCurrent);
  $('#cancelBtn').addEventListener('click', () => $('#modal').classList.add('hidden'));
  $('#fProduct').addEventListener('input', updateProteinPreview);
  $('#fAmount').addEventListener('input', updateProteinPreview);
  $('#fUnit').addEventListener('change', updateProteinPreview);
  $('#fText').addEventListener('input', applyParseHint);
  $('#settingsForm').addEventListener('submit', submitSettings);
  $('#testSyncBtn').addEventListener('click', () => {
    state.backendUrl = $('#backendUrl').value.trim().replace(/\/$/, '');
    localStorage.setItem('proteinBackendUrl', state.backendUrl);
    load();
  });
  initSpeech();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  load();
});
window.addEventListener('resize', () => { if ($('#tab-days').classList.contains('active')) renderDays(); });
