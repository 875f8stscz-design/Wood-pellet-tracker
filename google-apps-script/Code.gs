// PelletTracker backend for Google Sheets.
// Setup: open your PelletTracker Google Sheet → Extensions → Apps Script → paste this file → Save →
// Deploy → New deployment → type "Web app" → Execute as: Me → Who has access: Anyone → Deploy →
// authorize when asked → copy the Web app URL (https://script.google.com/macros/s/.../exec)
// and paste it into the PelletTracker web app under Settings → "Backend URL".
//
// The Web app URL is the only "secret": anyone with it can read/write the sheet. Keep it private.

const ENTRIES_SHEET = 'entries';
const SETTINGS_SHEET = 'settings';
const ENTRY_HEADERS = ['id', 'kind', 'date', 'bagsAdded', 'filledToMax', 'bagsBefore',
  'coilsDelta', 'temperatureC', 'note', 'createdAt', 'updatedAt'];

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
  } finally {
    lock.releaseLock();
  }
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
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

function listAll() {
  return { ok: true, entries: readEntries(), settings: readSettings() };
}

function readEntries() {
  const sh = getSheet(ENTRIES_SHEET, ENTRY_HEADERS);
  const rows = sh.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[0]) continue;
    out.push({
      id: String(r[0]),
      kind: String(r[1] || 'refill'),
      date: String(r[2] || ''),
      bagsAdded: r[3] === '' || r[3] == null ? null : Number(r[3]),
      filledToMax: r[4] === '' || r[4] == null ? null : (r[4] === true || r[4] === 'TRUE'),
      bagsBefore: r[5] === '' || r[5] == null ? null : Number(r[5]),
      coilsDelta: r[6] === '' || r[6] == null ? null : Number(r[6]),
      temperatureC: r[7] === '' || r[7] == null ? null : Number(r[7]),
      note: r[8] === '' || r[8] == null ? null : String(r[8]),
      createdAt: String(r[9] || ''),
      updatedAt: String(r[10] || '')
    });
  }
  out.sort((a, b) => (a.date < b.date ? 1 : -1));
  return out;
}

function entryRow(e) {
  return [e.id, e.kind, e.date,
    e.bagsAdded == null ? '' : e.bagsAdded,
    e.filledToMax == null ? '' : e.filledToMax,
    e.bagsBefore == null ? '' : e.bagsBefore,
    e.coilsDelta == null ? '' : e.coilsDelta,
    e.temperatureC == null ? '' : e.temperatureC,
    e.note || '', e.createdAt, e.updatedAt];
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
  for (let i = 1; i < rows.length; i++) {
    if (!rows[i][0]) continue;
    out[String(rows[i][0])] = rows[i][1];
  }
  return out;
}

function saveSettings(s) {
  const sh = getSheet(SETTINGS_SHEET, ['key', 'value']);
  const keys = ['brand', 'bagWeightKg', 'bunkerCapacityBags', 'minBagsWarning', 'pricePerBag', 'baseCoils', 'initialStockBags', 'avgBagsPerDay'];
  const existing = {};
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) if (rows[i][0]) existing[String(rows[i][0])] = i + 1;
  keys.forEach(k => {
    let v = s[k];
    if (v == null || v === '') v = '';
    else if (k !== 'brand') v = Number(v);
    const r = existing[k];
    if (r) sh.getRange(r, 1, 1, 2).setValues([[k, v]]);
    else sh.appendRow([k, v]);
  });
  return readSettings();
}
