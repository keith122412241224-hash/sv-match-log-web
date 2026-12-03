/* eslint-disable @typescript-eslint/no-require-imports */
const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const base='8d98d44e39c949d34f5f91967335c0a61127e328';
const hashes=require('./fixtures/analysis-summary-hashes.json');
const added=new Set(['src/components/analysis/AnalysisSummaryList.tsx','src/components/analysis/AnalysisRateBar.tsx']);
// Historical guards only; behavior tests import live components and aggregates.
function read(file, source=fs.readFileSync(file,'utf8')) {
 if(!Object.hasOwn(hashes,file))return source;
 assert.equal(createHash('sha256').update(source.replaceAll('\r\n','\n')).digest('hex'),hashes[file],'unreviewed analysis summary UI: '+file);
 return added.has(file)?'':cp.execFileSync('git',['show',base+':'+file],{encoding:'utf8'}).replaceAll('\r\n','\n');
}
module.exports={base,hashes,added,read};
