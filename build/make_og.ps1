# 오픈그래프(링크 미리보기) 이미지 1200×630을 만든다.
# 시작 화면 그림(손글씨 "햄찌 키우기" 제목이 들어 있음)을 꽉 채우고, 아래에 앱 소개 한 줄을 얹는다.
# 실행: & "C:\project\bmmath_261218\build\make_og.ps1"  → 프로젝트 폴더의 og-image.jpg
param(
  [string]$Src = (Join-Path (Split-Path $PSScriptRoot) 'Hamster_standing_up_inside_tube_90810389.png'),
  [string]$Out = (Join-Path (Split-Path $PSScriptRoot) 'og-image.jpg'),
  [string]$Line = '중1 수학 1~8단원 복습 · 정답을 맞히면 햄찌가 달려요!'
)
Add-Type -AssemblyName System.Drawing
$W = 1200; $H = 630
$img = [Drawing.Image]::FromFile($Src)
$bmp = New-Object Drawing.Bitmap $W, $H
$g = [Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'; $g.PixelOffsetMode = 'HighQuality'

# 1) 그림을 가로 1200에 맞춰 꽉 채운다(1344×756 → 1200×675). 넘치는 45px은 아래쪽에서 잘라 제목을 살린다.
$scale = $W / $img.Width; $dh = [int]($img.Height * $scale)
$g.DrawImage($img, 0, 0, $W, $dh)

# 2) 아래쪽에 소개 한 줄을 둥근 띠로 얹는다.
$font = New-Object Drawing.Font 'NanumGothicExtraBold', 30, ([Drawing.FontStyle]::Regular), ([Drawing.GraphicsUnit]::Pixel)
$size = $g.MeasureString($Line, $font)
$pw = [int]$size.Width + 56; $ph = 62
$px = [int](($W - $pw) / 2); $py = $H - $ph - 22
$path = New-Object Drawing.Drawing2D.GraphicsPath
$r = $ph
$path.AddArc($px, $py, $r, $r, 90, 180); $path.AddArc($px + $pw - $r, $py, $r, $r, 270, 180); $path.CloseFigure()
$g.FillPath((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(235, 255, 251, 243))), $path)
$g.DrawPath((New-Object Drawing.Pen ([Drawing.Color]::FromArgb(255, 226, 150, 90)), 3), $path)
$fmt = New-Object Drawing.StringFormat; $fmt.Alignment = 'Center'; $fmt.LineAlignment = 'Center'
$g.DrawString($Line, $font, (New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(255, 92, 58, 30))), (New-Object Drawing.RectangleF $px, ($py + 2), $pw, $ph), $fmt)

$enc = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object Drawing.Imaging.EncoderParameters 1; $ep.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), 88L
$bmp.Save($Out, $enc, $ep)
$g.Dispose(); $bmp.Dispose(); $img.Dispose()
"$Out  ($W×$H, $([math]::Round((Get-Item $Out).Length / 1KB)) KB)"
