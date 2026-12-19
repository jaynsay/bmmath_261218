// Code.gs를 실제로 실행하는 가짜 Google 환경 (스프레드시트·시트·캐시·잠금·속성·트리거·메뉴)
const fs = require("fs"), vm = require("vm");

function makeSheet(name) {
  const data = [];   // 2차원 배열 (1행 = data[0])
  const width = () => data.reduce((m, r) => Math.max(m, r.length), 0);
  const sheet = {
    name, data, frozen: 0, formats: {},
    getName: () => name,
    getLastRow: () => { for (let i = data.length - 1; i >= 0; i--) if (data[i].some(v => v !== "" && v !== undefined && v !== null)) return i + 1; return 0; },
    getLastColumn: () => width(),
    appendRow: r => { data.splice(sheet.getLastRow(), 0, r.slice()); },
    setFrozenRows: n => { sheet.frozen = n; },
    setColumnWidth() {},
    clearContents: () => { data.length = 0; },
    deleteRows: (i, n) => { data.splice(i - 1, n); },
    getDataRange: () => sheet.getRange(1, 1, Math.max(1, sheet.getLastRow()), Math.max(1, width())),
    getRange: (r, c, nr = 1, nc = 1) => {
      const range = {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const row = data[r - 1 + i] || []; const v = row[c - 1 + j]; return v === undefined ? "" : v; })),
        setValues: vals => {
          if (vals.length !== nr || vals.some(v => v.length !== nc)) throw new Error(`setValues 크기 불일치 ${vals.length}x${vals[0] && vals[0].length} ≠ ${nr}x${nc}`);
          vals.forEach((row, i) => { const t = data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { t[c - 1 + j] = v; }); });
          for (let i = 0; i < r - 1; i++) data[i] = data[i] || [];
          return range;
        },
        setFontWeight: () => range,
        setNumberFormat: f => { sheet.formats[c] = f; return range; },
        createTextFinder: text => ({
          matchEntireCell() { return this; },
          findNext: () => {
            for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
              const row = data[r - 1 + i] || [];
              if (String(row[c - 1 + j]) === text) return { getRow: () => r + i, getColumn: () => c + j };
            }
            return null;
          },
        }),
      };
      return range;
    },
  };
  return sheet;
}

module.exports = function makeGas(codePath, opts = {}) {
  const sheets = [makeSheet("Sheet1")];
  const props = {};
  if (opts.key !== undefined) props.SUBMIT_KEY = opts.key;
  const cache = new Map();
  const triggers = [];
  const ui = { menus: [], prompts: [], alerts: [] };
  const ss = {
    getSheetByName: n => sheets.find(s => s.name === n) || null,
    insertSheet: n => { const s = makeSheet(n); sheets.push(s); return s; },
    getSheets: () => sheets.slice(),
    deleteSheet: s => { sheets.splice(sheets.indexOf(s), 1); },
    getSpreadsheetTimeZone: () => "Asia/Seoul",
  };
  const pad = n => String(n).padStart(2, "0");
  const ctx = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      getUi: () => ({
        createMenu: name => { const m = { name, items: [] }; ui.menus.push(m); const b = { addItem: (t, f) => { m.items.push(f); return b; }, addSeparator: () => b, addToUi: () => {} }; return b; },
        prompt: () => ui.prompts.shift(), alert: m => ui.alerts.push(m),
        ButtonSet: { OK_CANCEL: 1 }, Button: { OK: "OK", CANCEL: "CANCEL" },
      }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache.has(k) ? cache.get(k) : null, put: (k, v) => cache.set(k, v), remove: k => cache.delete(k) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: s => ({ setMimeType() { return this; }, text: s }) },
    Utilities: {
      getUuid: () => require("crypto").randomUUID(),
      DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" },
      computeDigest: (alg, text) => Array.from(require("crypto").createHash(alg).update(text, "utf8").digest()).map(b => (b > 127 ? b - 256 : b)),   // Apps Script처럼 부호 있는 바이트
      formatDate: (d, tz, f) => { const k = new Date(d.getTime() + 9 * 3600e3); const ymd = `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}-${pad(k.getUTCDate())}`; return f.includes("HH") ? `${ymd} ${pad(k.getUTCHours())}:${pad(k.getUTCMinutes())}` : ymd; },
    },
    Session: { getScriptTimeZone: () => "Asia/Seoul" },
    ScriptApp: {
      getProjectTriggers: () => triggers.map(t => ({ getHandlerFunction: () => t })),
      newTrigger: fn => { const b = { timeBased: () => b, everyMinutes: () => b, create: () => { triggers.push(fn); } }; return b; },
    },
    Logger: { log: (...m) => ctx.logs.push(m.join(" ")) }, logs: [],
    Date, JSON, Math, Number, String, Object, Array, isFinite,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(codePath, "utf8"), ctx);
  const sheet = n => ss.getSheetByName(n);
  return {
    ctx, props, cache, triggers, ui, sheets, sheet,
    rows: () => (sheet("학습결과") ? sheet("학습결과").data : []),
    post: body => JSON.parse(ctx.doPost({ postData: { contents: typeof body === "string" ? body : JSON.stringify(body) } }).text),
    get: () => JSON.parse(ctx.doGet().text),
  };
};
