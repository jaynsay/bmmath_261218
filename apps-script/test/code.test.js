// Apps Script 코드 시험: node apps-script/test/code.test.js
const assert = require("assert");
const makeGas = require("./gasmock");
const gas = makeGas(require("path").join(__dirname, "..", "Code.gs"));
const base = () => ({ rid: "11111111-aaaa-4bbb-8ccc-000000000001", learnerId: "HM-7K3-Q2M", date: "2026-12-19",
  unit: 1, unitName: "소인수분해", stage: 2, stageName: "소인수분해", round: 1, total: 8,
  firstTry: 5, afterHint: 1, wrong: 1, skipped: 1, passed: true, weak: ["소인수분해", "거듭제곱"],
  endedAt: "2026-12-19T01:02:03.456Z", app: "1.3" });
let n = 0; const t = (name, fn) => { fn(); n++; console.log("✓", name); };
t("setup이 머리글을 만들고 키를 로그한다", () => { gas.ctx.setup(); assert.equal(gas.rows.length, 1); assert.equal(gas.rows[0][0], "받은 시각"); assert.equal(gas.rows[0].length, 22); assert.equal(gas.rows[0][17], "기록 ID"); });
t("doGet은 시트 내용을 주지 않는다", () => assert.deepEqual(gas.get(), { ok: true, service: "hamzzi-collect" }));
t("키가 없거나 틀리면 거절", () => {
  assert.equal(gas.post({ record: base() }).error, "unauthorized");
  assert.equal(gas.post({ key: "WRONG", record: base() }).error, "unauthorized");
  assert.equal(gas.rows.length, 1);
});
t("정상 기록은 한 줄 추가", () => {
  const r = gas.post({ key: "TESTKEY123", record: base() });
  assert.deepEqual(r, { ok: true }); assert.equal(gas.rows.length, 2);
  const row = gas.rows[1];
  assert.equal(row[2], "HM-7K3-Q2M"); assert.equal(row[9], 5); assert.equal(row[10], 1); assert.equal(row[11], 1);
  assert.equal(row[13], "통과"); assert.equal(row[14], "소인수분해, 거듭제곱"); assert.equal(row[17], base().rid);
});
t("같은 rid는 중복 (캐시)", () => { assert.deepEqual(gas.post({ key: "TESTKEY123", record: base() }), { ok: true, duplicate: true }); assert.equal(gas.rows.length, 2); });
t("같은 rid는 중복 (캐시가 비어도 시트에서 찾음)", () => { gas.cache.clear(); assert.equal(gas.post({ key: "TESTKEY123", record: base() }).duplicate, true); assert.equal(gas.rows.length, 2); });
const bad = (name, patch, err) => t("거절: " + name, () => {
  const r = Object.assign(base(), { rid: "22222222-bbbb-4ccc-8ddd-" + String(++n).padStart(12, "0") }, patch);
  const res = gas.post({ key: "TESTKEY123", record: r });
  assert.equal(res.ok, false); assert.match(res.error, err); assert.equal(gas.rows.length, 2);
});
bad("이메일 학습번호", { learnerId: "kim@school.kr" }, /learnerId/);
bad("한글 이름 학습번호", { learnerId: "홍길동" }, /learnerId/);
bad("정해지지 않은 칸(name)", { name: "홍길동" }, /field:name/);
bad("정해지지 않은 칸(email)", { email: "a@b.c" }, /field:email/);
bad("단원 범위 밖", { unit: 9 }, /unit/);
bad("합계 불일치", { wrong: 3 }, /sum/);
bad("수식 주입 시도 개념", { weak: ["=IMPORTXML(\"http://x\")"] }, /weak|text/);
bad("이메일 섞인 개념", { weak: ["a@b.c"] }, /text/);
bad("passed 문자열", { passed: "true" }, /passed/);
t("수식처럼 시작하는 글은 ' 를 붙인다", () => { assert.equal(gas.ctx.safeCell_("=1+1"), "'=1+1"); assert.equal(gas.ctx.safeCell_("-3"), "'-3"); assert.equal(gas.ctx.safeCell_(5), 5); });
t("너무 큰 요청 거절", () => assert.equal(gas.post("x".repeat(5000)).error, "bad_request"));
t("JSON이 아니면 거절", () => assert.equal(gas.post("not json").error, "bad_json"));
t("학습번호당 10분 60건 제한", () => {
  gas.cache.set("rate:HM-RATE-01", "60");
  const r = gas.post({ key: "TESTKEY123", record: Object.assign(base(), { rid: "33333333-cccc-4ddd-8eee-000000000001", learnerId: "HM-RATE-01" }) });
  assert.equal(r.error, "rate_limited");
});
t("빈 취약 개념도 받는다", () => { const r = gas.post({ key: "TESTKEY123", record: Object.assign(base(), { rid: "44444444-dddd-4eee-8fff-000000000001", weak: [], firstTry: 8, afterHint: 0, wrong: 0, skipped: 0 }) }); assert.equal(r.ok, true); assert.equal(gas.rows[2][14], ""); });

t("1.3 앱 기록(개념 학습 칸 없음)도 받는다", () => { const r = gas.post({ key: "TESTKEY123", record: Object.assign(base(), { rid: "55555555-eeee-4fff-8aaa-000000000001" }) }); assert.equal(r.ok, true); const row = gas.rows[gas.rows.length - 1]; assert.equal(row[17], "55555555-eeee-4fff-8aaa-000000000001"); assert.equal(row[18], ""); });
t("0단원 7스테이지 + 개념 학습 칸", () => {
  const rec = Object.assign(base(), { rid: "66666666-ffff-4aaa-8bbb-000000000001", unit: 0, unitName: "수학 기초 체력 기르기", stage: 7, stageName: "비, 비율, 백분율", firstTry: 6, afterHint: 1, wrong: 1, skipped: 0, lesson: "done", guidedFirst: 4, guidedTotal: 5, reviews: 2 });
  assert.equal(gas.post({ key: "TESTKEY123", record: rec }).ok, true);
  const row = gas.rows[gas.rows.length - 1];
  assert.deepEqual(row.slice(18), ["끝까지 학습", 4, 5, 2]); assert.equal(row[3], 0); assert.equal(row[5], 7);
});
const bad2 = (name, patch, err) => t("거절: " + name, () => {
  const before = gas.rows.length;
  const res = gas.post({ key: "TESTKEY123", record: Object.assign(base(), { rid: "77777777-aaaa-4bbb-8ccc-" + String(++n).padStart(12, "0") }, patch) });
  assert.equal(res.ok, false); assert.match(res.error, err); assert.equal(gas.rows.length, before);
});
bad2("1단원 4스테이지", { unit: 1, stage: 4 }, /stage/);
bad2("0단원 8스테이지", { unit: 0, stage: 8 }, /stage/);
bad2("개념 학습 값 이상", { lesson: "maybe" }, /lesson/);
bad2("처음 정답 > 빈칸 수", { guidedFirst: 6, guidedTotal: 5 }, /guided/);
console.log("Apps Script 단위 테스트 통과:", n);
