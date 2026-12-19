// Code.gs를 실제로 실행하는 가짜 Google 환경 (시트·캐시·잠금·속성)
const fs = require("fs"), vm = require("vm");
module.exports = function makeGas(codePath, key = "TESTKEY123") {
  const rows = [];
  const props = { SUBMIT_KEY: key };
  const cache = new Map();
  const sheet = {
    getName: () => "학습결과",
    getLastRow: () => rows.length, getLastColumn: () => rows[0] ? rows[0].length : 0,
    appendRow: r => rows.push(r),
    setFrozenRows() {}, getRange: (r, c, nr, nc) => ({
      setFontWeight() { return this; }, setValues(v) { rows[r - 1] = v[0]; return this; },
      createTextFinder: text => ({ matchEntireCell() { return this; },
        findNext: () => rows.slice(r - 1, r - 1 + nr).some(row => String(row[c - 1]) === text) ? {} : null }),
    }),
  };
  let sheetExists = false;
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheetExists ? sheet : null, insertSheet: () => { sheetExists = true; return sheet; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: s => ({ setMimeType() { return this; }, text: s }) },
    Utilities: { getUuid: () => require("crypto").randomUUID() },
    Logger: { log: m => ctx.logs.push(m) }, logs: [],
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(codePath, "utf8"), ctx);
  return {
    rows, props, cache, ctx,
    post: body => JSON.parse(ctx.doPost({ postData: { contents: typeof body === "string" ? body : JSON.stringify(body) } }).text),
    get: () => JSON.parse(ctx.doGet().text),
  };
};
