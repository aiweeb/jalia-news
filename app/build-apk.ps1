# Builds the jalia-news APK for the emulator (x86_64), installs it and opens the app.
# For a real phone: .\build-apk.ps1 -Arch arm64-v8a -NoInstall
param([string]$Arch = 'x86_64', [switch]$NoInstall)
$ErrorActionPreference = 'Stop'
$app = $PSScriptRoot
$android = Join-Path (Split-Path (Split-Path $app -Parent) -Parent) 'android'
$jdk = Get-ChildItem (Join-Path $android 'jdk') -Directory | Select-Object -First 1
if (-not $jdk) { throw 'JDK 17 was not found in the shared android/jdk folder.' }

$env:JAVA_HOME = $jdk.FullName
$env:ANDROID_HOME = Join-Path $android 'android-sdk'
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:ANDROID_AVD_HOME = Join-Path $android 'avd'
$env:NODE_ENV = 'production'

# android/ is generated from app.json and is not kept in git: create it again only when the settings changed.
$native = Join-Path $app 'android'
$gradlew = Join-Path $native 'gradlew.bat'
$settings = Get-Item (Join-Path $app 'app.json'), (Join-Path $app 'package.json')
$newest = ($settings | Sort-Object LastWriteTime | Select-Object -Last 1).LastWriteTime
if (-not (Test-Path $gradlew) -or (Get-Item $gradlew).LastWriteTime -lt $newest) {
    # A running Gradle keeps the folder locked, and Expo deletes it before creating it.
    if (Test-Path $gradlew) { & $gradlew -p $native --stop }
    Push-Location $app
    try {
        & npx.cmd expo prebuild --platform android --no-install
        if ($LASTEXITCODE -ne 0) { throw 'Generating the Android project failed.' }
    } finally { Pop-Location }
}

$gradleArgs = @('-p', (Join-Path $app 'android'), 'app:assembleRelease',
    '-I', (Join-Path $app 'scripts/windows-long-paths.init.gradle'),
    "-PreactNativeArchitectures=$Arch", '--max-workers=4',
    # Smaller APK: compress the native libraries and drop unused resources (35 MB -> 17 MB).
    '-Pexpo.useLegacyPackaging=true', '-Pandroid.enableShrinkResourcesInReleaseBuilds=true')
& (Join-Path $app 'android/gradlew.bat') @gradleArgs
if ($LASTEXITCODE -ne 0) { throw 'The build failed.' }

$apk = Join-Path $app "jalia-news-$Arch.apk"
Copy-Item (Join-Path $app 'android/app/build/outputs/apk/release/app-release.apk') $apk -Force
Write-Host "APK: $apk"
if ($NoInstall) { return }

$adb = Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
if (-not ((& $adb devices) -match '^emulator-\d+')) {
    Start-Process (Join-Path $env:ANDROID_HOME 'emulator/emulator.exe') -ArgumentList '-avd', 'qataa'
}
Write-Host 'Waiting for Android to boot...'
$deadline = (Get-Date).AddMinutes(8)
# adb writes to stderr while the device is not up yet; that must not stop the script.
$ErrorActionPreference = 'Continue'
do {
    Start-Sleep -Seconds 3
    $booted = "$(& $adb -e shell getprop sys.boot_completed 2>$null)".Trim()
    if ((Get-Date) -gt $deadline) { throw 'The emulator did not finish booting within 8 minutes.' }
} until ($booted -eq '1')
$ErrorActionPreference = 'Stop'

& $adb -e install -r $apk
if ($LASTEXITCODE -ne 0) { throw 'Installing the APK failed.' }
& $adb -e shell am start -n com.said.jalianews/.MainActivity
