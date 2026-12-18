param([string]$JsonPath, [string]$OutPath,
    [string]$Title = '수학 탐험대 문항 초안 (검수용)',
    [int]$TopCount = 2,
    [string]$TopNote = '난이도: 하 / 중 / 최상. 최상은 원래 문제 2개(S2-08, S3-08)와 그 유사 문제뿐이며 빨간 글씨로 표시했습니다.',
    [string]$GradeNote = '채점 방식: 보기 선택 / 수 / 소인수분해식(곱하는 순서, 지수 1 표기와 상관없이 정답) / 수 또는 식(둘 다 정답)',
    [string]$NotationNote = '거듭제곱 표기: 시트에는 2³처럼 위 첨자로 적었고, 앱 키패드에서는 2 ^ 3으로 입력합니다.')
$ErrorActionPreference = 'Stop'
$raw = Get-Content -LiteralPath $JsonPath -Raw -Encoding UTF8
$items = ConvertFrom-Json $raw

# ───── 점검 ─────
$sup = @{ [char]'⁰'=0; [char]'¹'=1; [char]'²'=2; [char]'³'=3; [char]'⁴'=4; [char]'⁵'=5; [char]'⁶'=6; [char]'⁷'=7; [char]'⁸'=8; [char]'⁹'=9 }
function Test-Prime([int]$n) { if ($n -lt 2) { return $false }; for ($d = 2; $d * $d -le $n; $d++) { if ($n % $d -eq 0) { return $false } }; return $true }
function Get-ExprValue([string]$expr) {
    $v = 1; $allPrime = $true
    foreach ($part in $expr.Split('×')) {
        if ($part -notmatch '^(\d+)([⁰¹²³⁴⁵⁶⁷⁸⁹]*)$') { throw "식 형식 오류: $expr" }
        $b = [int]$Matches[1]; $e = 0
        if ($Matches[2]) { foreach ($ch in $Matches[2].ToCharArray()) { $e = $e * 10 + $sup[$ch] } } else { $e = 1 }
        $v *= [math]::Pow($b, $e); if (-not (Test-Prime $b)) { $allPrime = $false }
    }
    return @{ Value = [int64]$v; AllPrime = $allPrime }
}

$errs = New-Object System.Collections.Generic.List[string]
$rows = @()
foreach ($it in $items) {
    $no, $lv, $tag, $q, $optsRaw, $ans, $grade, $hint, $sol = $it
    $opts = @($optsRaw | Where-Object { $_ -ne $null })
    $kind = if ($no -match 'A$') { '유사A' } elseif ($no -match 'B$') { '유사B' } else { '원래' }
    $typ = if ($opts.Count -gt 0) { '객관식' } else { '단답형' }
    if ($typ -eq '객관식') {
        $grade = '보기 선택'
        if ($opts.Count -ne 4 -or @($opts | Where-Object { $_ -ceq $ans }).Count -ne 1) { $errs.Add("$no 보기/정답 불일치") }
    }
    if ($grade -eq '소인수분해식') {
        $r = Get-ExprValue $ans
        if (-not $r.AllPrime) { $errs.Add("$no 밑이 소수 아님") }
        if ($q -match '^([\d×]+)[을를]') {
            $p = 1; foreach ($x in $Matches[1].Split('×')) { $p *= [int]$x }
            if ($p -ne $r.Value) { $errs.Add("$no 값 불일치 $p / $($r.Value)") }
        }
    }
    if ($grade -eq '수 또는 식') {
        if ($ans -notmatch '^(\d+) \(=(.+)\)$') { $errs.Add("$no 수/식 형식") } else {
            $n = [int]$Matches[1]; $r = Get-ExprValue $Matches[2]
            if ($n -ne $r.Value -or -not $r.AllPrime) { $errs.Add("$no 수/식 불일치") }
        }
    }
    if ($grade -eq '수' -and $ans -notmatch '^−?\d+(\.\d+)?(/\d+)?$') { $errs.Add("$no 숫자 답 형식") }
    $lines = ($sol -split "`n").Count
    if ($lines -lt 2 -or $lines -gt 4) { $errs.Add("$no 풀이 줄 수 $lines") }
    $o = @($opts + @('', '', '', ''))[0..3]
    $rows += ,@($no, [int]$no.Substring(1, 1), $kind, $typ, $lv, $tag, $q, $o[0], $o[1], $o[2], $o[3], $ans, $grade, $hint, $sol, '', '')
}
if ($rows.Count -ne 72) { $errs.Add("문항 수 $($rows.Count)") }
$top = @($rows | Where-Object { $_[2] -eq '원래' -and $_[4] -eq '최상' }).Count
if ($top -ne $TopCount) { $errs.Add("최상 원래 문제 $top 개") }
foreach ($st in 1..3) { $c = @($rows | Where-Object { $_[1] -eq $st -and $_[2] -eq '원래' }).Count; if ($c -ne 8) { $errs.Add("스테이지 $st 원래 문제 $c 개") } }
if ($errs.Count) { $errs | ForEach-Object { Write-Output $_ }; exit 1 }
Write-Output "점검 통과: $($rows.Count)문항"

# ───── 엑셀 ─────
function RGB2([int]$r, [int]$g, [int]$b) { return $r + $g * 256 + $b * 65536 }
$FONT = '맑은 고딕'
$xl = New-Object -ComObject Excel.Application
$xl.Visible = $false; $xl.DisplayAlerts = $false
try {
    $wb = $xl.Workbooks.Add()
    while ($wb.Worksheets.Count -lt 3) { [void]$wb.Worksheets.Add([Type]::Missing, $wb.Worksheets.Item($wb.Worksheets.Count)) }
    $g = $wb.Worksheets.Item(1); $g.Name = '안내'
    $ws = $wb.Worksheets.Item(2); $ws.Name = '문항'
    $s = $wb.Worksheets.Item(3); $s.Name = '요약'
    foreach ($sh in @($g, $ws, $s)) { $sh.Cells.Font.Name = $FONT; $sh.Cells.Font.Size = 10 }

    # 안내
    $guide = @(
        @($Title, 1),
        @('작성: Claude 초안 · 2026-12-18 · 총 72문항 (원래 24 + 유사A 24 + 유사B 24)', 0),
        @('', 0),
        @('검수 방법', 1),
        @('1. ''문항'' 시트에서 노란색 칸(검수 결과, 검수 메모)을 채워 주세요. 문제·풀이 칸을 직접 고쳐도 됩니다.', 0),
        @('2. 검수 결과는 목록에서 고릅니다: 통과 / 수정 필요 / 삭제', 0),
        @('3. 수정이 필요하면 검수 메모에 고칠 내용을 적어 주세요. 예) 풀이 2줄째를 교과서 표현으로 바꿔 주세요.', 0),
        @('4. ''요약'' 시트에 검수 진행 상황이 자동으로 집계됩니다.', 0),
        @('', 0),
        @('칸 설명', 1),
        @('번호: S1-01은 원래 문제, S1-01A·S1-01B는 그 문제의 유사 문제입니다. 원래 문제 번호는 굵게 표시했습니다.', 0),
        @($TopNote, 0),
        @('정답: 객관식은 맞는 보기의 내용을 적었습니다. 앱에서는 보기 순서를 섞어서 보여줍니다.', 0),
        @($GradeNote, 0),
        @($NotationNote, 0),
        @('', 0),
        @('검수 기준 (PRD 7장)', 1),
        @('· 정답과 풀이가 정확한가    · 객관식 정답이 하나뿐인가', 0),
        @('· 교과서의 용어와 표현에 맞는가    · 유사 문제가 같은 개념과 난이도인가', 0)
    )
    for ($i = 0; $i -lt $guide.Count; $i++) {
        $c = $g.Cells.Item($i + 1, 1); $c.Value2 = $guide[$i][0]; $c.Font.Size = 11
        if ($guide[$i][1]) { $c.Font.Bold = $true }
    }
    $g.Cells.Item(1, 1).Font.Size = 14
    $g.Columns.Item(1).ColumnWidth = 110

    # 문항
    $heads = @('번호','스테이지','구분','유형','난이도','개념 태그','문제','보기①','보기②','보기③','보기④','정답','채점 방식','힌트','풀이','검수 결과','검수 메모')
    $widths = @(9,8,7,8,7,16,40,14,14,14,14,14,13,34,48,11,28)
    $nR = $rows.Count + 1; $nC = $heads.Count
    $arr = New-Object 'object[,]' $nR, $nC
    for ($j = 0; $j -lt $nC; $j++) { $arr[0, $j] = $heads[$j] }
    for ($i = 0; $i -lt $rows.Count; $i++) { for ($j = 0; $j -lt $nC; $j++) {
        $v = $rows[$i][$j]; if ($v -is [string] -and $v -eq '') { $v = $null }
        $arr[($i + 1), $j] = $v } }
    $all = $ws.Range($ws.Cells.Item(1, 1), $ws.Cells.Item($nR, $nC))
    for ($i = 0; $i -lt $nR; $i++) { for ($j = 0; $j -lt $nC; $j++) {
        $v = $arr[$i, $j]; if ($null -eq $v) { continue }
        try { $ws.Cells.Item($i + 1, $j + 1).Formula = [string]$v } catch { throw "셀 ($($i+1),$($j+1)) 쓰기 실패: [$v] $_" } } }
    $all.WrapText = $true; $all.VerticalAlignment = -4160  # top
    $all.Borders.LineStyle = 1; $all.Borders.Color = (RGB2 191 191 191)
    for ($j = 1; $j -le $nC; $j++) { $ws.Columns.Item($j).ColumnWidth = $widths[$j - 1] }
    foreach ($col in @('A','B','C','D','E','M','P')) { $ws.Range("${col}1:${col}$nR").HorizontalAlignment = -4108 }
    $hdr = $ws.Range("A1:O1"); $hdr.Interior.Color = (RGB2 31 78 120); $hdr.Font.Color = (RGB2 255 255 255); $hdr.Font.Bold = $true
    $hdr2 = $ws.Range("P1:Q1"); $hdr2.Interior.Color = (RGB2 191 143 0); $hdr2.Font.Color = (RGB2 255 255 255); $hdr2.Font.Bold = $true
    $ws.Range("A1:Q1").HorizontalAlignment = -4108; $ws.Range("A1:Q1").VerticalAlignment = -4108
    $stageColor = @{ 1 = (RGB2 234 243 251); 2 = (RGB2 238 247 234); 3 = (RGB2 251 240 230) }
    for ($i = 0; $i -lt $rows.Count; $i++) {
        $r = $i + 2
        $ws.Range("A${r}:O$r").Interior.Color = $stageColor[$rows[$i][1]]
        if ($rows[$i][2] -eq '원래') { $ws.Cells.Item($r, 1).Font.Bold = $true }
        if ($rows[$i][4] -eq '최상') { $e = $ws.Cells.Item($r, 5); $e.Font.Color = (RGB2 192 0 0); $e.Font.Bold = $true }
    }
    $ws.Range("P2:Q$nR").Interior.Color = (RGB2 255 242 204)
    $dv = $ws.Range("P2:P$nR").Validation; $dv.Delete()
    [void]$dv.Add(3, 1, 1, '통과,수정 필요,삭제')
    $fc = $ws.Range("P2:P$nR").FormatConditions
    $c1 = $fc.Add(2, [Type]::Missing, '=$P2="통과"'); $c1.Interior.Color = (RGB2 198 239 206)
    $c2 = $fc.Add(2, [Type]::Missing, '=$P2="수정 필요"'); $c2.Interior.Color = (RGB2 255 199 206)
    $c3 = $fc.Add(2, [Type]::Missing, '=$P2="삭제"'); $c3.Interior.Color = (RGB2 217 217 217)
    [void]$ws.Range("A1:Q$nR").AutoFilter()
    $ws.Activate(); $xl.ActiveWindow.SplitRow = 1; $xl.ActiveWindow.SplitColumn = 1; $xl.ActiveWindow.FreezePanes = $true

    # 요약
    $RangeOf = { param($col) "문항!`$${col}`$2:`$${col}`$$nR" }
    $labels = @(
        @('전체 문항', ''),
        @('원래 문제', ",$(& $RangeOf 'C'),""원래"""),
        @('유사 문제', ",$(& $RangeOf 'C'),""유사*"""),
        @('객관식', ",$(& $RangeOf 'D'),""객관식"""),
        @('단답형', ",$(& $RangeOf 'D'),""단답형"""),
        @('난이도 하', ",$(& $RangeOf 'E'),""하"""),
        @('난이도 중', ",$(& $RangeOf 'E'),""중"""),
        @('난이도 최상', ",$(& $RangeOf 'E'),""최상"""),
        @('검수: 통과', ",$(& $RangeOf 'P'),""통과"""),
        @('검수: 수정 필요', ",$(& $RangeOf 'P'),""수정 필요"""),
        @('검수: 삭제', ",$(& $RangeOf 'P'),""삭제"""),
        @('검수: 미완료', ",$(& $RangeOf 'P'),""""")
    )
    $sh = @('구분','스테이지 1','스테이지 2','스테이지 3','합계')
    for ($j = 0; $j -lt 5; $j++) { $s.Cells.Item(1, $j + 1).Value2 = $sh[$j] }
    for ($i = 0; $i -lt $labels.Count; $i++) {
        $r = $i + 2
        $s.Cells.Item($r, 1).Value2 = $labels[$i][0]
        for ($st = 1; $st -le 3; $st++) { $s.Cells.Item($r, $st + 1).Formula = "=COUNTIFS($(& $RangeOf 'B'),$st$($labels[$i][1]))" }
        $s.Cells.Item($r, 5).Formula = "=SUM(B${r}:D$r)"
    }
    $last = $labels.Count + 1
    $tbl = $s.Range("A1:E$last"); $tbl.Borders.LineStyle = 1; $tbl.Borders.Color = (RGB2 191 191 191)
    $s.Range("B1:E$last").HorizontalAlignment = -4108
    $sh1 = $s.Range("A1:E1"); $sh1.Interior.Color = (RGB2 31 78 120); $sh1.Font.Color = (RGB2 255 255 255); $sh1.Font.Bold = $true
    $s.Range("A2:A$last").Font.Bold = $true; $s.Range("E2:E$last").Font.Bold = $true
    $pr = $last + 2
    $s.Cells.Item($pr, 1).Value2 = '검수 진행률'; $s.Cells.Item($pr, 1).Font.Bold = $true
    $s.Cells.Item($pr, 2).Formula = "=1-E$last/E2"; $s.Cells.Item($pr, 2).NumberFormat = '0%'; $s.Cells.Item($pr, 2).Font.Bold = $true
    $s.Columns.Item(1).ColumnWidth = 18; foreach ($j in 2..5) { $s.Columns.Item($j).ColumnWidth = 12 }

    $xl.Calculate()
    $out = @()
    for ($r = 1; $r -le $pr; $r++) { $out += (1..5 | ForEach-Object { $s.Cells.Item($r, $_).Text }) -join ' | ' }
    Write-Output '--- 요약 시트 ---'; $out | ForEach-Object { Write-Output $_ }
    $errCells = 0
    foreach ($r in 2..$last) { foreach ($j in 2..5) { if ($s.Cells.Item($r, $j).Text -like '#*') { $errCells++ } } }
    Write-Output "수식 오류 셀: $errCells"

    $ws.Activate(); $ws.Range('A1').Select() | Out-Null
    if (Test-Path -LiteralPath $OutPath) { Remove-Item -LiteralPath $OutPath -Force }
    $wb.SaveAs($OutPath, 51)
    $wb.Close($false)
    Write-Output "저장: $OutPath"
} finally {
    $xl.Quit()
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl)
    [GC]::Collect(); [GC]::WaitForPendingFinalizers()
}
