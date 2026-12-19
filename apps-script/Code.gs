/**
 * @OnlyCurrentDoc  ← 이 스프레드시트 하나에만 접근하도록 권한을 좁힌다
 *
 * 햄찌 키우기 · 학습 결과 수집 (Google Apps Script 웹 앱)
 *
 * 교사 전용 스프레드시트에 붙여서(확장 프로그램 → Apps Script) 쓴다. 설정 방법: 설정안내.md
 * - 학생 앱이 스테이지를 끝낼 때 보내는 결과를 '학습결과' 시트에 한 줄씩 적는다.
 * - 같은 기록 ID(rid)는 한 번만 적는다(중복 방지).
 * - 스크립트 속성 SUBMIT_KEY와 같은 key가 온 요청만 받는다.
 * - 정해진 항목만, 정해진 모양일 때만 적는다. 이름·이메일 같은 개인정보 칸은 없다.
 * - 시트 내용은 돌려주지 않는다(학생 쪽에서는 쓰기만 할 수 있다).
 */

var SHEET_NAME = '학습결과';
var HEADERS = ['받은 시각', '학습 일자', '학습번호', '단원', '단원 이름', '스테이지', '스테이지 이름', '회차',
  '문항 수', '첫 시도 정답', '힌트 후 정답', '오답', '건너뛴 도전문제', '통과', '취약 개념', '끝낸 시각', '앱 버전', '기록 ID',
  // 1.4: 0단원 개념 학습 (점수·통과와 따로). 1.3 시트에 이어 붙도록 기록 ID 뒤에 둔다
  '개념 학습', '안내형 연습 처음 정답', '안내형 연습 빈칸 수', '개념 다시 보기'];
var RID_COL = 18;                      // 기록 ID 칸 (R열)
var LESSON_LABEL = { done: '끝까지 학습', skipped: '건너뜀', none: '바로 풀기' };
var MAX_BODY = 4000;                   // 요청 크기 상한(바이트)
var RATE_LIMIT = 60;                   // 학습번호 하나가 10분에 보낼 수 있는 기록 수

var LEARNER_RE = /^[A-Z0-9](?:[A-Z0-9-]{1,14})[A-Z0-9]$/;
var RID_RE = /^[A-Za-z0-9-]{8,64}$/;
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/** 처음 한 번 실행: 시트와 머리글을 만들고, 전송 키(SUBMIT_KEY)가 없으면 새로 만든다. */
function setup() {
  var sheet = getSheet_();
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SUBMIT_KEY')) props.setProperty('SUBMIT_KEY', newKey_());
  Logger.log('시트 준비 완료: ' + sheet.getName());
  Logger.log('SUBMIT_KEY (앱 설정의 key에 넣을 값): ' + props.getProperty('SUBMIT_KEY'));
}

/** 전송 키를 바꿀 때 실행한다. 바꾼 뒤에는 앱의 key도 새 값으로 바꿔 다시 배포해야 한다. */
function rotateKey() {
  var key = newKey_();
  PropertiesService.getScriptProperties().setProperty('SUBMIT_KEY', key);
  Logger.log('새 SUBMIT_KEY: ' + key);
}

/** 주소가 살아 있는지만 알려 준다(시트 내용은 보여 주지 않는다). */
function doGet() {
  return json_({ ok: true, service: 'hamzzi-collect' });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents;
    if (!raw || raw.length > MAX_BODY) return json_({ ok: false, error: 'bad_request' });
    var body;
    try { body = JSON.parse(raw); } catch (err) { return json_({ ok: false, error: 'bad_json' }); }

    var key = PropertiesService.getScriptProperties().getProperty('SUBMIT_KEY');
    if (!key || !body || typeof body.key !== 'string' || body.key !== key) return json_({ ok: false, error: 'unauthorized' });

    var rec = validate_(body.record);
    if (typeof rec === 'string') return json_({ ok: false, error: 'invalid:' + rec });

    var cache = CacheService.getScriptCache();
    if (cache.get('rid:' + rec.rid)) return json_({ ok: true, duplicate: true });

    var rateKey = 'rate:' + rec.learnerId;
    var count = Number(cache.get(rateKey) || 0);
    if (count >= RATE_LIMIT) return json_({ ok: false, error: 'rate_limited' });

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) return json_({ ok: false, error: 'busy' });
    try {
      var sheet = getSheet_();
      if (hasRid_(sheet, rec.rid)) {
        cache.put('rid:' + rec.rid, '1', 21600);
        return json_({ ok: true, duplicate: true });
      }
      sheet.appendRow(toRow_(rec));
      cache.put('rid:' + rec.rid, '1', 21600);
      cache.put(rateKey, String(count + 1), 600);
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  }
}

/** 받은 기록을 검사해 깨끗한 값만 돌려준다. 문제가 있으면 그 이유(문자열)를 돌려준다. */
function validate_(r) {
  if (!r || typeof r !== 'object') return 'record';
  var allowed = ['rid', 'learnerId', 'date', 'unit', 'unitName', 'stage', 'stageName', 'round', 'total',
    'firstTry', 'afterHint', 'wrong', 'skipped', 'passed', 'weak', 'endedAt', 'app',
    'lesson', 'guidedFirst', 'guidedTotal', 'reviews'];
  for (var k in r) if (allowed.indexOf(k) < 0) return 'field:' + k;   // 정해지지 않은 칸은 받지 않는다
  if (!RID_RE.test(r.rid || '')) return 'rid';
  if (!LEARNER_RE.test(r.learnerId || '')) return 'learnerId';
  if (!DATE_RE.test(r.date || '')) return 'date';
  if (!ISO_RE.test(r.endedAt || '')) return 'endedAt';
  if (!isInt_(r.unit, 0, 8)) return 'unit';
  if (!isInt_(r.stage, 1, r.unit === 0 ? 7 : 3)) return 'stage';   // 0단원은 7스테이지
  if (!isInt_(r.round, 1, 9999)) return 'round';
  if (!isInt_(r.total, 1, 30)) return 'total';
  var nums = ['firstTry', 'afterHint', 'wrong', 'skipped'];
  for (var i = 0; i < nums.length; i++) if (!isInt_(r[nums[i]], 0, 30)) return nums[i];
  if (r.firstTry + r.afterHint + r.wrong + r.skipped !== r.total) return 'sum';
  if (typeof r.passed !== 'boolean') return 'passed';
  if (!Array.isArray(r.weak) || r.weak.length > 12) return 'weak';
  for (var j = 0; j < r.weak.length; j++) if (!isText_(r.weak[j], 30)) return 'weak';
  if (!isText_(r.unitName, 30) || !isText_(r.stageName, 40) || !isText_(r.app, 10)) return 'text';
  if (/@/.test(r.unitName + r.stageName + r.weak.join(''))) return 'text';   // 이메일처럼 보이는 값은 받지 않는다
  // 개념 학습 칸은 1.4부터. 1.3 앱이 보낸 기록에는 없다
  if (r.lesson !== undefined && !LESSON_LABEL.hasOwnProperty(r.lesson)) return 'lesson';
  if (r.guidedFirst !== undefined && !isInt_(r.guidedFirst, 0, 30)) return 'guidedFirst';
  if (r.guidedTotal !== undefined && !isInt_(r.guidedTotal, 0, 30)) return 'guidedTotal';
  if ((r.guidedFirst || 0) > (r.guidedTotal || 0)) return 'guided';
  if (r.reviews !== undefined && !isInt_(r.reviews, 0, 999)) return 'reviews';
  return r;
}

function toRow_(r) {
  return [new Date(), r.date, r.learnerId, r.unit, r.unitName, r.stage, r.stageName, r.round, r.total,
    r.firstTry, r.afterHint, r.wrong, r.skipped, r.passed ? '통과' : '미통과', r.weak.join(', '),
    new Date(r.endedAt), r.app, r.rid,
    r.lesson === undefined ? '' : LESSON_LABEL[r.lesson], r.guidedFirst === undefined ? '' : r.guidedFirst,
    r.guidedTotal === undefined ? '' : r.guidedTotal, r.reviews === undefined ? '' : r.reviews].map(safeCell_);
}

/** =, +, -, @ 로 시작하는 글은 수식으로 해석되지 않게 앞에 ' 를 붙인다. */
function safeCell_(v) {
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) return "'" + v;
  return v;
}

function hasRid_(sheet, rid) {
  var last = sheet.getLastRow();
  if (last < 2) return false;
  return !!sheet.getRange(2, RID_COL, last - 1, 1).createTextFinder(rid).matchEntireCell(true).findNext();
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  } else if (sheet.getLastColumn && sheet.getLastColumn() < HEADERS.length) {
    // 1.3으로 만든 시트: 오른쪽에 새 머리글만 더한다(기존 줄은 그대로)
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  }
  return sheet;
}

function isInt_(v, lo, hi) { return typeof v === 'number' && Math.floor(v) === v && v >= lo && v <= hi; }
function isText_(v, max) {
  return typeof v === 'string' && v.length > 0 && v.length <= max && !/[\u0000-\u001f<>]/.test(v) && !/^[=+\-@]/.test(v);
}
function newKey_() { return Utilities.getUuid().replace(/-/g, ''); }
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
