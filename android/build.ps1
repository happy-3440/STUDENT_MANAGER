param(
    [Parameter(Mandatory)][string]$Jdk,
    [Parameter(Mandatory)][string]$BuildTools,
    [Parameter(Mandatory)][string]$AndroidJar,
    [string]$SigningDirectory
)
$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot
$site = Join-Path $project 'hosted/site'
$dest = Join-Path $project 'Student Manager.apk'
$stage = Join-Path ([IO.Path]::GetTempPath()) ('student-manager-apk-' + [guid]::NewGuid())
$res = Join-Path $stage 'res/drawable-nodpi'
$assets = Join-Path $stage 'assets'
$classes = Join-Path $stage 'classes'
$dex = Join-Path $stage 'dex'
New-Item -ItemType Directory -Path $res,(Join-Path $assets 'skill-orbit'),$classes,$dex | Out-Null
function RunTool([string]$bin, [array]$arguments) {
    & $bin @arguments
    if ($LASTEXITCODE -ne 0) { throw "$([IO.Path]::GetFileName($bin)) failed with exit code $LASTEXITCODE" }
}
function ReplaceMarkup([string]$body, [string]$old, [string]$new) {
    if (!$body.Contains($old)) { throw "Missing Android integration point: $old" }
    return $body.Replace($old,$new)
}

Copy-Item -LiteralPath (Join-Path $site 'icon-512.png') -Destination (Join-Path $res 'student_manager.png')
foreach ($name in 'index.html','student.css','student.js','manifest.webmanifest','icon-192.png','icon-512.png','icon-512-maskable.png') {
    Copy-Item -LiteralPath (Join-Path $site $name) -Destination $assets
}
foreach ($name in 'index.html','start.js','curriculum.js','curriculum.css','phone.css','journey.html','journey.js','journey.css') {
    Copy-Item -LiteralPath (Join-Path $site "skill-orbit/$name") -Destination (Join-Path $assets 'skill-orbit')
}

# Add native connection controls to the bundled copy only. Keep the WebView free of server credentials.
$index = Join-Path $assets 'index.html'
$html = [IO.File]::ReadAllText($index)
$html = ReplaceMarkup $html '<button class="lnk" id="aguest"' '<a class="action" href="/connect" style="display:flex;justify-content:center;margin-top:10px">Use connected workspace</a><button class="lnk" id="aguest"'
$html = ReplaceMarkup $html '<a class="action" id="ghLogin"' '<a class="action" href="/connect">Connect for GitHub</a><a class="action" id="ghLogin"'
$html = ReplaceMarkup $html '<div id="aiStarters"' '<a class="action" href="/connect?to=ai" style="margin:8px 0">Open connected assistant</a><div id="aiStarters"'
[IO.File]::WriteAllText($index,$html)
$scriptFile = Join-Path $assets 'student.js'
$js = [IO.File]::ReadAllText($scriptFile)
$js = ReplaceMarkup $js 'Set up GitHub OAuth on the server to enable sign-in.' 'Open your connected workspace to sign in with GitHub.'
$js = ReplaceMarkup $js 'To enable AI, set OPENAI_API_KEY and restart the local server.' 'Use the connected assistant with your configured Student Manager server.'
[IO.File]::WriteAllText($scriptFile,$js)

$aapt = Join-Path $BuildTools 'aapt2.exe'
$java = Join-Path $Jdk 'bin/java.exe'
$compiled = Join-Path $stage 'res.zip'
$unsigned = Join-Path $stage 'unsigned.apk'
$aligned = Join-Path $stage 'aligned.apk'
$signed = Join-Path $stage 'signed.apk'
RunTool $aapt @('compile','--dir',(Join-Path $stage 'res'),'-o',$compiled)
RunTool $aapt @('link','-o',$unsigned,'-I',$AndroidJar,'--manifest',(Join-Path $PSScriptRoot 'AndroidManifest.xml'),'-A',$assets,$compiled)
RunTool (Join-Path $Jdk 'bin/javac.exe') @('-encoding','UTF-8','-source','8','-target','8','-classpath',$AndroidJar,'-d',$classes,(Join-Path $PSScriptRoot 'StudentActivity.java'))
$classFiles = @(Get-ChildItem -LiteralPath $classes -Recurse -Filter '*.class' | ForEach-Object FullName)
RunTool $java (@('-cp',(Join-Path $BuildTools 'lib/d8.jar'),'com.android.tools.r8.D8','--release','--min-api','24','--lib',$AndroidJar,'--output',$dex) + $classFiles)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::Open($unsigned,[IO.Compression.ZipArchiveMode]::Update)
try { [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $dex 'classes.dex'),'classes.dex') | Out-Null }
finally { $archive.Dispose() }
RunTool (Join-Path $BuildTools 'zipalign.exe') @('-f','4',$unsigned,$aligned)

# Retain the update identity, protected by the current Windows account.
$signing = if ($SigningDirectory) { (Resolve-Path -LiteralPath $SigningDirectory).Path } else { Join-Path $PSScriptRoot '.signing' }
[IO.Directory]::CreateDirectory($signing) | Out-Null
$store = Join-Path $signing 'student-manager.p12'
$protected = Join-Path $signing 'password.dpapi'
if ((Test-Path $store) -ne (Test-Path $protected)) { throw 'Restore both Android signing files before rebuilding.' }
if (!(Test-Path $protected)) {
    $random = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Fill($random)
    $pw = ConvertTo-SecureString ([Convert]::ToBase64String($random)) -AsPlainText -Force
    $pw | ConvertFrom-SecureString | Set-Content -LiteralPath $protected
} else { $pw = Get-Content -LiteralPath $protected -Raw | ForEach-Object { ConvertTo-SecureString $_.Trim() } }
$env:STUDENT_APK_SIGNING_PASS = [Net.NetworkCredential]::new('', $pw).Password
try {
    if (!(Test-Path $store)) {
        RunTool (Join-Path $Jdk 'bin/keytool.exe') @('-genkeypair','-storetype','PKCS12','-keystore',$store,'-storepass:env','STUDENT_APK_SIGNING_PASS','-alias','student-manager','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Student Manager')
    }
    $signer = Join-Path $BuildTools 'lib/apksigner.jar'
    RunTool $java @('-jar',$signer,'sign','--ks',$store,'--ks-key-alias','student-manager','--ks-pass','env:STUDENT_APK_SIGNING_PASS','--v4-signing-enabled','false','--out',$signed,$aligned)
    RunTool $java @('-jar',$signer,'verify','--verbose','--print-certs',$signed)
    RunTool (Join-Path $BuildTools 'zipalign.exe') @('-c','4',$signed)
    Copy-Item -LiteralPath $signed -Destination $dest -Force
    Write-Output "Verified APK: $dest"
} finally { Remove-Item Env:STUDENT_APK_SIGNING_PASS -ErrorAction SilentlyContinue }

