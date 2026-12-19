/**
 * @OnlyCurrentDoc  ← 이 스프레드시트 하나에만 접근하도록 권한을 좁힌다
 *
 * 햄찌 키우기 · 학습 결과 수집 (Google Apps Script 웹 앱) — 1.6 (학번)
 *
 * 교사 전용 스프레드시트에 붙여서(확장 프로그램 → Apps Script) 쓴다. 설정 방법: 설정안내.md
 * - setup()을 한 번 실행하면 시트와 열 제목을 모두 만들고, 요약을 10분마다 새로 고치는 트리거를 설치한다.
 * - 학생 앱이 스테이지를 끝낼 때 보내는 결과를 '학습결과' 시트에 한 줄씩 적는다.
 * - 같은 기록 ID(rid)는 한 번만 적는다(중복 방지). 앱은 응답을 못 받으면 같은 rid로 다시 보낸다.
 * - 전송 키(SUBMIT_KEY)가 맞고, 정해진 항목·모양(학번 5자리)이며, '학번 명단'을 쓰는 경우 명단에 있는 학번일 때만 적는다.
 * - 기기 연결: 학번마다 처음 보낸 태블릿의 확인값을 기억해, 다른 기기가 같은 학번으로 보내면 받지 않는다(학번 도용 방지).
 * - 이름·이메일 칸은 없다. 시트 내용은 웹으로 돌려주지 않는다(쓰기만 된다).
 * - 학번은 학생을 알아볼 수 있는 개인정보다. 이 스프레드시트는 공유하지 않는다.
 */

// 앱(index.html)의 COLLECT.key와 같은 값. setup()이 스크립트 속성 SUBMIT_KEY에 처음 한 번 넣는다.
// 앱 파일은 누구나 열어 볼 수 있으므로 이 값은 비밀번호가 아니라 '엉뚱한 전송 거르기' 표시다(설정안내.md 참고).
var DEFAULT_SUBMIT_KEY = 'HZ0b810ed9514fae074cb3cee0db5bafbe';

var SHEET = {
  GUIDE: '안내',
  RAW: '학습결과',
  STUDENT: '학생별 요약',
  AREA: '영역별 정답률',
  MATRIX: '학생별 단원 정답률',
  WEAK: '취약 개념',
  TIME: '학습 시간',
  ALLOW: '학번 명단',
  UNKNOWN: '확인 필요 학번',
  DEVICE: '기기 연결'
};

// '학습결과' 열 순서 (바꾸지 않는다. 새 열은 맨 뒤에 더한다)
var HEADERS = ['받은 시각', '학습 일자', '학번', '단원', '단원 이름', '스테이지', '스테이지 이름', '회차',
  '문항 수', '첫 시도 정답', '힌트 후 정답', '오답', '건너뛴 도전문제', '통과', '취약 개념', '끝낸 시각', '앱 버전', '기록 ID',
  '개념 학습', '안내형 연습 처음 정답', '안내형 연습 빈칸 수', '개념 다시 보기', '문제 풀이 시간(초)', '개념 학습 시간(초)'];
var C = {};   // 열 이름 → 0부터 센 번호
HEADERS.forEach(function (h, i) { C[h] = i; });
var RID_COL = C['기록 ID'] + 1;   // 18 (R열)

var LESSON_LABEL = { done: '끝까지 학습', skipped: '건너뜀', none: '바로 풀기' };
var UNIT_NAMES = ['수학 기초 체력 기르기', '소인수분해', '정수와 유리수', '문자의 사용과 식', '일차방정식',
  '좌표평면과 그래프', '기본 도형', '평면도형과 입체도형', '자료의 정리와 해석'];

var MAX_BODY = 4000;            // 요청 크기 상한(바이트)
var RATE_PER_LEARNER = 60;      // 학번 하나가 10분에 보낼 수 있는 기록 수
var RATE_ALL = 1500;            // 전체가 10분에 받을 수 있는 기록 수
var MAX_UNKNOWN_ROWS = 300;     // '확인 필요 학번' 시트 최대 줄 수

// 학번 5자리: 학년(1~3) + 반(01~20) + 번호(01~50). 예) 10315 = 1학년 3반 15번
var STUDENT_RE = /^[1-3](?:0[1-9]|1\d|20)(?:0[1-9]|[1-4]\d|50)$/;
var DEVICE_RE = /^[A-Za-z0-9]{20,64}$/;   // 태블릿이 처음 열 때 만든 무작위 확인값(시트에는 해시만 남긴다)
var RID_RE = /^[A-Za-z0-9-]{8,64}$/;
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/* ═════════════════ 교사가 실행하는 함수 ═════════════════ */

/** 처음 한 번 실행: 시트·열 제목 만들기, 전송 키 저장, 요약 자동 새로 고침(10분마다) 설치 */
function setup() {
  ensureSheets_();
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SUBMIT_KEY')) props.setProperty('SUBMIT_KEY', DEFAULT_SUBMIT_KEY);
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'refreshSummary'; });
  if (!has) ScriptApp.newTrigger('refreshSummary').timeBased().everyMinutes(10).create();
  refreshSummary();
  Logger.log('준비 완료: 시트 %s개, 요약 자동 새로 고침 10분마다', Object.keys(SHEET).length);
  Logger.log('SUBMIT_KEY: %s', props.getProperty('SUBMIT_KEY'));
}

/** 스프레드시트를 열면 위쪽 메뉴에 '햄찌 키우기'를 만든다 */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('햄찌 키우기')
    .addItem('요약 지금 새로 고치기', 'refreshSummary')
    .addItem('학번 명단에 범위로 넣기…', 'addStudentRangeDialog')
    .addItem('정해진 날짜 이전 기록 지우기…', 'deleteRecordsBeforeDialog')
    .addSeparator()
    .addItem('시트·열 제목 다시 만들기', 'setup')
    .addToUi();
}

/** 전송 키 바꾸기 (장난 기록이 들어올 때). 바꾼 뒤 앱의 key도 새 값으로 바꿔 다시 배포해야 한다. */
function rotateKey() {
  var key = 'HZ' + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('SUBMIT_KEY', key);
  Logger.log('새 SUBMIT_KEY: %s', key);
  return key;
}

/** 메뉴: 날짜를 물어본 뒤 그 이전 학습 일자의 기록을 지운다(학년도 끝 정리용) */
function deleteRecordsBeforeDialog() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('기록 지우기', '이 날짜 이전(그날은 남김)의 학습 기록을 지웁니다. 예) 2027-03-01', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var d = res.getResponseText().trim();
  if (!DATE_RE.test(d)) { ui.alert('날짜를 2027-03-01처럼 적어 주세요.'); return; }
  var n = deleteRecordsBefore(d);
  ui.alert(n + '줄을 지웠습니다.');
}

/** 메뉴: '10301-10330'처럼 범위를 받아 학번 명단에 넣는다(이미 있는 학번은 건너뜀) */
function addStudentRangeDialog() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('학번 명단에 넣기', '첫 학번과 끝 학번을 - 로 이어 적어 주세요. 예) 10301-10330 (반이 여럿이면 한 반씩)', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var n = addStudentRange(res.getResponseText());
  ui.alert(n < 0 ? '10301-10330처럼 같은 반의 첫 학번과 끝 학번을 적어 주세요.' : n + '명을 명단에 넣었습니다.');
}

function addStudentRange(text) {
  var m = /^\s*(\d{5})\s*[-~]\s*(\d{5})\s*$/.exec(String(text || ''));
  if (!m) return -1;
  var a = Number(m[1]), b = Number(m[2]);
  if (!STUDENT_RE.test(m[1]) || !STUDENT_RE.test(m[2]) || b < a || Math.floor(a / 100) !== Math.floor(b / 100)) return -1;
  var sheet = getSheet_(SHEET.ALLOW);
  var have = {};
  if (sheet.getLastRow() >= 2) sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues().forEach(function (r) { have[String(r[0]).trim()] = true; });
  var add = [];
  for (var x = a; x <= b; x++) if (!have[String(x)]) add.push([String(x)]);
  if (add.length) sheet.getRange(sheet.getLastRow() + 1, 1, add.length, 1).setValues(add);
  CacheService.getScriptCache().remove('allow');
  return add.length;
}

function deleteRecordsBefore(dateText) {
  var sheet = getSheet_(SHEET.RAW);
  var values = sheet.getDataRange().getValues();
  var n = 0;
  for (var i = values.length - 1; i >= 1; i--) {
    if (dateKey_(values[i][C['학습 일자']]) < dateText) { sheet.deleteRows(i + 1, 1); n++; }
  }
  refreshSummary();
  return n;
}

/* ═════════════════ 웹 앱 ═════════════════ */

/** 주소가 살아 있는지만 알려 준다(시트 내용은 보여 주지 않는다). */
function doGet() {
  return json_({ ok: true, service: 'hamzzi-collect', version: '1.6' });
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

    var all = Number(cache.get('rate:all') || 0);
    var mine = Number(cache.get('rate:' + rec.studentId) || 0);
    if (all >= RATE_ALL || mine >= RATE_PER_LEARNER) return json_({ ok: false, error: 'rate_limited' });

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) return json_({ ok: false, error: 'busy' });
    try {
      var allow = allowList_();
      if (allow && !allow[rec.studentId]) {   // 명단을 쓰는데 명단에 없는 학번: 적지 않고 '확인 필요'에 남긴다
        noteUnknown_(rec.studentId, '명단에 없음');
        cache.put('rate:all', String(all + 1), 600);
        return json_({ ok: false, error: 'unknown_learner' });
      }
      var sheet = getSheet_(SHEET.RAW);
      if (hasRid_(sheet, rec.rid)) {
        cache.put('rid:' + rec.rid, '1', 21600);
        return json_({ ok: true, duplicate: true });
      }
      if (!deviceOk_(rec.studentId, rec.deviceKey)) {   // 이 학번은 다른 태블릿에 연결돼 있다
        noteUnknown_(rec.studentId, '다른 기기');
        cache.put('rate:all', String(all + 1), 600);
        return json_({ ok: false, error: 'device_mismatch' });
      }
      sheet.appendRow(toRow_(rec));
      cache.put('rid:' + rec.rid, '1', 21600);
      cache.put('rate:all', String(all + 1), 600);
      cache.put('rate:' + rec.studentId, String(mine + 1), 600);
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: 'server' });
  }
}

/* ═════════════════ 검사 ═════════════════ */

/** 받은 기록을 검사해 깨끗한 값만 돌려준다. 문제가 있으면 그 이유(문자열)를 돌려준다. */
function validate_(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return 'record';
  var allowed = ['rid', 'studentId', 'deviceKey', 'date', 'unit', 'unitName', 'stage', 'stageName', 'round', 'total',
    'firstTry', 'afterHint', 'wrong', 'skipped', 'passed', 'weak', 'endedAt', 'app',
    'lesson', 'guidedFirst', 'guidedTotal', 'reviews', 'solveSec', 'lessonSec'];
  for (var k in r) if (allowed.indexOf(k) < 0) return 'field:' + k;   // 정해지지 않은 칸(이름·이메일 등)은 받지 않는다
  if (!RID_RE.test(r.rid || '')) return 'rid';
  if (typeof r.studentId !== 'string' || !STUDENT_RE.test(r.studentId)) return 'studentId';
  if (!DEVICE_RE.test(r.deviceKey || '')) return 'deviceKey';
  if (!DATE_RE.test(r.date || '')) return 'date';
  if (!ISO_RE.test(r.endedAt || '')) return 'endedAt';
  var ended = new Date(r.endedAt).getTime(), now = Date.now();
  if (!(ended > now - 120 * 864e5 && ended < now + 864e5)) return 'endedAt';   // 넉 달 넘게 지났거나 미래인 기록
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
  // 1.4부터: 개념 학습, 1.5부터: 학습 시간. 그 전 앱이 보낸 기록에는 없다
  if (r.lesson !== undefined && !LESSON_LABEL.hasOwnProperty(r.lesson)) return 'lesson';
  if (r.guidedFirst !== undefined && !isInt_(r.guidedFirst, 0, 30)) return 'guidedFirst';
  if (r.guidedTotal !== undefined && !isInt_(r.guidedTotal, 0, 30)) return 'guidedTotal';
  if ((r.guidedFirst || 0) > (r.guidedTotal || 0)) return 'guided';
  if (r.reviews !== undefined && !isInt_(r.reviews, 0, 999)) return 'reviews';
  if (r.solveSec !== undefined && !isInt_(r.solveSec, 0, 14400)) return 'solveSec';
  if (r.lessonSec !== undefined && !isInt_(r.lessonSec, 0, 14400)) return 'lessonSec';
  return r;
}

function toRow_(r) {
  var opt = function (v) { return v === undefined ? '' : v; };
  return [new Date(), r.date, r.studentId, r.unit, r.unitName, r.stage, r.stageName, r.round, r.total,
    r.firstTry, r.afterHint, r.wrong, r.skipped, r.passed ? '통과' : '미통과', r.weak.join(', '),
    new Date(r.endedAt), r.app, r.rid,
    r.lesson === undefined ? '' : LESSON_LABEL[r.lesson], opt(r.guidedFirst), opt(r.guidedTotal), opt(r.reviews),
    opt(r.solveSec), opt(r.lessonSec)].map(safeCell_);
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

/** '학번 명단'에 번호가 하나라도 있으면 그 번호만 받는다. 비어 있으면 null(모두 받음). 2분 동안 기억한다. */
function allowList_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('allow');
  if (hit !== null) return hit === '-' ? null : JSON.parse(hit);
  var sheet = getSheet_(SHEET.ALLOW);
  var map = null, last = sheet.getLastRow();
  if (last >= 2) {
    sheet.getRange(2, 1, last - 1, 1).getValues().forEach(function (row) {
      var id = String(row[0] || '').trim().toUpperCase();
      if (STUDENT_RE.test(id)) { map = map || {}; map[id] = true; }
    });
  }
  cache.put('allow', map ? JSON.stringify(map) : '-', 120);
  return map;
}

/** 받지 못한 기록: 학번·사유·횟수만 남긴다(선생님이 확인 후 명단에 추가하거나 기기 연결을 풀어 줌) */
function noteUnknown_(id, reason) {
  var sheet = getSheet_(SHEET.UNKNOWN);
  var last = sheet.getLastRow();
  if (last >= 2) {
    var cell = sheet.getRange(2, 1, last - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (cell) {
      var r = cell.getRow();
      var cnt = sheet.getRange(r, 3, 1, 1).getValues()[0][0];
      sheet.getRange(r, 2, 1, 3).setValues([[reason, Number(cnt || 0) + 1, new Date()]]);
      return;
    }
  }
  if (last - 1 >= MAX_UNKNOWN_ROWS) return;
  sheet.appendRow([id, reason, 1, new Date()]);
}

/**
 * 기기 연결: 학번마다 처음 받은 태블릿 확인값의 해시를 '기기 연결' 시트에 적어 두고, 다음부터는 같은 값일 때만 받는다.
 * 학생이 태블릿을 바꾸거나 브라우저 기록을 지웠으면 선생님이 그 학번의 '기기 확인값' 칸을 지우면(또는 줄을 지우면) 새 기기로 다시 연결된다.
 */
function deviceOk_(id, deviceKey) {
  var hash = sha_(deviceKey);
  var sheet = getSheet_(SHEET.DEVICE);
  var last = sheet.getLastRow();
  if (last >= 2) {
    var cell = sheet.getRange(2, 1, last - 1, 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (cell) {
      var r = cell.getRow();
      var saved = String(sheet.getRange(r, 2, 1, 1).getValues()[0][0] || '').trim();
      if (saved && saved !== hash) return false;
      if (!saved) sheet.getRange(r, 2, 1, 2).setValues([[hash, new Date()]]);   // 선생님이 풀어 준 학번: 새 기기로 연결
      sheet.getRange(r, 4, 1, 1).setValues([[new Date()]]);
      return true;
    }
  }
  sheet.appendRow([id, hash, new Date(), new Date()]);
  return true;
}

function sha_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('').slice(0, 16);
}

/* ═════════════════ 시트 만들기 ═════════════════ */

var SHEET_HEADERS = {};
SHEET_HEADERS[SHEET.RAW] = HEADERS;
SHEET_HEADERS[SHEET.ALLOW] = ['학번 (5자리, 이름은 적지 마세요)'];
SHEET_HEADERS[SHEET.UNKNOWN] = ['학번', '사유', '보낸 횟수', '마지막 시도'];
SHEET_HEADERS[SHEET.DEVICE] = ['학번', '기기 확인값(자동, 지우면 새 기기로 다시 연결)', '연결한 때', '최근 기록'];

function ensureSheets_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  [SHEET.GUIDE, SHEET.STUDENT, SHEET.AREA, SHEET.MATRIX, SHEET.WEAK, SHEET.TIME, SHEET.RAW, SHEET.ALLOW, SHEET.UNKNOWN, SHEET.DEVICE]
    .forEach(function (name) { getSheet_(name); });
  writeGuide_();
  var first = ss.getSheetByName('시트1') || ss.getSheetByName('Sheet1');   // 새 스프레드시트의 빈 기본 시트는 지운다
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
}

function getSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  var head = SHEET_HEADERS[name];
  if (head) {
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(head);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, head.length).setFontWeight('bold');
    } else if (sheet.getLastColumn() < head.length) {
      // 예전 판으로 만든 시트: 열 제목만 오른쪽에 더한다(기존 줄은 그대로)
      sheet.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    }
  }
  return sheet;
}

var GUIDE_LINES = [
  '햄찌 키우기 학습 결과 (교사 전용)',
  '학번은 학생을 알아볼 수 있는 개인정보입니다. 이 스프레드시트는 공유하지 마세요. 이름·이메일은 저장하지 않습니다.',
  '',
  '시트 안내',
  '학습결과: 학생 앱이 스테이지를 끝낼 때마다 한 줄씩 자동으로 쌓입니다. 직접 고치지 마세요.',
  '학생별 요약: 학번마다 학습한 날, 판 수, 통과한 스테이지, 정답률, 학습 시간, 자주 틀린 개념',
  '영역별 정답률: 단원·스테이지마다 학생 수, 정답률, 통과율, 평균 풀이 시간',
  '학생별 단원 정답률: 학번 × 단원(0~8) 정답률 표',
  '취약 개념: 많은 학생이 틀리거나 힌트를 보고 맞힌 개념 순서',
  '학습 시간: 날짜·학번별 문제 풀이 시간과 개념 학습 시간(앱 화면을 보고 있던 시간만 셈)',
  '학번 명단: 학번을 하나라도 넣으면 명단에 있는 학번의 기록만 받습니다(비어 있으면 모두 받음). 메뉴 [학번 명단에 범위로 넣기]로 10301-10330처럼 한 번에 넣을 수 있습니다.',
  '기기 연결: 학번마다 처음 보낸 태블릿을 기억해 다른 기기의 기록은 받지 않습니다. 학생이 태블릿을 바꿨으면 그 학번의 기기 확인값 칸을 지우세요.',
  '확인 필요 학번: 받지 못한 기록의 학번과 사유(명단에 없음 / 다른 기기). 학생 태블릿은 결과를 보관했다가 해결되면 다시 보냅니다.',
  '',
  '정답률 = (첫 시도 정답 + 힌트 후 정답) ÷ (문항 수 − 건너뛴 도전문제). 첫 시도 정답률은 힌트 없이 맞힌 비율입니다.',
  '요약은 10분마다 자동으로, 또는 메뉴 [햄찌 키우기 → 요약 지금 새로 고치기]로 새로 고칩니다.',
  '',
  '요약을 마지막으로 새로 고친 때',
  ''
];
var GUIDE_STAMP_ROW = GUIDE_LINES.length;   // 마지막 줄에 새로 고친 시각

function writeGuide_() {
  var sheet = getSheet_(SHEET.GUIDE);
  sheet.getRange(1, 1, GUIDE_LINES.length, 1).setValues(GUIDE_LINES.map(function (l) { return [l]; }));
  sheet.getRange(1, 1, 1, 1).setFontWeight('bold');
  sheet.setColumnWidth(1, 900);
}

/* ═════════════════ 요약 ═════════════════ */

/** '학습결과'를 읽어 요약 시트 5개를 새로 쓴다. 10분마다 자동 실행. */
function refreshSummary() {
  var raw = getSheet_(SHEET.RAW).getDataRange().getValues().slice(1).filter(function (r) { return r[C['기록 ID']]; });
  var recs = raw.map(function (r) {
    return {
      id: String(r[C['학번']]).replace(/^'/, ''), date: dateKey_(r[C['학습 일자']]),
      unit: Number(r[C['단원']]), unitName: String(r[C['단원 이름']]), stage: Number(r[C['스테이지']]), stageName: String(r[C['스테이지 이름']]),
      total: num_(r[C['문항 수']]), first: num_(r[C['첫 시도 정답']]), hint: num_(r[C['힌트 후 정답']]), wrong: num_(r[C['오답']]),
      skipped: num_(r[C['건너뛴 도전문제']]), passed: r[C['통과']] === '통과',
      weak: String(r[C['취약 개념']] || '').split(',').map(function (s) { return s.trim(); }).filter(String),
      lesson: String(r[C['개념 학습']] || ''), solve: num_(r[C['문제 풀이 시간(초)']]), lessonSec: num_(r[C['개념 학습 시간(초)']])
    };
  });
  writeTable_(SHEET.STUDENT, studentRows_(recs), [5, 6], [8, 9, 10]);
  writeTable_(SHEET.AREA, areaRows_(recs), [6, 7, 8], [9]);
  writeTable_(SHEET.MATRIX, matrixRows_(recs), [1, 2, 3, 4, 5, 6, 7, 8, 9], []);
  writeTable_(SHEET.WEAK, weakRows_(recs), [], []);
  writeTable_(SHEET.TIME, timeRows_(recs), [], [3, 4, 5]);
  var stamp = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm') + ' · 기록 ' + recs.length + '줄';
  getSheet_(SHEET.GUIDE).getRange(GUIDE_STAMP_ROW, 1, 1, 1).setValues([[stamp]]);
  return recs.length;
}

function studentRows_(recs) {
  var head = ['학번', '학습한 날 수', '푼 판 수', '통과한 스테이지 수', '푼 문항 수', '첫 시도 정답률', '정답률(힌트 후 포함)',
    '오답 수', '문제 풀이 시간(분)', '개념 학습 시간(분)', '판당 평균 풀이 시간(분)', '자주 틀린 개념(상위 3)', '마지막 학습일'];
  var by = group_(recs, function (r) { return r.id; });
  var rows = Object.keys(by).sort().map(function (id) {
    var list = by[id], s = sums_(list);
    var days = uniq_(list.map(function (r) { return r.date; })).sort();
    var passed = uniq_(list.filter(function (r) { return r.passed; }).map(function (r) { return r.unit + '-' + r.stage; }));
    return [id, days.length, list.length, passed.length, s.items, rate_(s.first, s.items), rate_(s.first + s.hint, s.items),
      s.wrong, min_(s.solve), min_(s.lesson), min_(s.solve / list.length), topWeak_(list, 3), days[days.length - 1]];
  });
  return [head].concat(rows);
}

function areaRows_(recs) {
  var head = ['단원', '단원 이름', '스테이지', '스테이지 이름', '학생 수', '판 수', '첫 시도 정답률', '정답률(힌트 후 포함)', '통과율(판 기준)',
    '평균 풀이 시간(분)', '통과한 학생 수', '개념 끝까지 학습한 판 수'];
  var by = group_(recs, function (r) { return r.unit + '-' + r.stage; });
  var keys = Object.keys(by).sort(function (a, b) {
    var x = a.split('-').map(Number), y = b.split('-').map(Number);
    return x[0] - y[0] || x[1] - y[1];
  });
  var rows = keys.map(function (k) {
    var list = by[k], s = sums_(list), r0 = list[0];
    var learners = uniq_(list.map(function (r) { return r.id; }));
    var passedL = uniq_(list.filter(function (r) { return r.passed; }).map(function (r) { return r.id; }));
    return [r0.unit, r0.unitName, r0.stage, r0.stageName, learners.length, list.length, rate_(s.first, s.items), rate_(s.first + s.hint, s.items),
      rate_(list.filter(function (r) { return r.passed; }).length, list.length), min_(s.solve / list.length), passedL.length,
      list.filter(function (r) { return r.lesson === LESSON_LABEL.done; }).length];
  });
  return [head].concat(rows);
}

function matrixRows_(recs) {
  var head = ['학번'].concat(UNIT_NAMES.map(function (n, u) { return u + '단원 ' + n; }));
  var by = group_(recs, function (r) { return r.id; });
  var rows = Object.keys(by).sort().map(function (id) {
    var u = group_(by[id], function (r) { return String(r.unit); });
    return [id].concat(UNIT_NAMES.map(function (_, i) {
      var list = u[String(i)];
      if (!list) return '';
      var s = sums_(list);
      return rate_(s.first + s.hint, s.items);
    }));
  });
  return [head].concat(rows);
}

function weakRows_(recs) {
  var head = ['개념', '단원', '스테이지', '나온 판 수', '학생 수', '학번(최대 15명)'];
  var map = {};
  recs.forEach(function (r) {
    r.weak.forEach(function (w) {
      var k = r.unit + '|' + r.stage + '|' + w;
      var m = map[k] = map[k] || { w: w, unit: r.unit + '단원 ' + r.unitName, stage: r.stage + '. ' + r.stageName, n: 0, ids: {} };
      m.n++;
      m.ids[r.id] = true;
    });
  });
  var rows = Object.keys(map).map(function (k) { return map[k]; })
    .sort(function (a, b) { return Object.keys(b.ids).length - Object.keys(a.ids).length || b.n - a.n || (a.w < b.w ? -1 : 1); })
    .map(function (m) { var ids = Object.keys(m.ids).sort(); return [m.w, m.unit, m.stage, m.n, ids.length, ids.slice(0, 15).join(', ')]; });
  return [head].concat(rows);
}

function timeRows_(recs) {
  var head = ['학습 일자', '학번', '판 수', '문제 풀이 시간(분)', '개념 학습 시간(분)', '합계(분)', '공부한 단원'];
  var by = group_(recs, function (r) { return r.date + '|' + r.id; });
  var rows = Object.keys(by).sort(function (a, b) {
    var x = a.split('|'), y = b.split('|');
    return x[0] < y[0] ? 1 : x[0] > y[0] ? -1 : (x[1] < y[1] ? -1 : 1);   // 최근 날짜부터, 같은 날은 학번 순
  }).map(function (k) {
    var list = by[k], s = sums_(list);
    return [list[0].date, list[0].id, list.length, min_(s.solve), min_(s.lesson), min_(s.solve + s.lesson),
      uniq_(list.map(function (r) { return r.unit; })).sort(function (a, b) { return a - b; }).map(function (u) { return u + '단원'; }).join(', ')];
  });
  return [head].concat(rows);
}

/* ═════════════════ 도우미 ═════════════════ */

function writeTable_(name, rows, pctCols, minCols) {
  var sheet = getSheet_(name);
  sheet.clearContents();
  var width = rows[0].length;
  sheet.getRange(1, 1, rows.length, width).setValues(rows);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, width).setFontWeight('bold');
  if (rows.length > 1) {
    pctCols.forEach(function (c) { sheet.getRange(2, c + 1, rows.length - 1, 1).setNumberFormat('0%'); });
    minCols.forEach(function (c) { sheet.getRange(2, c + 1, rows.length - 1, 1).setNumberFormat('0.0'); });
  }
}

function sums_(list) {
  var s = { items: 0, first: 0, hint: 0, wrong: 0, solve: 0, lesson: 0 };
  list.forEach(function (r) {
    s.items += r.total - r.skipped; s.first += r.first; s.hint += r.hint; s.wrong += r.wrong; s.solve += r.solve; s.lesson += r.lessonSec;
  });
  return s;
}
function topWeak_(list, n) {
  var cnt = {};
  list.forEach(function (r) { r.weak.forEach(function (w) { cnt[w] = (cnt[w] || 0) + 1; }); });
  return Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || (a < b ? -1 : 1); }).slice(0, n)
    .map(function (w) { return w + '(' + cnt[w] + ')'; }).join(', ');
}
function group_(list, keyFn) {
  var m = {};
  list.forEach(function (r) { var k = keyFn(r); (m[k] = m[k] || []).push(r); });
  return m;
}
function uniq_(a) { var s = {}, out = []; a.forEach(function (x) { if (!s[x]) { s[x] = true; out.push(x); } }); return out; }
function rate_(a, b) { return b > 0 ? Math.round(a / b * 1000) / 1000 : ''; }
function min_(sec) { return Math.round(sec / 6) / 10; }   // 초 → 분(소수 첫째 자리)
function tz_() { return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() || Session.getScriptTimeZone(); }
function num_(v) { var n = Number(v); return isFinite(n) ? n : 0; }
function dateKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');   // 시트가 날짜로 바꿔 둔 '학습 일자'
  return String(v || '').replace(/^'/, '').slice(0, 10);
}
function isInt_(v, lo, hi) { return typeof v === 'number' && Math.floor(v) === v && v >= lo && v <= hi; }
function isText_(v, max) {
  return typeof v === 'string' && v.length > 0 && v.length <= max && !/[\u0000-\u001f<>]/.test(v) && !/^[=+\-@]/.test(v);
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
