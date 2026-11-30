/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const path = require('node:path');

function loadChromium(legacyModule) {
  if (process.env.PLAYWRIGHT_MODULE) return require(process.env.PLAYWRIGHT_MODULE).chromium;
  // Keep the version used by an existing historical Windows checkout when installed.
  if (legacyModule && fs.existsSync(legacyModule)) return require(legacyModule).chromium;
  return require('playwright').chromium;
}

function edgeExecutable() {
  if (process.env.EDGE_EXECUTABLE) return process.env.EDGE_EXECUTABLE;
  if (process.platform !== 'win32') return undefined;
  for (const root of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]) {
    if (!root) continue;
    const exe = path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe');
    if (fs.existsSync(exe)) return exe;
  }
}

function launchOptions({ edge = false, preferWindowsEdge = false } = {}) {
  const options = { headless: true, chromiumSandbox: true };
  if (edge) {
    const exe = edgeExecutable();
    return exe ? { ...options, executablePath: exe } : { ...options, channel: 'msedge' };
  }
  if (process.env.CHROME_EXECUTABLE) return { ...options, executablePath: process.env.CHROME_EXECUTABLE };
  if (preferWindowsEdge && process.platform === 'win32') return launchOptions({ edge: true });
  return options; // Playwright selects its version-matched Chromium.
}

module.exports = { loadChromium, launchOptions, edgeExecutable };
