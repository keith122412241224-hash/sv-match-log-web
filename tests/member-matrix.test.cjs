/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict');
const {matrixRedirect,findElement}=require('./server-page-fixture.cjs');
let user={id:'member',is_anonymous:false},calls=[],error=null,archetypes=[],data={version:1,totalMatches:1,groups:[{myDeckId:'a',opponentDeckId:'b',total:1,wins:1}]};
const env='00000000-0000-4000-8000-000000000100';
const mock=(p,exports)=>{const id=require.resolve(p);require.cache[id]={id,filename:id,loaded:true,exports};};
mock('../src/lib/data',{getCurrentUser:async()=>user,getIsAdmin:async()=>user?.id==='admin',getEnvironments:async()=>[{id:env,name:'環境',user_id:'private-owner',created_at:'2026-01-01'}],getDecks:async()=>[],getAnalysisArchetypes:async()=>archetypes});
mock('../src/lib/supabase/server',{createSupabaseServerClient:async()=>({rpc:async(name,args)=>{calls.push({name,args});return {data,error};}})});
const Analysis=require('../src/app/analysis/page').default;
const {getMemberMatchupAggregates}=require('../src/lib/matchup-data');
const Page=require('../src/app/matrix/page').default;

test('member matrix loader rejects unsigned/Guest/missing/string claims before any RPC, even editable false metadata',async()=>{
  for(user of [null,{id:'guest',is_anonymous:true},{id:'guest'},{id:'guest',is_anonymous:'false'},{id:'guest',is_anonymous:true,user_metadata:{is_anonymous:false}}]){
    calls=[];await assert.rejects(()=>getMemberMatchupAggregates(env,['a']));assert.deepEqual(calls,[]);
  }
});
test('member matrix loader normalizes ranks and never falls back on RPC failures or malformed aggregates',async()=>{
  user={id:'member',is_anonymous:false};calls=[];
  assert.equal((await getMemberMatchupAggregates(env,['aa','a','a'])).totalMatches,1);
  assert.deepEqual(calls,[{name:'get_member_matchup_aggregates_v1',args:{p_environment_id:env,p_rank_filters:['a','aa']}}]);
  for(error of [{code:'42501'},{code:'22023'},{code:'PGRST202'}]){calls=[];await assert.rejects(()=>getMemberMatchupAggregates(env,['a']));assert.equal(calls.length,1);}
  error=null;
  for(data of [null,{version:1,totalMatches:1,groups:[]},{version:1,totalMatches:1,groups:[{myDeckId:'a',opponentDeckId:'b',total:1,wins:2}]}])await assert.rejects(()=>getMemberMatchupAggregates(env,['a']));
  for(const ranks of [[],['bad'],[null],['master'],Array(18).fill('a')]){calls=[];await assert.rejects(()=>getMemberMatchupAggregates(env,ranks));assert.deepEqual(calls,[]);}
  for(const invalid of ['', 'bad']){calls=[];await assert.rejects(()=>getMemberMatchupAggregates(invalid,['a']));assert.deepEqual(calls,[]);}
});

test('only confirmed members can open the environment matrix; forged or ambiguous scopes stay personal', async () => {
  for (user of [{id:'member',is_anonymous:false},{id:'admin',is_anonymous:false},{id:'guest',is_anonymous:true},{id:'guest'},{id:'guest',is_anonymous:'false'},null]) {
    for (const scope of [undefined,'mine','all','invalid',['all']]) {
      calls = [];
      const target = await matrixRedirect(Page, { environment:env, scope, ranks:'aa,a,a', user_id:'forged-owner' });
      const review = user?.is_anonymous === false && (scope === undefined || scope === 'all');
      if (!user) assert.equal(target.pathname + target.search + target.hash, '/login');
      else {
        assert.equal(target.pathname + target.hash, review ? '/environment#review-matrix' : '/analysis#personal-matrix');
        assert.deepEqual(Object.fromEntries(target.searchParams), {
          environment:env, ranks:'a,aa', ...(review ? {tab:'review'} : {scope:'mine'})
        });
      }
      assert.deepEqual(calls, []);
    }
  }
});

test('personal matrix destination passes only display metadata to the client', async t => {
  user = { id:'member', is_anonymous:false };
  archetypes = [{id:'a',name:'A',class_name:'エルフ',user_id:'private-owner',created_at:'private-date',memo:'private-memo'}];
  const target = await matrixRedirect(Page, {scope:'mine'});
  const { emptyAnalysisAggregates } = require('../src/lib/analysis-aggregates');
  t.mock.method(require('../src/lib/analysis-data'), 'getAnalysisAggregates', async () => emptyAnalysisAggregates());
  t.mock.method(require('../src/lib/analysis-builds'), 'getMyBuildStats', async () => []);
  const tree = await Analysis({searchParams:Promise.resolve(Object.fromEntries(target.searchParams))});
  const props = findElement(tree,'AnalysisDashboard').props;
  assert.deepEqual(props.initialData.environments,[{id:env,name:'環境'}]);
  assert.deepEqual(props.initialData.matrixDecks,[{id:'a',name:'A',class_name:'エルフ'}]);
  assert.equal(props.initialData.selectedScope,'mine');
  assert.doesNotMatch(JSON.stringify(props),/private-owner|private-date|private-memo|user_id/);
  archetypes = [];
});

test('failed deck catalog stops analysis and offers a retry instead of switching to legacy IDs', async t => {
  user = { id:'member', is_anonymous:false };
  const client = require('../src/lib/data');
  const catalog = t.mock.method(client, 'getAnalysisArchetypes', async () => null);
  const { renderToStaticMarkup } = require('react-dom/server');
  const { GET } = require('../src/app/api/analysis/route');
  calls = [];
  for (const fail of [async () => null, async () => { throw new Error('private details'); }]) {
    catalog.mock.mockImplementation(fail);
    const tree = await Analysis({ searchParams:Promise.resolve({ environment:env, scope:'mine' }) });
    const notice = findElement(tree, 'MatchEnvironmentNotice');
    const html = renderToStaticMarkup(notice);
    assert.match(html, /デッキ一覧を取得できませんでした。.*再読み込み/);
    assert.ok(!findElement(tree, 'AnalysisDashboard'));
    const res = await GET(new Request('http://localhost/api/analysis?environment=' + env));
    assert.equal(res.status, 503);
    assert.doesNotMatch(await res.text(), /private details/);
    assert.deepEqual(calls, []);
  }
});

test('member rank filters keep direction and totals and never retry an error against personal data', async () => {
  user = { id:'member', is_anonymous:false };
  data = {version:1,totalMatches:1,groups:[{myDeckId:'a',opponentDeckId:'b',total:1,wins:1}]};
  const ranks = ['a','aa'];
  const expected = [{name:'get_member_matchup_aggregates_v1',args:{p_environment_id:env,p_rank_filters:ranks}}];
  calls = [];
  assert.deepEqual(await getMemberMatchupAggregates(env,ranks), data);
  assert.deepEqual(calls, expected);
  for (error of [{code:'42501'},{code:'PGRST202'},{code:'XX000'}]) {
    calls = [];
    await assert.rejects(() => getMemberMatchupAggregates(env,ranks), /相性表データを取得できません/);
    assert.deepEqual(calls, expected);
  }
  error = null;
});

test('a guest cannot upgrade a bookmarked personal view to all users at the analysis destination', async t => {
  user = {id:'guest',is_anonymous:true};
  const target = await matrixRedirect(Page,{scope:'all',rank:'master:ruby'});
  const { emptyAnalysisAggregates } = require('../src/lib/analysis-aggregates');
  const aggregate = t.mock.method(require('../src/lib/analysis-data'), 'getAnalysisAggregates', async () => emptyAnalysisAggregates());
  const tree = await Analysis({searchParams:Promise.resolve({...Object.fromEntries(target.searchParams),scope:'all'})});
  const { initialData, member } = findElement(tree,'AnalysisDashboard').props;
  assert.equal(member,false);
  assert.equal(initialData.selectedScope,'mine');
  assert.deepEqual(initialData.selectedRanks,['master:ruby']);
  assert.equal(aggregate.mock.callCount(),1);
  assert.equal(aggregate.mock.calls[0].arguments[2].includeAllUsers,false);
});
