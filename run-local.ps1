# SPDX-License-Identifier: MIT
# One-command local start for the reconstructed unkernel.dev page.
# Requires Node 24+ (Node 26 in this environment) and network access on first
# boot: the kernel and distro images come from the public release mirror.

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Test-Path 'web/node_modules')) {
  Write-Host 'Installing dependencies...' -ForegroundColor Cyan
  npx -y pnpm@12.14.0 install
}

Write-Host 'Starting unkernel.dev reconstruction at http://localhost:8080/' -ForegroundColor Cyan
npx -y pnpm@12.14.0 -C web dev
