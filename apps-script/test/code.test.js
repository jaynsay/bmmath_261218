// Apps Script 코드 시험: node apps-script/test/code.test.js
const assert = require("assert");
const path = require("path");
const makeGas = require("./gasmock");
const CODE = path.join(__dirname, "..", "Code.gs");
const KEY = "HZ0b810ed9514fae074cb3cee0db5bafbe";

let n = 0;
const t = (name, fn) => { fn(); n++; console.log("✓", name); };
let seq = 0;
const rec = (patch = {}) => Object.assign({
  rid: "rid-" + String(++seq).padStart(8, "0") + "-aaaa", learnerId: "HM-7K3-Q2M", date: "2026-12-19",
  unit: 1, unitName: "소인수분해", stage: 2, stageName: "소인수분해", round: 1, total: 8,
  firstTry: 5, afterHint: 1, wrong: 1, skipped: 1, passed: true, weak: ["소인수분해", "거듭제곱"],
  endedAt: new Date().toISOString(), app: "1.5", lesson: "none", guidedFirst: 0, guidedTotal: 0, reviews: 0, solveSec: 300, lessonSec: 0,
}, patch);

// ───── 처음 설정 ─────
const gas = makeGas(CODE);
const post = r => gas.post({ key: KEY, record: r });
t("setup: 시트 9개와 열 제목 자동 생성, 빈 기본 시트 삭제", () => {
  gas.ctx.setup();
  const names = gas.sheets.map(s => s.name);
  assert.deepEqual(names, ["안내", "학생별 요약", "영역별 정답률", "학생별 단원 정답률", "취약 개념", "학습 시간", "학습결과", "학습번호 명단", "확인 필요 학습번호"]);
  const head = gas.sheet("학습결과").data[0];
  assert.equal(head.length, 24); assert.equal(head[17], "기록 ID"); assert.equal(head[22], "문제 풀이 시간(초)");
  assert.equal(gas.sheet("학습결과").frozen, 1);
  assert.match(gas.sheet("학습번호 명단").data[0][0], /이름·학번은 적지 마세요/);
  assert.equal(gas.sheet("학생별 요약").data[0][0], "학습번호");
  assert.match(gas.sheet("안내").data[17][0], /기록 0줄/);
});
t("setup: 전송 키 저장, 요약 트리거는 두 번 실행해도 하나", () => {
  assert.equal(gas.props.SUBMIT_KEY, KEY);
  gas.ctx.setup();
  assert.deepEqual(gas.triggers, ["refreshSummary"]);
  assert.equal(gas.sheet("학습결과").data.length, 1);
});
t("onOpen: '햄찌 키우기' 메뉴", () => {
  gas.ctx.onOpen();
  assert.deepEqual(gas.ui.menus[0].items, ["refreshSummary", "deleteRecordsBeforeDialog", "setup"]);
});
t("doGet은 시트 내용을 주지 않는다", () => assert.deepEqual(gas.get(), { ok: true, service: "hamzzi-collect", version: "1.5" }));

// ───── 무단 전송 막기 ─────
t("키가 없거나 틀리면 거절", () => {
  assert.equal(gas.post({ record: rec() }).error, "unauthorized");
  assert.equal(gas.post({ key: "WRONG", record: rec() }).error, "unauthorized");
  assert.equal(gas.rows().length, 1);
});
const bad = (name, patch, err) => t("거절: " + name, () => {
  const before = gas.rows().length;
  const res = post(rec(patch));
  assert.equal(res.ok, false); assert.match(res.error, err); assert.equal(gas.rows().length, before);
});
bad("이메일 학습번호", { learnerId: "kim@school.kr" }, /learnerId/);
bad("한글 이름 학습번호", { learnerId: "홍길동" }, /learnerId/);
bad("정해지지 않은 칸(name)", { name: "홍길동" }, /field:name/);
bad("정해지지 않은 칸(email)", { email: "a@b.c" }, /field:email/);
bad("단원 범위 밖", { unit: 9 }, /unit/);
bad("1단원 4스테이지", { unit: 1, stage: 4 }, /stage/);
bad("0단원 8스테이지", { unit: 0, stage: 8 }, /stage/);
bad("합계 불일치", { wrong: 3 }, /sum/);
bad("수식 주입 시도 개념", { weak: ["=IMPORTXML(\"http://x\")"] }, /weak/);
bad("이메일 섞인 개념", { weak: ["a@b.c"] }, /text/);
bad("passed 문자열", { passed: "true" }, /passed/);
bad("개념 학습 값 이상", { lesson: "maybe" }, /lesson/);
bad("처음 정답 > 빈칸 수", { guidedFirst: 6, guidedTotal: 5 }, /guided/);
bad("학습 시간 음수", { solveSec: -5 }, /solveSec/);
bad("학습 시간 4시간 초과", { lessonSec: 20000 }, /lessonSec/);
bad("넉 달 넘게 지난 기록", { endedAt: new Date(Date.now() - 130 * 864e5).toISOString() }, /endedAt/);
bad("미래 기록", { endedAt: new Date(Date.now() + 3 * 864e5).toISOString() }, /endedAt/);
t("너무 큰 요청·JSON 아님 거절", () => { assert.equal(gas.post("x".repeat(5000)).error, "bad_request"); assert.equal(gas.post("not json").error, "bad_json"); });
t("=, +, -, @ 로 시작하는 글은 ' 를 붙여 글자로 저장", () => { assert.equal(gas.ctx.safeCell_("=1+1"), "'=1+1"); assert.equal(gas.ctx.safeCell_("-3"), "'-3"); assert.equal(gas.ctx.safeCell_(5), 5); });

// ───── 기록과 중복 방지 ─────
const first = rec();
t("정상 기록은 한 줄 추가 (24칸)", () => {
  assert.deepEqual(post(first), { ok: true });
  const row = gas.rows()[1];
  assert.equal(row.length, 24); assert.equal(row[2], "HM-7K3-Q2M"); assert.deepEqual(row.slice(9, 14), [5, 1, 1, 1, "통과"]);
  assert.equal(row[14], "소인수분해, 거듭제곱"); assert.equal(row[17], first.rid); assert.deepEqual(row.slice(18), ["바로 풀기", 0, 0, 0, 300, 0]);
});
t("같은 rid 다시 보내면 중복 (캐시)", () => { assert.deepEqual(post(first), { ok: true, duplicate: true }); assert.equal(gas.rows().length, 2); });
t("같은 rid 다시 보내면 중복 (캐시가 비어도 시트에서 찾음)", () => { gas.cache.clear(); assert.equal(post(first).duplicate, true); assert.equal(gas.rows().length, 2); });
t("1.3 앱 기록(개념 학습·시간 칸 없음)도 받는다", () => {
  const r = rec(); ["lesson", "guidedFirst", "guidedTotal", "reviews", "solveSec", "lessonSec"].forEach(k => delete r[k]);
  assert.equal(post(r).ok, true);
  assert.deepEqual(gas.rows()[2].slice(18), ["", "", "", "", "", ""]);
});
t("학습번호당 10분 60건, 전체 10분 1500건 제한", () => {
  gas.cache.set("rate:HM-RATE-01", "60");
  assert.equal(post(rec({ learnerId: "HM-RATE-01" })).error, "rate_limited");
  gas.cache.set("rate:all", "1500");
  assert.equal(post(rec({ learnerId: "HM-OTHER-1" })).error, "rate_limited");
  gas.cache.delete("rate:all");
});

// ───── 학습번호 명단 ─────
t("명단이 비어 있으면 모두 받고, 번호를 넣으면 명단 번호만 받는다", () => {
  const allow = gas.sheet("학습번호 명단");
  allow.appendRow(["hm-7k3-q2m"]); allow.appendRow(["HM-AAA-111"]);
  gas.cache.delete("allow");
  assert.equal(post(rec()).ok, true);   // 소문자로 적어도 인정
  const before = gas.rows().length;
  assert.equal(post(rec({ learnerId: "HM-ZZZ-999" })).error, "unknown_learner");
  assert.equal(post(rec({ learnerId: "HM-ZZZ-999" })).error, "unknown_learner");
  assert.equal(gas.rows().length, before);
  const unk = gas.sheet("확인 필요 학습번호").data;
  assert.equal(unk.length, 2); assert.equal(unk[1][0], "HM-ZZZ-999"); assert.equal(unk[1][1], 2);
  allow.appendRow(["HM-ZZZ-999"]); gas.cache.delete("allow");
  assert.equal(post(rec({ learnerId: "HM-ZZZ-999" })).ok, true);   // 명단에 넣은 뒤 앱이 다시 보내면 받는다
  allow.data.splice(1); gas.cache.delete("allow");                  // 다음 시험을 위해 명단 비우기
});

// ───── 요약 ─────
const S = makeGas(CODE); S.ctx.setup();
const sp = r => assert.equal(S.post({ key: KEY, record: r }).ok, true, JSON.stringify(r));
sp(rec({ learnerId: "HM-AAA-111", date: "2026-12-18", unit: 0, unitName: "수학 기초 체력 기르기", stage: 1, stageName: "분수의 덧셈과 뺄셈", total: 8, firstTry: 6, afterHint: 1, wrong: 1, skipped: 0, passed: true, weak: ["통분", "대분수의 덧셈"], lesson: "done", guidedFirst: 4, guidedTotal: 5, solveSec: 420, lessonSec: 300 }));
sp(rec({ learnerId: "HM-AAA-111", date: "2026-12-19", unit: 0, unitName: "수학 기초 체력 기르기", stage: 1, stageName: "분수의 덧셈과 뺄셈", total: 8, firstTry: 4, afterHint: 1, wrong: 3, skipped: 0, passed: false, weak: ["통분"], solveSec: 360, lessonSec: 0 }));
sp(rec({ learnerId: "HM-AAA-111", date: "2026-12-19", unit: 1, unitName: "소인수분해", stage: 2, stageName: "소인수분해", total: 8, firstTry: 5, afterHint: 1, wrong: 1, skipped: 1, passed: true, weak: ["거듭제곱"], solveSec: 240 }));
sp(rec({ learnerId: "HM-BBB-222", date: "2026-12-19", unit: 0, unitName: "수학 기초 체력 기르기", stage: 1, stageName: "분수의 덧셈과 뺄셈", total: 8, firstTry: 8, afterHint: 0, wrong: 0, skipped: 0, passed: true, weak: [], lesson: "skipped", solveSec: 180 }));
sp(rec({ learnerId: "HM-BBB-222", date: "2026-12-19", unit: 0, unitName: "수학 기초 체력 기르기", stage: 5, stageName: "양수와 음수의 부호 및 연산", total: 8, firstTry: 3, afterHint: 2, wrong: 3, skipped: 0, passed: false, weak: ["음수를 빼기", "통분"], solveSec: 600, lessonSec: 240 }));
// 시트가 '학습 일자'를 날짜로 바꿔 저장한 경우
S.rows()[1][1] = new Date("2026-12-17T15:00:00Z");   // 서울 시각 2026-12-18 00:00
t("refreshSummary: 학생별 요약", () => {
  assert.equal(S.ctx.refreshSummary(), 5);
  const d = S.sheet("학생별 요약").data;
  assert.equal(d.length, 3);
  // A: 판 3, 날 2(12-18, 12-19), 통과 스테이지 2(0-1, 1-2), 문항 8+8+7=23, 첫 시도 15/23, 정답률 18/23, 오답 5
  assert.deepEqual(d[1].slice(0, 8), ["HM-AAA-111", 2, 3, 2, 23, Math.round(15 / 23 * 1000) / 1000, Math.round(18 / 23 * 1000) / 1000, 5]);
  assert.deepEqual(d[1].slice(8, 11), [17, 5, 5.7]);   // 풀이 1020초=17분, 개념 300초=5분, 판당 340초≈5.7분
  assert.equal(d[1][11], "통분(2), 거듭제곱(1), 대분수의 덧셈(1)");
  assert.equal(d[1][12], "2026-12-19");
  assert.deepEqual(d[2].slice(0, 8), ["HM-BBB-222", 1, 2, 1, 16, 0.688, 0.813, 3]);
});
t("refreshSummary: 영역별 정답률 (단원·스테이지 순)", () => {
  const d = S.sheet("영역별 정답률").data;
  assert.deepEqual(d.map(r => r[0] + "-" + r[2]), ["단원-스테이지", "0-1", "0-5", "1-2"]);
  // 0-1: 학생 2, 판 3, 첫 시도 18/24=0.75, 정답률 20/24, 통과율 2/3, 평균 풀이 320초=5.3분, 통과 학생 2, 개념 끝까지 1
  assert.deepEqual(d[1].slice(4), [2, 3, 0.75, 0.833, 0.667, 5.3, 2, 1]);
  assert.equal(S.sheet("영역별 정답률").formats[7], "0%");
});
t("refreshSummary: 학생별 단원 정답률 표", () => {
  const d = S.sheet("학생별 단원 정답률").data;
  assert.equal(d[0].length, 10); assert.equal(d[0][1], "0단원 수학 기초 체력 기르기");
  assert.deepEqual(d[1].slice(0, 3), ["HM-AAA-111", 0.75, 0.857]); assert.equal(d[1][3], "");
  assert.deepEqual(d[2].slice(0, 2), ["HM-BBB-222", Math.round(13 / 16 * 1000) / 1000]);
});
t("refreshSummary: 취약 개념 (학생 수 많은 순)", () => {
  const d = S.sheet("취약 개념").data;
  assert.deepEqual(d[1], ["통분", "0단원 수학 기초 체력 기르기", "1. 분수의 덧셈과 뺄셈", 2, 1, "HM-AAA-111"]);
  const t5 = d.find(r => r[0] === "통분" && r[2].startsWith("5."));
  assert.deepEqual(t5.slice(3), [1, 1, "HM-BBB-222"]);
  assert.equal(d.length, 1 + 5);
});
t("refreshSummary: 학습 시간 (최근 날짜부터)", () => {
  const d = S.sheet("학습 시간").data;
  assert.deepEqual(d.slice(1).map(r => r.slice(0, 7)), [
    ["2026-12-19", "HM-AAA-111", 2, 10, 0, 10, "0단원, 1단원"],
    ["2026-12-19", "HM-BBB-222", 2, 13, 4, 17, "0단원"],
    ["2026-12-18", "HM-AAA-111", 1, 7, 5, 12, "0단원"],
  ]);
});
t("refreshSummary: 다시 실행해도 같은 결과(이전 내용 지우고 씀)", () => {
  const before = JSON.stringify(S.sheet("학생별 요약").data);
  S.ctx.refreshSummary();
  assert.equal(JSON.stringify(S.sheet("학생별 요약").data), before);
  assert.match(S.sheet("안내").data[17][0], /기록 5줄/);
});
t("메뉴: 날짜 이전 기록 지우기", () => {
  S.ui.prompts.push({ getSelectedButton: () => "OK", getResponseText: () => "2026-12-19" });
  S.ctx.deleteRecordsBeforeDialog();
  assert.equal(S.rows().length, 1 + 4); assert.match(S.ui.alerts[0], /1줄/);
  assert.equal(S.sheet("학생별 요약").data[1][2], 2);
});
t("rotateKey: 새 키로만 받는다", () => {
  const k = S.ctx.rotateKey();
  assert.notEqual(k, KEY);
  assert.equal(S.post({ key: KEY, record: rec() }).error, "unauthorized");
  assert.equal(S.post({ key: k, record: rec() }).ok, true);
});
t("빈 시트에서 요약해도 오류 없음", () => { const E = makeGas(CODE); E.ctx.setup(); assert.equal(E.sheet("학생별 요약").data.length, 1); });
console.log("Apps Script 단위 테스트 통과:", n);
