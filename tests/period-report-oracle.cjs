/* eslint-disable @typescript-eslint/no-require-imports */
// Keep the e430a56 row-based oracle independent of the current aggregate model.
// The rebrand changed one line in the prompt. All other fields stay exact.
const assert = require('node:assert/strict');
const legacy = require('./fixtures/weekly-report-e430a56');

function currentPrompt(prompt) {
  const original = '以下はSV Match Log Webに集まった';
  assert.equal(prompt.split(original).length, 2, 'expected one historical service name');
  return prompt.replace(original, '以下はSV Match Logに集まった');
}

module.exports = {
  ...legacy,
  buildWeeklyReport(...args) {
    const report = legacy.buildWeeklyReport(...args);
    return { ...report, aiPrompt: currentPrompt(report.aiPrompt) };
  },
  buildWeeklyReportPrompt(...args) {
    return currentPrompt(legacy.buildWeeklyReportPrompt(...args));
  }
};
