$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $npm = Get-Command npm.cmd -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $npm) {
        $env:Path = (Join-Path $env:ProgramFiles 'nodejs') + ';' + $env:Path
        $npm = Get-Command npm.cmd -CommandType Application | Select-Object -First 1
    }
    & $npm.Source run dev
    $exitCode = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $exitCode
