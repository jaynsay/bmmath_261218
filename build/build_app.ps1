# index.html 만들기: build 폴더의 앱 틀, 문항 데이터, 그림, 동영상을 한 파일로 합친다.
# 사용법: & .\build\build_app.ps1            (기본: 이 폴더의 파일로 ..\index.html 생성)
param(
    [string]$BuildDir = $PSScriptRoot,
    [string]$OutPath = (Join-Path (Split-Path $PSScriptRoot -Parent) 'index.html')
)
$ErrorActionPreference = 'Stop'
function Js([string]$s) { return (ConvertTo-Json $s) }
$lines = New-Object System.Collections.Generic.List[string]
$counts = @()
# 단원별 문항 파일: 0단원 questions_u0.json, 1단원 questions.json, 2~8단원 questions_u2.json … questions_u8.json (없는 단원은 '준비 중'으로 보인다)
foreach ($unit in 0..8) {
    $file = Join-Path $BuildDir $(if ($unit -eq 1) { 'questions.json' } else { "questions_u$unit.json" })
    if (-not (Test-Path -LiteralPath $file)) { continue }
    $items = ConvertFrom-Json (Get-Content -LiteralPath $file -Raw -Encoding UTF8)
    $counts += "${unit}단원 $($items.Count)"
    foreach ($it in $items) {
        $no, $lv, $tag, $q, $optsRaw, $ans, $grade, $hint, $sol = $it
        $opts = @($optsRaw | Where-Object { $_ -ne $null })
        $kind = if ($no -match 'A$') { '유사A' } elseif ($no -match 'B$') { '유사B' } else { '원래' }
        $typ = if ($opts.Count -gt 0) { '객관식' } else { '단답형' }
        if ($typ -eq '객관식') { $grade = '보기 선택' }
        $choices = '[' + (($opts | ForEach-Object { Js $_ }) -join ', ') + ']'
        $lines.Add("  { id: $(Js "$unit-$no"), unit: $unit, stage: $([int]$no.Substring(1,1)), kind: $(Js $kind), level: $(Js $lv), tag: $(Js $tag), type: $(Js $typ),`n    question: $(Js $q),`n    choices: $choices, answer: $(Js $ans), grading: $(Js $grade),`n    hint: $(Js $hint),`n    solution: $(Js $sol) }")
    }
}
$items = $lines
$data = "[`n" + ($lines -join ",`n") + "`n]"
function DataUri([string]$file, [string]$mime) { return "data:$mime;base64," + [Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $BuildDir $file))) }
$media = [ordered]@{
    '__HAMSTER_IMG__' = DataUri 'hamster.jpg' 'image/jpeg'   # 쳇바퀴 안의 햄찌 (준비, 동영상 첫 장면)
    '__START_IMG__'   = DataUri 'start.jpg'   'image/jpeg'   # 시작 화면: 서 있는 햄찌
    '__REST_IMG__'    = DataUri 'rest.jpg'    'image/jpeg'   # 틀렸거나 시간이 지나 쉬는 햄찌
    '__HUNT_IMG__'    = DataUri 'hunt.jpg'    'image/jpeg'   # 해바라기씨를 찾는 햄찌
    '__RUN_VIDEO__'   = DataUri 'run.mp4'     'video/mp4'    # 쳇바퀴를 달리는 햄찌
    '__BGM__'         = DataUri 'bgm.mp3'     'audio/mpeg'   # 배경음악 (Calculated_Sprints.mp3)
    '__FAVICON__'     = DataUri 'favicon.png' 'image/png'    # 파비콘 64×64 (파비콘.png를 줄임)
    '__TOUCH_ICON__'  = DataUri 'touch_icon.png' 'image/png' # 태블릿 홈 화면 아이콘 180×180
}
$html = [IO.File]::ReadAllText((Join-Path $BuildDir 'app_template.html'), [Text.Encoding]::UTF8)
$html = $html.Replace('__QUESTION_DATA__', $data)
# 0단원 개념 학습(개념 화면·예제·안내형 연습): make_u0_lessons.py가 만든 JSON을 그대로 넣는다
$lessons = [IO.File]::ReadAllText((Join-Path $BuildDir 'lessons_u0.json'), [Text.Encoding]::UTF8).TrimStart([char]0xFEFF).TrimEnd()
$html = $html.Replace('__LESSON_DATA__', $lessons)
foreach ($k in $media.Keys) { $html = $html.Replace($k, $media[$k]) }
if ($html -match '__[A-Z_]+__') { throw "채우지 못한 자리: $($Matches[0])" }
[IO.File]::WriteAllText($OutPath, $html, (New-Object Text.UTF8Encoding $false))
"문항 $($items.Count)개 ($($counts -join ', ')), $([math]::Round((Get-Item $OutPath).Length / 1KB)) KB → $OutPath"
