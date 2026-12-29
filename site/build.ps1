# Fills the site templates with site.json and writes the result to build/site.
# Usage: ./site/build.ps1   (Windows PowerShell 5.1 or pwsh; also run by deploy-site.yml)
# Keep this file ASCII: Windows PowerShell 5.1 misreads UTF-8 without a BOM.
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

$config = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'site.json'), $utf8) | ConvertFrom-Json
if (-not $config.operator) { throw 'site.json: operator is empty' }
if ($config.date -isnot [string]) { $config.date = $config.date.ToString('yyyy-MM-dd') }
if ($config.date -notmatch '^\d{4}-\d{2}-\d{2}$') { throw 'site.json: date must be YYYY-MM-DD' }
if ($config.base -notmatch '^(/[A-Za-z0-9._-]+)*$') { throw 'site.json: base must be empty or like /name' }
if ($config.issues -notmatch '^https://') { throw 'site.json: issues must be an https address' }
$hasEmail = [bool]$config.email
if ($hasEmail -and $config.email -notmatch '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$') {
    throw 'site.json: email is not valid'
}
if (-not $config.draft -and -not $hasEmail) { throw 'site.json: final documents need an email' }

$source = Join-Path $PSScriptRoot 'public'
$out = Join-Path (Join-Path (Split-Path $PSScriptRoot -Parent) 'build') 'site'
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item (Join-Path $source '*') $out -Recurse

$operator = [System.Security.SecurityElement]::Escape($config.operator)
$contact = if ($hasEmail) {
    '<a href="mailto:' + $config.email + '">' + $config.email + '</a>'
} else {
    # "GitHub" + Korean for "inquiry", as entities to keep this file ASCII.
    '<a href="' + $config.issues + '">GitHub&#50640;&#49436; &#47928;&#51032;&#54616;&#44592;</a>'
}
# GitHub Pages cannot send headers, so the policy is a meta tag.
$csp = '<meta http-equiv="Content-Security-Policy" content="default-src ''none''; style-src ''self''; ' +
    'img-src ''self''; base-uri ''none''; form-action ''none''">' + "`n" +
    '<meta name="referrer" content="no-referrer">'
# The operator page runs one script of its own and calls the app server.
$adminCsp = $csp.Replace("default-src 'none'; ", "default-src 'none'; script-src 'self'; " +
    "connect-src https://azcqveebyvkprggiwexp.supabase.co; ")
# head-script.html (Travelpayouts) goes into every page except the operator page, where
# a third-party script could read the password. The inline loader is allowed by its hash
# (browsers hash it with LF line ends), so any other inline script is blocked.
$headScript = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'head-script.html'), $utf8).Replace("`r`n", "`n")
$inline = [regex]::Matches($headScript, '(?s)<script[^>]*>(.*?)</script>')
if ($inline.Count -ne 1) { throw 'head-script.html: expected exactly one script' }
$sha = [System.Security.Cryptography.SHA256]::Create()
$hash = [Convert]::ToBase64String($sha.ComputeHash($utf8.GetBytes($inline[0].Groups[1].Value)))
$publicCsp = $csp.Replace("default-src 'none'; ", "default-src 'none'; " +
    "script-src 'sha256-$hash' https://tpembars.com; connect-src https://tpembars.com; ")
$flags = @{ email = $hasEmail; draft = [bool]$config.draft }

foreach ($file in Get-ChildItem $out -Filter *.html -Recurse) {
    $text = [IO.File]::ReadAllText($file.FullName, $utf8)
    foreach ($name in $flags.Keys) {
        # <!-- if:name --> A <!-- else --> B <!-- end -->
        $keep = if ($flags[$name]) { '$1' } else { '$2' }
        $text = [regex]::Replace($text,
            "(?s)<!-- if:$name -->(.*?)<!-- else -->(.*?)<!-- end -->", $keep)
    }
    $isAdmin = $file.Directory.Name -eq 'admin'
    $policy = if ($isAdmin) { $adminCsp } else { $publicCsp }
    if (-not $isAdmin) { $text = $text.Replace('</head>', "$headScript</head>") }
    $text = $text.Replace('<meta charset="utf-8">', "<meta charset=`"utf-8`">`n$policy")
    $text = $text.Replace('{{EMAIL}}', $config.email).Replace('{{CONTACT}}', $contact)
    $text = $text.Replace('{{OPERATOR}}', $operator).Replace('{{DATE}}', $config.date)
    $text = $text.Replace('{{BASE}}', $config.base)
    if ($text -match '\{\{|<!-- (if|else|end)') { throw "Unfilled template in $($file.Name)" }
    [IO.File]::WriteAllText($file.FullName, $text, $utf8)
}

# Every internal link must point to a file.
foreach ($file in Get-ChildItem $out -Filter *.html -Recurse) {
    $text = [IO.File]::ReadAllText($file.FullName, $utf8)
    foreach ($m in [regex]::Matches($text, '(?:href|src)="(/[^"#?]*)')) {
        $path = $m.Groups[1].Value
        if (-not $path.StartsWith($config.base + '/')) { throw "$($file.Name): $path is outside the site" }
        $target = Join-Path $out $path.Substring($config.base.Length + 1)
        if ($path.EndsWith('/')) { $target = Join-Path $target 'index.html' }
        if (-not (Test-Path $target -PathType Leaf) -and -not (Test-Path "$target.html")) {
            throw "$($file.Name): broken link $path"
        }
    }
}
Write-Output "Created $out"
