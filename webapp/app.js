/* PelletTracker web app — talks to the Google Apps Script backend (see google-apps-script/Code.gs). */
'use strict';

const DEFAULT_SETTINGS = {
  brand: '', bagWeightKg: 16, bunkerCapacityBags: 13, minBagsWarning: 1,
  pricePerBag: 0, baseCoils: 16, initialStockBags: null, avgBagsPerDay: null
};

const state = {
  entries: [],
  settings: { ...DEFAULT_SETTINGS },
  backendUrl: localStorage.getItem('pelletBackendUrl') || '',
  range: '30',
  editingId: null
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

/* ---------- Backend API ---------- */

async function api(action, payload) {
  if (!state.backendUrl) throw new Error('Backend URL not set — open Settings.');
  if (action === 'list') {
    const r = await fetch(state.backendUrl + '?action=list', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  const r = await fetch(state.backendUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload })
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

function setSync(text, cls) {
  const el = $('#syncStatus');
  el.textContent = text;
  el.className = 'sync' + (cls ? ' ' + cls : '');
}

async function load() {
  if (!state.backendUrl) { setSync('set backend URL in Settings', 'err'); renderAll(); return; }
  setSync('syncing…');
  try {
    const res = await api('list');
    if (!res.ok) throw new Error(res.error || 'list failed');
    state.entries = res.entries || [];
    state.settings = { ...DEFAULT_SETTINGS, ...(res.settings || {}) };
    // numeric coercion (sheet stores numbers, but be safe)
    ['bagWeightKg', 'bunkerCapacityBags', 'minBagsWarning', 'pricePerBag', 'baseCoils', 'initialStockBags', 'avgBagsPerDay']
      .forEach(k => { if (state.settings[k] !== null && state.settings[k] !== '' && state.settings[k] !== undefined) state.settings[k] = Number(state.settings[k]); });
    setSync('synced ' + new Date().toLocaleTimeString(), 'ok');
  } catch (err) {
    setSync('sync error: ' + err.message, 'err');
  }
  renderAll();
}

/* ---------- Bunker math (same rules as the iOS app) ---------- */

function analyze(entries, settings) {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : 1));
  const cap = Number(settings.bunkerCapacityBags) || 13;
  let stock = settings.initialStockBags != null && settings.initialStockBags !== '' ? Number(settings.initialStockBags) : null;
  const intervals = [];
  let lastRefillDate = null, lastObservedBefore = null, lastStockAfter = null;
  for (const e of sorted) {
    if (e.kind !== 'refill') continue;
    const added = Number(e.bagsAdded || 0);
    let before = null;
    if (e.bagsBefore != null) before = Number(e.bagsBefore);
    else if (e.filledToMax === true) before = cap - added;
    if (before != null) {
      lastObservedBefore = Math.round(before);
      if (stock != null) {
        intervals.push({ id: e.id, start: lastRefillDate || e.createdAt, end: e.date, bagsBurned: Math.max(0, stock - before) });
      }
    }
    if (e.filledToMax === true) stock = cap;
    else if (before != null) stock = Math.min(cap, before + added);
    else stock = null;
    lastStockAfter = stock;
    lastRefillDate = e.date;
  }
  const coilsDelta = sorted.filter(e => e.kind === 'spiral').reduce((s, e) => s + (Number(e.coilsDelta) || 0), 0);
  // Average burn rate: from refill intervals when possible, else the manual override.
  const spanDays = intervals.reduce((s, i) => s + Math.max(1, Math.round((new Date(i.end) - new Date(i.start)) / 86400000)), 0);
  const burnedTotal = intervals.reduce((s, i) => s + i.bagsBurned, 0);
  const avgFromHistory = spanDays > 0 ? burnedTotal / spanDays : null;
  const override = Number(settings.avgBagsPerDay) || 0;
  const avgBagsPerDay = override > 0 ? override : (avgFromHistory || 0);
  // Estimated current bunker level: stock after last refill minus burn since then.
  let estimatedNow = null, daysSinceRefill = null;
  if (lastStockAfter != null && lastRefillDate) {
    daysSinceRefill = Math.max(0, (Date.now() - new Date(lastRefillDate).getTime()) / 86400000);
    estimatedNow = Math.max(0, Math.min(cap, lastStockAfter - avgBagsPerDay * daysSinceRefill));
  }
  return {
    stockAfterLastRefill: lastStockAfter,
    estimatedNow, daysSinceRefill, avgBagsPerDay, spanDays, burnedTotal,
    lastRefillDate, lastObservedBefore, intervals,
    currentCoils: (Number(settings.baseCoils) || 16) + coilsDelta
  };
}

/* ---------- Formatting ---------- */

const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? iso : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
const fmtTime = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };
const fmtDay = (iso) => { const d = new Date(iso); return isNaN(d) ? iso : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); };
const toInputValue = (d) => {
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
};
const money = (n) => n.toLocaleString('da-DK', { style: 'currency', currency: 'DKK', maximumFractionDigits: 0, minimumFractionDigits: 0 });

function entrySummary(e, settings) {
  const parts = [];
  if (e.kind === 'refill') {
    if (e.bagsAdded != null) parts.push('+' + e.bagsAdded + ' bags (' + (e.bagsAdded * (Number(settings.bagWeightKg) || 16)).toFixed(0) + ' kg)');
    if (e.filledToMax === true) parts.push('filled to max');
    else if (e.filledToMax === false) parts.push('partial fill');
    if (e.bagsBefore != null) parts.push(e.bagsBefore + ' left before');
  } else if (e.kind === 'spiral') {
    if (e.coilsDelta != null) parts.push(e.coilsDelta < 0 ? (-e.coilsDelta) + ' coils removed' : e.coilsDelta + ' coils inserted');
  } else if (e.note) {
    parts.push(e.note);
  }
  if (e.temperatureC != null) parts.push(e.temperatureC + ' °C');
  if (e.kind !== 'note' && e.note) parts.push(e.note);
  return parts.join(' · ') || '—';
}

const KIND_ICON = { refill: '🛢️', spiral: '🌀', note: '📝' };
const KIND_TITLE = { refill: 'Refill', spiral: 'Coils changed', note: 'Note / temperature' };

/* ---------- Rendering ---------- */

function renderAll() {
  renderLog();
  renderStats();
  renderSettings();
}

function renderLog() {
  const snap = analyze(state.entries, state.settings);
  const cap = Number(state.settings.bunkerCapacityBags) || 13;
  const kg = Number(state.settings.bagWeightKg) || 16;
  let html = '<div class="muted" style="font-weight:700;color:var(--text)">Bunker</div>';
  const level = snap.estimatedNow != null ? snap.estimatedNow : snap.stockAfterLastRefill;
  if (snap.lastRefillDate) html += '<div class="muted">last refill ' + fmtDate(snap.lastRefillDate) + '</div>';
  if (level != null) {
    const pct = Math.max(0, Math.min(100, (level / cap) * 100));
    html += '<div class="bunkerbar"><div style="width:' + pct + '%"></div></div>';
    html += '<div>≈ <b>' + level.toFixed(1) + ' bags</b> (' + (level * kg).toFixed(0) + ' kg) <b>estimated now</b>' +
      (snap.estimatedNow != null && snap.stockAfterLastRefill != null ? ' · ' + snap.stockAfterLastRefill.toFixed(1) + ' bags after last refill' : '') +
      ' · capacity ' + cap + ' bags</div>';
    if (snap.avgBagsPerDay > 0) html += '<div class="muted">estimate: avg ' + snap.avgBagsPerDay.toFixed(1) + ' bags/day' + (snap.daysSinceRefill != null ? ' × ' + snap.daysSinceRefill.toFixed(1) + ' days since refill' : '') + ' (from refill history or Settings override)</div>';
    if (level <= (Number(state.settings.minBagsWarning) || 1)) html += '<div class="warn">⚠️ Estimated level at/below ' + (Number(state.settings.minBagsWarning) || 1) + ' bags — refill in time; the flame must not reach the bunker.</div>';
  } else {
    html += '<div class="muted">Bunker level unknown — log a refill filled to max to calibrate.</div>';
  }
  if (snap.lastObservedBefore != null && snap.lastObservedBefore <= (Number(state.settings.minBagsWarning) || 1)) {
    html += '<div class="warn">⚠️ Bunker was nearly empty at the last refill — refill in time, the flame must not reach the bunker.</div>';
  }
  html += '<div class="muted">Coils in place: ' + snap.currentCoils + ' of ' + (Number(state.settings.baseCoils) || 16) + '</div>';
  $('#bunkerCard').innerHTML = html;

  const list = $('#entryList');
  if (!state.entries.length) {
    list.innerHTML = '<div class="empty">No entries yet. Tap + to log your first pellet refill.</div>';
    return;
  }
  const byDay = {};
  state.entries.forEach(e => { const k = fmtDay(e.date); (byDay[k] = byDay[k] || []).push(e); });
  let out = '';
  Object.keys(byDay).forEach(day => {
    out += '<div class="dayheader">' + day + '</div>';
    byDay[day].forEach(e => {
      out += '<div class="entry" data-id="' + e.id + '">' +
        '<div class="icon">' + (KIND_ICON[e.kind] || '📝') + '</div>' +
        '<div class="body"><div class="title">' + KIND_TITLE[e.kind] + '</div>' +
        '<div class="sub">' + escapeHtml(entrySummary(e, state.settings)) + '</div></div>' +
        '<div class="time">' + fmtTime(e.date) + '</div></div>';
    });
  });
  list.innerHTML = out;
  $$('#entryList .entry').forEach(el => el.addEventListener('click', () => openEntryForm(el.dataset.id)));
}

function renderStats() {
  const snap = analyze(state.entries, state.settings);
  const kg = Number(state.settings.bagWeightKg) || 16;
  const price = Number(state.settings.pricePerBag) || 0;
  const ranges = { '7': 7, '30': 30, '90': 90, '365': 365 };
  const days = ranges[state.range] || null;
  const cutoff = days ? new Date(Date.now() - days * 86400000) : null;
  const intervals = snap.intervals.filter(i => !cutoff || new Date(i.end) >= cutoff);
  const totalBags = intervals.reduce((s, i) => s + i.bagsBurned, 0);
  const totalKg = totalBags * kg;
  const refills = state.entries.filter(e => e.kind === 'refill' && (!cutoff || new Date(e.date) >= cutoff)).length;
  const spanDays = Math.max(1, intervals.reduce((s, i) => s + Math.max(1, Math.round((new Date(i.end) - new Date(i.start)) / 86400000)), 0));

  const level = snap.estimatedNow != null ? snap.estimatedNow : snap.stockAfterLastRefill;
  $('#statCards').innerHTML =
    statCard('Pellets burned', totalKg.toFixed(0) + ' kg', totalBags.toFixed(1) + ' bags') +
    statCard('Cost', price > 0 ? money(totalBags * price) : '—', refills + ' refills') +
    statCard('Average', (totalKg / spanDays).toFixed(1) + ' kg/day', 'over ' + spanDays + ' days') +
    statCard('Bunker now', level != null ? level.toFixed(1) + ' bags' + (snap.estimatedNow != null ? ' (est.)' : '') : 'unknown',
      snap.estimatedNow != null ? 'after last refill: ' + snap.stockAfterLastRefill.toFixed(1) + ' · avg ' + snap.avgBagsPerDay.toFixed(1) + ' bags/day' : 'after last refill');

  // chart buckets
  const buckets = {};
  intervals.forEach(i => {
    const d = new Date(i.end);
    let key, label;
    if (state.range === '7' || state.range === '30') { key = d.toDateString(); label = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
    else if (state.range === '90') { const w = new Date(d); w.setDate(d.getDate() - ((d.getDay() + 6) % 7)); key = w.toDateString(); label = 'W' + weekNum(d); }
    else { key = d.getFullYear() + '-' + d.getMonth(); label = d.toLocaleDateString(undefined, { month: 'short' }); }
    buckets[key] = buckets[key] || { label, kg: 0 };
    buckets[key].kg += i.bagsBurned * kg;
  });
  const data = Object.keys(buckets).sort().map(k => buckets[k]);
  drawChart(data);
  $('#chartHint').textContent = data.length
    ? 'Pellets burned per ' + (state.range === '7' || state.range === '30' ? 'day' : state.range === '90' ? 'week' : 'month')
    : 'No consumption data yet. Consumption is calculated from refills: if the bunker was full and only A bags fit, A bags were burned since the previous refill.';

  const recent = [...snap.intervals].sort((a, b) => (a.end < b.end ? 1 : -1)).slice(0, 10);
  $('#recentList').innerHTML = recent.length ? recent.map(i =>
    '<div class="entry"><div class="body"><div class="title">' + fmtDate(i.end) + '</div></div>' +
    '<div class="muted">' + i.bagsBurned.toFixed(1) + ' bags · ' + (i.bagsBurned * kg).toFixed(0) + ' kg</div></div>'
  ).join('') : '<div class="empty">Nothing yet.</div>';
}

function statCard(t, v, d) {
  return '<div class="stat"><div class="t">' + t + '</div><div class="v">' + v + '</div><div class="d">' + d + '</div></div>';
}

function weekNum(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  return Math.ceil((((t - new Date(Date.UTC(t.getFullYear(), 0, 1))) / 86400000) + 1) / 7);
}

function drawChart(data) {
  const c = $('#chart');
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth || 320, h = 220;
  c.width = w * dpr; c.height = h * dpr;
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  if (!data.length) return;
  const max = Math.max(...data.map(d => d.kg), 1);
  const bw = w / data.length;
  data.forEach((d, i) => {
    const bh = (d.kg / max) * (h - 40);
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(i * bw + 2, h - 20 - bh, bw - 4, bh);
    ctx.fillStyle = '#8e8e93';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.label, i * bw + bw / 2, h - 6);
  });
}

function renderSettings() {
  $('#backendUrl').value = state.backendUrl;
  $('#brand').value = state.settings.brand || '';
  $('#bagWeightKg').value = state.settings.bagWeightKg;
  $('#bunkerCapacityBags').value = state.settings.bunkerCapacityBags;
  $('#minBagsWarning').value = state.settings.minBagsWarning;
  $('#baseCoils').value = state.settings.baseCoils;
  $('#pricePerBag').value = state.settings.pricePerBag;
  $('#initialStockBags').value = state.settings.initialStockBags ?? '';
  $('#avgBagsPerDay').value = state.settings.avgBagsPerDay ?? '';
}

/* ---------- Entry form ---------- */

function openEntryForm(id) {
  state.editingId = id || null;
  const e = id ? state.entries.find(x => x.id === id) : null;
  $('#modalTitle').textContent = e ? 'Edit entry' : 'New entry';
  $('#fKind').value = e ? e.kind : 'refill';
  $('#fDate').value = toInputValue(e ? new Date(e.date) : new Date());
  $('#fBagsAdded').value = e && e.bagsAdded != null ? e.bagsAdded : 1;
  $('#fFilledToMax').checked = e ? e.filledToMax === true : true;
  $('#fKnowsBefore').checked = !!(e && e.bagsBefore != null);
  $('#fBagsBefore').value = e && e.bagsBefore != null ? e.bagsBefore : 0;
  $('#fCoilAction').value = e && e.coilsDelta != null && e.coilsDelta > 0 ? 'inserted' : 'removed';
  $('#fCoilCount').value = e && e.coilsDelta != null ? Math.abs(e.coilsDelta) : 2;
  $('#fHasTemp').checked = !!(e && e.temperatureC != null);
  $('#fTemp').value = e && e.temperatureC != null ? e.temperatureC : 10;
  $('#fNote').value = e && e.note ? e.note : '';
  $('#deleteBtn').classList.toggle('hidden', !e);
  updateFieldVisibility();
  $('#modal').classList.remove('hidden');
}

function updateFieldVisibility() {
  const kind = $('#fKind').value;
  $('#refillFields').classList.toggle('hidden', kind !== 'refill');
  $('#spiralFields').classList.toggle('hidden', kind !== 'spiral');
  $('#bagsBeforeWrap').classList.toggle('hidden', !$('#fKnowsBefore').checked);
  $('#tempWrap').classList.toggle('hidden', !$('#fHasTemp').checked);
}

async function submitEntry(ev) {
  ev.preventDefault();
  const kind = $('#fKind').value;
  const entry = {
    id: state.editingId || undefined,
    kind,
    date: new Date($('#fDate').value).toISOString(),
    bagsAdded: null, filledToMax: null, bagsBefore: null, coilsDelta: null, temperatureC: null, note: null
  };
  if (kind === 'refill') {
    entry.bagsAdded = Number($('#fBagsAdded').value);
    entry.filledToMax = $('#fFilledToMax').checked;
    if ($('#fKnowsBefore').checked) entry.bagsBefore = Number($('#fBagsBefore').value);
  } else if (kind === 'spiral') {
    const n = Number($('#fCoilCount').value);
    entry.coilsDelta = $('#fCoilAction').value === 'removed' ? -n : n;
  }
  if ($('#fHasTemp').checked) entry.temperatureC = Number($('#fTemp').value);
  const note = $('#fNote').value.trim();
  if (note) entry.note = note;
  setSync('saving…');
  try {
    const res = await api('saveEntry', { entry });
    if (!res.ok) throw new Error(res.error || 'save failed');
    $('#modal').classList.add('hidden');
    await load();
  } catch (err) {
    setSync('save error: ' + err.message, 'err');
    alert('Could not save: ' + err.message);
  }
}

async function deleteCurrent() {
  if (!state.editingId) return;
  if (!confirm('Delete this entry?')) return;
  try {
    await api('deleteEntry', { id: state.editingId });
    $('#modal').classList.add('hidden');
    await load();
  } catch (err) {
    alert('Could not delete: ' + err.message);
  }
}

/* ---------- Settings form ---------- */

async function submitSettings(ev) {
  ev.preventDefault();
  state.backendUrl = $('#backendUrl').value.trim().replace(/\/$/, '');
  localStorage.setItem('pelletBackendUrl', state.backendUrl);
  const s = {
    brand: $('#brand').value.trim(),
    bagWeightKg: Number($('#bagWeightKg').value) || 16,
    bunkerCapacityBags: Number($('#bunkerCapacityBags').value) || 13,
    minBagsWarning: Number($('#minBagsWarning').value) || 0,
    baseCoils: Number($('#baseCoils').value) || 16,
    pricePerBag: Number($('#pricePerBag').value) || 0,
    initialStockBags: $('#initialStockBags').value === '' ? null : Number($('#initialStockBags').value),
    avgBagsPerDay: $('#avgBagsPerDay').value === '' ? null : Number($('#avgBagsPerDay').value)
  };
  try {
    if (state.backendUrl) {
      const res = await api('saveSettings', { settings: s });
      if (res.ok) state.settings = { ...DEFAULT_SETTINGS, ...res.settings };
    } else {
      state.settings = { ...DEFAULT_SETTINGS, ...s };
    }
    await load();
    alert('Settings saved.');
  } catch (err) {
    alert('Could not save settings: ' + err.message);
  }
}

/* ---------- Tabs & wiring ---------- */

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function initTabs() {
  $$('#tabbar button').forEach(b => b.addEventListener('click', () => {
    $$('#tabbar button').forEach(x => x.classList.toggle('active', x === b));
    $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + b.dataset.tab));
    if (b.dataset.tab === 'stats') renderStats();
  }));
  const rp = $('#rangePicker');
  [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['365', '1 year'], ['all', 'All']].forEach(([v, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.classList.toggle('active', state.range === v || (v === 'all' && !state.range));
    b.addEventListener('click', () => { state.range = v; $$('#rangePicker button').forEach(x => x.classList.toggle('active', x === b)); renderStats(); });
    rp.appendChild(b);
  });
  if (state.range === 'all') state.range = 'all';
}

window.addEventListener('DOMContentLoaded', () => {
  initTabs();
  $('#addBtn').addEventListener('click', () => openEntryForm(null));
  $('#entryForm').addEventListener('submit', submitEntry);
  $('#deleteBtn').addEventListener('click', deleteCurrent);
  $('#cancelBtn').addEventListener('click', () => $('#modal').classList.add('hidden'));
  $('#fKind').addEventListener('change', updateFieldVisibility);
  $('#fKnowsBefore').addEventListener('change', updateFieldVisibility);
  $('#fHasTemp').addEventListener('change', updateFieldVisibility);
  $('#settingsForm').addEventListener('submit', submitSettings);
  $('#testSyncBtn').addEventListener('click', () => {
    state.backendUrl = $('#backendUrl').value.trim().replace(/\/$/, '');
    localStorage.setItem('pelletBackendUrl', state.backendUrl);
    load();
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  load();
});

window.addEventListener('resize', () => { if ($('#tab-stats').classList.contains('active')) renderStats(); });
