// ProteinTracker backend for Google Sheets.
// Setup: open your ProteinTracker Google Sheet → Extensions → Apps Script → paste this file → Save →
// Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone → Deploy →
// authorize → copy the Web app URL → paste it in the app under Settings → Backend URL.
// The Web app URL is the only "secret": anyone with it can read/write the sheet. Keep it private.

const ENTRIES_SHEET = 'entries';
const SETTINGS_SHEET = 'settings';
const ENTRY_HEADERS = ['id', 'date', 'text', 'product', 'amountG', 'units', 'proteinG', 'createdAt', 'updatedAt'];

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'list';
  if (action === 'list') return json(listAll());
  return json({ ok: false, error: 'unknown action: ' + action });
}

function doPost(e) {
  let data = {};
  try { data = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json({ ok: false, error: 'bad json body' }); }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    switch (data.action) {
      case 'saveEntry': return json({ ok: true, entry: saveEntry(data.entry || {}) });
      case 'deleteEntry': return json({ ok: true, id: deleteEntry(data.id) });
      case 'saveSettings': return json({ ok: true, settings: saveSettings(data.settings || {}) });
      default: return json({ ok: false, error: 'unknown action: ' + data.action });
    }
  } finally { lock.releaseLock(); }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function getSheet(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (headers && sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sh;
}

function listAll() { return { ok: true, entries: readEntries(), settings: readSettings() }; }

function readEntries() {
  const sh = getSheet(ENTRIES_SHEET, ENTRY_HEADERS);
  const rows = sh.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[0]) continue;
    out.push({
      id: String(r[0]),
      date: String(r[1] || ''),
      text: r[2] == null || r[2] === '' ? null : String(r[2]),
      product: r[3] == null || r[3] === '' ? null : String(r[3]),
      amountG: r[4] == null || r[4] === '' ? null : Number(r[4]),
      units: r[5] == null || r[5] === '' ? null : Number(r[5]),
      proteinG: r[6] == null || r[6] === '' ? 0 : Number(r[6]),
      createdAt: String(r[7] || ''),
      updatedAt: String(r[8] || '')
    });
  }
  out.sort((a, b) => (a.date < b.date ? 1 : -1));
  return out;
}

function entryRow(e) {
  return [e.id, e.date,
    e.text || '', e.product || '',
    e.amountG == null ? '' : e.amountG,
    e.units == null ? '' : e.units,
    e.proteinG == null ? 0 : e.proteinG,
    e.createdAt, e.updatedAt];
}

function findRow(sh, id) {
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) if (String(rows[i][0]) === String(id)) return i + 1;
  return -1;
}

function saveEntry(e) {
  const sh = getSheet(ENTRIES_SHEET, ENTRY_HEADERS);
  const now = new Date().toISOString();
  if (!e.id) e.id = Utilities.getUuid();
  if (!e.createdAt) e.createdAt = now;
  e.updatedAt = now;
  const row = findRow(sh, e.id);
  if (row > 0) sh.getRange(row, 1, 1, ENTRY_HEADERS.length).setValues([entryRow(e)]);
  else sh.appendRow(entryRow(e));
  return e;
}

function deleteEntry(id) {
  const sh = getSheet(ENTRIES_SHEET, ENTRY_HEADERS);
  const row = findRow(sh, id);
  if (row > 0) sh.deleteRow(row);
  return id;
}

function readSettings() {
  const sh = getSheet(SETTINGS_SHEET, ['key', 'value']);
  const rows = sh.getDataRange().getValues();
  const out = {};
  for (let i = 1; i < rows.length; i++) if (rows[i][0]) out[String(rows[i][0])] = rows[i][1];
  return out;
}

function saveSettings(s) {
  const sh = getSheet(SETTINGS_SHEET, ['key', 'value']);
  const keys = ['goalG'];
  const existing = {};
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) if (rows[i][0]) existing[String(rows[i][0])] = i + 1;
  keys.forEach(k => {
    let v = s[k];
    if (v == null || v === '') v = ''; else v = Number(v);
    const r = existing[k];
    if (r) sh.getRange(r, 1, 1, 2).setValues([[k, v]]);
    else sh.appendRow([k, v]);
  });
  return readSettings();
}
