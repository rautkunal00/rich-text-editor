param([string]$Kind,[string]$Path,[int]$Index=1,[string]$Out)
# Copies content from a real application onto the Windows clipboard, then dumps the clipboard formats to $Out.
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$ErrorActionPreference='Stop'
function Dump($Out){
  Start-Sleep -Milliseconds 600
  $do=[System.Windows.Forms.Clipboard]::GetDataObject()
  $fmts=@($do.GetFormats($false))
  $o=@{formats=$fmts}
  foreach($f in 'HTML Format','Rich Text Format'){ if($do.GetDataPresent($f,$false)){ $v=$do.GetData($f,$false); if($v -is [System.IO.MemoryStream]){$v=[Text.Encoding]::UTF8.GetString($v.ToArray())}; $o[$f]=[string]$v } }
  if($do.GetDataPresent([System.Windows.Forms.DataFormats]::UnicodeText)){ $o['text']=[string]$do.GetData([System.Windows.Forms.DataFormats]::UnicodeText) }
  $o | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $Out
}
[System.Windows.Forms.Clipboard]::Clear()
switch($Kind){
 'word' {
   $w=$null; try{$w=[Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')}catch{ $w=New-Object -ComObject Word.Application }
   $w.Visible=$true; $w.DisplayAlerts=0
   $d=$null; foreach($x in $w.Documents){ if($x.FullName -eq $Path){$d=$x} }
   if(-not $d){ $d=$w.Documents.Open($Path,$false,$true) }
   $d.Activate(); $d.Content.Copy()
 }
 'excel' {
   $x=$null; try{$x=[Runtime.InteropServices.Marshal]::GetActiveObject('Excel.Application')}catch{ $x=New-Object -ComObject Excel.Application }
   $x.Visible=$true; $x.DisplayAlerts=$false
   $wb=$null; foreach($b in $x.Workbooks){ if($b.FullName -eq $Path){$wb=$b} }
   if(-not $wb){ $wb=$x.Workbooks.Open($Path,0,$true) }
   $ws=$wb.Worksheets.Item($Index); $ws.Activate(); $ws.UsedRange.Copy() | Out-Null
 }
 'ppt' {
   $p=$null; try{$p=[Runtime.InteropServices.Marshal]::GetActiveObject('PowerPoint.Application')}catch{ $p=New-Object -ComObject PowerPoint.Application }
   $pr=$null; foreach($b in $p.Presentations){ if($b.FullName -eq $Path){$pr=$b} }
   if(-not $pr){ $pr=$p.Presentations.Open($Path,-1,0,-1) }
   # Index = running number over shapes of all slides
   $n=0; $done=$false
   foreach($s in $pr.Slides){ foreach($sh in $s.Shapes){ $n++; if($n -eq $Index){ 
       try{ $p.ActiveWindow.View.GotoSlide($s.SlideIndex) }catch{}; if($sh.HasTextFrame -and $sh.TextFrame.HasText){ $sh.TextFrame.TextRange.Select(); Start-Sleep -Milliseconds 300; $p.ActiveWindow.Selection.TextRange.Copy() } else { $sh.Select(); $sh.Copy() }; Start-Sleep -Milliseconds 400
       "shape $n slide $($s.SlideIndex) name $($sh.Name) table=$($sh.HasTable)" ; $done=$true } } }
   if(-not $done){ Write-Output 'NOSHAPE'; exit 3 }
 }
 'outlook' {
   # Outlook has no profile on this machine: render the e-mail's HTML part in Word (Outlook's own editor engine) and copy from there.
   $eml=[IO.File]::ReadAllText($Path)
   $m1=[regex]::Match($eml,'(?s)Content-Type: text/html.*?base64\s+(.*?)--cp-boundary')
   $html=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($m1.Groups[1].Value -replace '\s','')))
   $tmp=Join-Path $env:TEMP ('cp-email-'+[guid]::NewGuid().ToString('N')+'.html'); [IO.File]::WriteAllText($tmp,$html,(New-Object Text.UTF8Encoding $true))
   $w=$null; try{$w=[Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')}catch{ $w=New-Object -ComObject Word.Application }
   $w.Visible=$true; $w.DisplayAlerts=0
   $d=$w.Documents.Open($tmp,$false,$true); $d.Activate(); $d.Content.Copy()
 }
 'text' { [System.Windows.Forms.Clipboard]::SetText([IO.File]::ReadAllText($Path,[Text.Encoding]::UTF8)) }
 'image' { $img=[System.Drawing.Image]::FromFile($Path); [System.Windows.Forms.Clipboard]::SetImage($img) }
}
Dump $Out
'''ok'''




