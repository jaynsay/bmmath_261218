# 0단원 검수용 엑셀 만들기: python3 build/make_u0_xlsx.py → 문항초안_0단원_수학기초체력.xlsx
import json, os
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill, Border, Side
HERE = os.path.dirname(os.path.abspath(__file__))
Q = json.load(open(os.path.join(HERE, "questions_u0.json"), encoding="utf-8"))
LS = json.load(open(os.path.join(HERE, "lessons_u0.json"), encoding="utf-8"))
RV = json.load(open(os.path.join(HERE, "review_u0.json"), encoding="utf-8"))   # 검수 결과 (make_u0.py 수정 내역)
STAGES = ["분수의 덧셈과 뺄셈", "분수의 곱셈과 나눗셈", "소수의 사칙연산", "약수와 배수", "양수와 음수의 부호 및 연산", "괄호와 혼합계산의 연산 순서", "비, 비율, 백분율"]
wb = Workbook()
head = Font(bold=True); wrap = Alignment(wrap_text=True, vertical="top")
fill_h = PatternFill("solid", fgColor="F3E7D3"); fill_y = PatternFill("solid", fgColor="FFF4C2")
thin = Border(*(Side(style="thin", color="D9CDB8"),) * 4)

ws = wb.active; ws.title = "안내"
for line in [
    "햄찌 키우기 0단원 수학 기초 체력 기르기 문항 초안 (검수용)",
    "작성: Claude 초안 · 2026-12-19 · 기초학력 진단검사 대비·선행 학습 결손 보완",
    "검수: 2026-12-19 교사 요청으로 Claude가 대신 검수 — 168문항 모두 다시 풀고(식 문제 93개는 문제 글로 독립 재계산), 용어·난도·오답 보기·힌트·풀이와 개념 학습 56항목을 확인했습니다. 결과는 각 시트의 노란 칸.",
    "",
    "구성",
    "7스테이지 × 원래 문제 8개 × (원래 + 유사 A·B) = 168문항. 난이도 하 126(75%), 중 42(25%), 도전문제 없음.",
    "스테이지마다 개념 화면 4개, 단계별 예제 2개, 안내형 연습(빈칸 채우기) 2개가 문제 앞에 나온다('개념 학습' 시트).",
    "개념 학습과 안내형 연습은 통과·정답 수에 넣지 않고 따로 기록한다. 0단원은 시간 제한이 없다.",
    "",
    "자동 점검(Claude, build/make_u0.py)",
    "정답을 계산으로 구해 다시 확인, 객관식 정답 보기 1개·보기 값 중복 없음, 단답형 정답은 기약분수, 앱 채점으로 168문항 정답·오답 처리 확인.",
    "",
    "검수 방법",
    "1. '문항' 시트에서 노란색 칸(검수 결과, 검수 메모)에 적어 주세요. 예) 확인 / 수정 필요",
    "2. 오답 보기는 학생이 자주 하는 실수(분모끼리 더하기, 끝자리 맞추기, 앞에서부터 계산 등)로 만들었습니다.",
    "3. 채점 방식 '수': 값이 같으면 정답(0.4와 2/5), 기약분수가 아니면 다시 입력하게 안내합니다.",
    "4. 고칠 내용은 build/make_u0.py(문항)와 build/make_u0_lessons.py(개념 학습)에 반영한 뒤 index.html을 다시 만듭니다.",
]:
    ws.append([line])
ws["A1"].font = Font(bold=True, size=14)
for c in ("A4", "A9", "A12"): ws[c].font = head
ws.column_dimensions["A"].width = 110

ws = wb.create_sheet("문항")
H = ["번호", "스테이지", "구분", "유형", "난이도", "개념 태그", "문제", "보기①", "보기②", "보기③", "보기④", "정답", "채점 방식", "힌트", "풀이", "검수 결과", "검수 메모"]
ws.append(H)
for r in Q:
    no, lv, tag, q, ch, ans, grade, hint, sol = r
    ch = (ch + [None] * 4)[:4]
    ws.append([no, int(no[1]), "유사A" if no.endswith("A") else "유사B" if no.endswith("B") else "원래", "객관식" if r[4] else "단답형", lv, tag, q, *ch, ans, grade or "보기 선택", hint, sol, *RV["items"][no]])
for c in ws[1]: c.font = head; c.fill = fill_h; c.border = thin
for row in ws.iter_rows(min_row=2):
    for c in row: c.alignment = wrap; c.border = thin
    row[15].fill = fill_y; row[16].fill = fill_y
for col, w in zip("ABCDEFGHIJKLMNOPQ", [9, 8, 7, 8, 7, 18, 40, 14, 14, 14, 14, 13, 10, 34, 48, 11, 28]):
    ws.column_dimensions[col].width = w
ws.freeze_panes = "B2"

ws = wb.create_sheet("개념 학습")
ws.append(["스테이지", "구분", "순서", "제목·문제", "내용", "시각 자료", "검수 결과", "검수 메모"])
for L in LS:
    for i, p in enumerate(L["pages"], 1):
        ws.append([L["stage"], "개념 화면", i, p["title"], p["text"] + ("\n[햄찌 팁] " + p["tip"] if p.get("tip") else ""), p.get("visual", {}).get("type", ""), *RV["lessons"][f"{L['stage']}-개념-{i}"]])
    for i, e in enumerate(L["examples"], 1):
        ws.append([L["stage"], "예제", i, e["problem"], "\n".join(f"{j}) {s}" for j, s in enumerate(e["steps"], 1)), "", *RV["lessons"][f"{L['stage']}-예제-{i}"]])
    for i, g in enumerate(L["guided"], 1):
        ws.append([L["stage"], "안내형 연습", i, g["prompt"], "\n".join(g["lines"]).replace("[[", "[").replace("]]", "]") + "\n[힌트] " + g["hint"], "빈칸=[ ] 안의 값", *RV["lessons"][f"{L['stage']}-연습-{i}"]])
for c in ws[1]: c.font = head; c.fill = fill_h
for row in ws.iter_rows(min_row=2):
    for c in row: c.alignment = wrap; c.border = thin
    row[6].fill = fill_y; row[7].fill = fill_y
for col, w in zip("ABCDEFGH", [8, 11, 6, 26, 70, 14, 11, 28]): ws.column_dimensions[col].width = w
ws.freeze_panes = "A2"

ws = wb.create_sheet("요약")
ws.append(["구분"] + [f"스테이지 {i}" for i in range(1, 8)] + ["합계"])
N = len(Q) + 1
rows = [("전체 문항", None), ("원래 문제", ('$C', '"원래"')), ("유사 문제", ('$C', '"유사*"')), ("객관식", ('$D', '"객관식"')), ("단답형", ('$D', '"단답형"')), ("난이도 하", ('$E', '"하"')), ("난이도 중", ('$E', '"중"'))]
for r, (name, cond) in enumerate(rows, 2):
    cells = []
    for s in range(1, 8):
        f = f"=COUNTIFS(문항!$B$2:$B${N},{s}" + (f",문항!{cond[0]}$2:{cond[0]}${N},{cond[1]}" if cond else "") + ")"
        cells.append(f)
    ws.append([name] + cells + [f"=SUM(B{r}:H{r})"])
ws.append([])
ws.append(["검수 수정", f'=COUNTIF(문항!$P$2:$P${N},"수정")', "검수 확인", f'=COUNTIF(문항!$P$2:$P${N},"확인")'])
ws.append([])
ws.append(["단원 정보", "0단원 수학 기초 체력 기르기"] + [None] * 7)
for i, s in enumerate(STAGES, 1): ws.append([f"{i}스테이지", s])
for c in ws[1]: c.font = head; c.fill = fill_h
ws.column_dimensions["A"].width = 18
for col in "BCDEFGHI": ws.column_dimensions[col].width = 13
out = os.path.join(os.path.dirname(HERE), "문항초안_0단원_수학기초체력.xlsx")
wb.save(out)
print("→", out)
