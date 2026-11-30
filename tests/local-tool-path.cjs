/* eslint-disable @typescript-eslint/no-require-imports */
const path = require('node:path');

// Preserve the pinned Windows tool directory; on Linux resolve the configured tool on PATH.
function localTool(variable, command, windowsRelativePath) {
  return process.env[variable] || (process.platform === 'win32'
    ? path.resolve(__dirname, '..', windowsRelativePath) : command);
}

module.exports = { localTool };
