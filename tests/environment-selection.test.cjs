/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict');
const {selectInitialEnvironmentId:select}=require('../src/lib/environment-selection');
const boundary=Date.parse('2026-09-29T17:00:00+09:00');
const old={id:'old',name:'アズヴォルト・レヴナント（2026/8/27～）',created_at:'2026-08-26',allow_match_input:true,match_input_start_at:null,match_input_end_at:new Date(boundary).toISOString()};
const next={...old,id:'new',name:'アズヴォルト・レヴナント（9/29能力調整後～）',created_at:'2026-09-28',match_input_start_at:new Date(boundary).toISOString(),match_input_end_at:null};
for(const delta of [-1,0,1])test(`initial selection at 9/29 17:00 JST ${delta}ms; explicit history/future preserved`,()=>{
 assert.equal(select([next,old],undefined,boundary+delta),delta<0?'old':'new');
 for(const id of ['old','new'])assert.equal(select([next,old],id,boundary+delta),id);
});
test('multiple open environments use existing creation order/tie behavior without mutating input',()=>{
 const rows=[{...old,match_input_end_at:null},{...next,match_input_start_at:null},{...next,id:'tie',match_input_start_at:null}];
 const before=JSON.stringify(rows);assert.equal(select(rows,undefined,boundary),'new');assert.equal(JSON.stringify(rows),before);
 assert.equal(select([rows[2],rows[1],rows[0]],undefined,boundary),'tie');
});
test('manual stop, no open environments, empty environments and invalid query have safe defaults',()=>{
 assert.equal(select([{...next,allow_match_input:false},{...old,match_input_end_at:null}],undefined,boundary),'old');
 const closed=[{...old,allow_match_input:false},{...next,allow_match_input:false}];assert.equal(select(closed,undefined,boundary),'new');
 assert.equal(select([],undefined,boundary),'');assert.equal(select([],'missing',boundary),'');
 for(const id of ['',undefined,'missing'])assert.equal(select([next,old],id,boundary-1),'old');
 assert.equal(select([next],undefined,boundary-1),'new');
});

test('all three actual pages honor explicit closed history and select an open default without raw match reads',async t=>{
 const {setup,matrixRedirect}=require('./server-page-fixture.cjs'),{state,pages}=setup();
 t.mock.method(Date,'now',()=>boundary);
 state.environments[0].allow_match_input=false;
 state.environments[1].match_input_end_at=null;
 const newer='00000000-0000-4000-8000-000000000100',older='00000000-0000-4000-8000-000000000101';
 state.environments[0].id=newer;state.environments[1].id=older;
 for(const [name,page] of Object.entries(pages))for(const [params,expected] of [[{},older],[{environment:newer},newer],[{environment:'missing'},older]]){
  state.calls.length=0;
  if(name==='matrix'){
   if(params.environment==='missing'){
    const result=await page({searchParams:Promise.resolve(params)});
    assert.equal(result.props.children.props.role,'alert');assert.equal(result.props.children.props.children,'環境の指定が不正です。');
   }else{
    const target=await matrixRedirect(page,params);
    assert.equal(target.searchParams.get('environment'),expected);
   }
   assert.deepEqual(state.calls,[]);
  }else{
   await page({searchParams:Promise.resolve(params)});
   assert.deepEqual(state.calls.map(c=>c.name).sort(),name==='home'?['get_home_dashboard']:['get_analysis_aggregates_v3','get_my_build_stats']);
   for(const call of state.calls)assert.equal(call.args.p_environment_id,expected);
  }
 }
 assert.ok(!state.reads.includes('matches'));
});

test('automatic outputs use only open environments in public Tier order, without falling back to history', () => {
  const { selectLiveEnvironment } = require('../src/lib/environment-selection');
  const base = { ...old, created_at:'2026-09-29T00:00:00.123456Z', start_date:null };
  const pending = { ...next, created_at:'2026-09-29T00:00:00.123457Z' };
  assert.equal(selectLiveEnvironment([], boundary), null);
  assert.equal(selectLiveEnvironment([base, {...pending,allow_match_input:false}], boundary), null);
  assert.equal(selectLiveEnvironment([pending], boundary - 1), null);
  assert.deepEqual(selectLiveEnvironment([pending,base], boundary - 1), { id:'old', expiresAt:boundary });
  assert.deepEqual(selectLiveEnvironment([pending,base], boundary), { id:'new', expiresAt:null });
  const open = { ...base, match_input_end_at:null, start_date:'2026-09-30' };
  assert.deepEqual(selectLiveEnvironment([open,pending], boundary - 1), { id:'old', expiresAt:boundary });
  assert.equal(selectLiveEnvironment([open,pending], boundary).id, 'new');
  const rows = [{ ...open, id:'c', start_date:null }, { ...open, id:'b' }, { ...open, id:'a' },
    { ...open, id:'d', start_date:'2026-09-01' }];
  const copy = structuredClone(rows);
  assert.equal(selectLiveEnvironment(rows, boundary).id, 'a');
  assert.deepEqual(rows, copy);
});
