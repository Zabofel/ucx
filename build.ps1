$ErrorActionPreference = 'Stop'

$nodePath = Join-Path $env:USERPROFILE '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe'
if (-not (Test-Path -LiteralPath $nodePath -PathType Leaf)) {
    $nodePath = (Get-Command node -CommandType Application -ErrorAction Stop).Source
}

Push-Location -LiteralPath $PSScriptRoot
try {
    & $nodePath 'scripts/local-build.cjs'
    if ($LASTEXITCODE -ne 0) { throw "UCX build failed with exit code $LASTEXITCODE." }

    & $nodePath 'scripts/package-local.cjs'
    if ($LASTEXITCODE -ne 0) { throw "VSIX packaging failed with exit code $LASTEXITCODE." }
} finally {
    Pop-Location
}
