// index.html 만들기 (Node 판): build_app.ps1과 똑같은 결과를 만든다. PowerShell이 없는 곳에서 쓴다.
// 사용법: node build/build_app.mjs
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BUILD = dirname(fileURLToPath(import.meta.url));
const OUT = join(BUILD, "..", "index.html");
// Windows PowerShell 5.1의 ConvertTo-Json과 같게 < > ' & 를 \u00XX로 적는다
const Js = s => JSON.stringify(String(s)).replace(/[<>'&]/g, c => "\\u00" + c.charCodeAt(0).toString(16).padStart(2, "0"));

const lines = [], counts = [];
// 0단원(수학 기초 체력 기르기)은 questions_u0.json
for (let unit = 0; unit <= 8; unit++) {
  const file = join(BUILD, unit === 1 ? "questions.json" : `questions_u${unit}.json`);
  if (!existsSync(file)) continue;
  const items = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  counts.push(`${unit}단원 ${items.length}`);
  for (const it of items) {
    let [no, lv, tag, q, optsRaw, ans, grade, hint, sol] = it;
    const opts = (optsRaw || []).filter(o => o !== null);
    const kind = /A$/.test(no) ? "유사A" : /B$/.test(no) ? "유사B" : "원래";
    const typ = opts.length > 0 ? "객관식" : "단답형";
    if (typ === "객관식") grade = "보기 선택";
    const choices = "[" + opts.map(Js).join(", ") + "]";
    lines.push(`  { id: ${Js(unit + "-" + no)}, unit: ${unit}, stage: ${parseInt(no.substr(1, 1), 10)}, kind: ${Js(kind)}, level: ${Js(lv)}, tag: ${Js(tag)}, type: ${Js(typ)},\n    question: ${Js(q)},\n    choices: ${choices}, answer: ${Js(ans)}, grading: ${Js(grade ?? "")},\n    hint: ${Js(hint)},\n    solution: ${Js(sol)} }`);
  }
}
const data = "[\n" + lines.join(",\n") + "\n]";
const uri = (f, mime) => `data:${mime};base64,` + readFileSync(join(BUILD, f)).toString("base64");
const media = {
  __HAMSTER_IMG__: uri("hamster.jpg", "image/jpeg"),
  __START_IMG__: uri("start.jpg", "image/jpeg"),
  __REST_IMG__: uri("rest.jpg", "image/jpeg"),
  __HUNT_IMG__: uri("hunt.jpg", "image/jpeg"),
  __RUN_VIDEO__: uri("run.mp4", "video/mp4"),
  __BGM__: uri("bgm.mp3", "audio/mpeg"),
  __FAVICON__: uri("favicon.png", "image/png"),
  __TOUCH_ICON__: uri("touch_icon.png", "image/png"),
};
// 0단원 개념 학습(개념 화면·예제·안내형 연습): make_u0_lessons.py가 만든 JSON을 그대로 넣는다
const lessons = readFileSync(join(BUILD, "lessons_u0.json"), "utf8").replace(/^\uFEFF/, "").trimEnd();
let html = readFileSync(join(BUILD, "app_template.html"), "utf8").replace(/^\uFEFF/, "");
html = html.split("__QUESTION_DATA__").join(data);
html = html.split("__LESSON_DATA__").join(lessons);
for (const [k, v] of Object.entries(media)) html = html.split(k).join(v);
const left = html.match(/__[A-Z_]+__/);
if (left) throw new Error("채우지 못한 자리: " + left[0]);
writeFileSync(OUT, html, "utf8");
console.log(`문항 ${lines.length}개 (${counts.join(", ")}), ${Math.round(statSync(OUT).size / 1024)} KB → ${OUT}`);
