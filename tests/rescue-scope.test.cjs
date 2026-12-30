/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict');

const fs=require('node:fs'),read=p=>fs.readFileSync(p,'utf8');
const {setup,findElement,matrixRedirect}=require('./server-page-fixture.cjs');
const {state,pages}=setup();
test('home and analysis use bounded aggregates; matrix redirects without querying and all-user analysis stays admin-only',async()=>{
 const oldId='00000000-0000-4000-8000-000000000101';state.environments[1].id=oldId;
 for(const admin of [false,true])for(const [name,page]of Object.entries(pages)){
  state.admin=admin;state.calls.length=0;
  const params={environment:oldId,scope:'all',rank:'master:ruby'};
  if(name==='matrix'){
   const target=await matrixRedirect(page,params);
   assert.equal(target.pathname+target.hash,'/environment#review-matrix');
   assert.deepEqual(Object.fromEntries(target.searchParams),{tab:'review',environment:oldId,ranks:'master:ruby'});
   assert.deepEqual(state.calls,[]);
   continue;
  }
  const tree=await page({searchParams:Promise.resolve(params)});
  for(const call of state.calls)assert.equal(call.args.p_environment_id,oldId);
  if(name==='home')assert.deepEqual(state.calls,[{name:'get_home_dashboard',args:{p_environment_id:oldId,p_limit:20}}]);
  if(name==='analysis'){
   const names=state.calls.map(c=>c.name).sort();
   assert.deepEqual(names,admin?['get_analysis_aggregates_v3']:['get_analysis_aggregates_v3','get_my_build_stats']);
   for(const call of state.calls)assert.deepEqual(call.args.p_rank_filters,['master:ruby']);
   assert.equal(state.calls.find(c=>c.name==='get_analysis_aggregates_v3').args.p_include_all_users,admin);
   const data=findElement(tree,'AnalysisDashboard').props.initialData;
   assert.equal(data.selectedScope,admin?'all':'mine');assert.deepEqual(data.selectedRanks,['master:ruby']);
  }
 }
 assert.ok(!state.reads.includes('matches'));
});
test('E audit adds a catalog-only SELECT, separate from migrations, without mutation or execution statements',()=>{
 const sql=read('supabase/checks/staging_schema_audit.sql').replace(/--[^\n]*/g,'');
 assert.match(sql,/^\s*with\b/i);
 assert.doesNotMatch(sql,/\b(insert|update|delete|truncate|alter|drop|create|grant|revoke|do|call|copy|set_config|dblink|pg_read_file)\b/i);
 assert.doesNotMatch(sql,/\bfrom\s+public\./i);
 assert.equal((sql.match(/;/g)||[]).length,1);
 assert.ok(!fs.existsSync('supabase/staging/prepare_rank_testing.sql'));
 assert.ok(!fs.existsSync('docs/staging-setup.md'));
});
