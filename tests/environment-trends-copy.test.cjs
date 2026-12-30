/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const React=require('react'),{renderToStaticMarkup:render}=require('react-dom/server');
test('both metrics retain the complete rendered controls/chart/details across empty, loading, error and varying successful cutoffs',()=>{
  const filename=path.resolve('src/components/environment/EnvironmentTrends.tsx'),catalog=[{id:'deck-a',name:'テストデッキ',class_name:'エルフ'}],selection={environment:'environment',period:'7d',ranks:['unranked']};
  let states;
  function compile(source){const m=new Module(filename,module);m.filename=filename;m.paths=module.paths;const inherited=m.require.bind(m);m.require=name=>name==='react'?{...React,useState:()=>[states.shift(),()=>{}],useEffect:()=>{},useMemo:fn=>fn()}:inherited(name);m._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);return m.exports.EnvironmentTrends;}
  const after=compile(fs.readFileSync(filename,'utf8'));
  const key=JSON.stringify({...selection,decks:['deck-a']});
  for(const metric of ['encounter','winrate'])for(const mode of ['empty','loading','error','stale','success'])for(const cutoff of ['2026-11-16T11:00:00Z','2030-12-31T14:00:00Z']){
    const date=cutoff.slice(0,10),data={version:1,environmentId:selection.environment,period:'7d',rankFilters:selection.ranks,aggregatedAt:cutoff,dataThrough:cutoff,decks:[{id:'deck-a',name:'テストデッキ',className:'エルフ',points:[{date,total:25,encounters:5,registrations:5,evaluations:6,wins:3}]}]};
    const result=mode==='stale'?{key:'other-selection',data,failed:false}:mode==='success'?{key,data,failed:false}:mode==='error'?{key,data:null,failed:true}:null;
    function html(component){states=[mode==='empty'?[]:['deck-a'],metric,result,0];return render(component({selection,catalog,active:true}));}
    const current=html(after);
    assert.match(current,/aria-label="推移の指標"/);
    assert.match(current,/デッキ選択/);
    assert.equal(current.includes('aria-label="選択済みデッキ・凡例"'), mode!=='empty');
    const toggles=[...current.matchAll(/<button[^>]+aria-pressed="(true|false)"[^>]*>(遭遇率の推移|勝率の推移)<\/button>/g)];
    assert.deepEqual(toggles.map(m=>m.slice(1)),[[String(metric==='encounter'),'遭遇率の推移'],[String(metric==='winrate'),'勝率の推移']]);
    if(mode==='empty')assert.match(current,/デッキ選択から比較したいデッキを選んでください/);
    if(mode==='loading'||mode==='stale')assert.match(current,/推移データを読み込み中/);
    if(mode==='error'){assert.match(current,/role="alert"/);assert.match(current,/推移データを取得できませんでした/);assert.match(current,/再試行/);}
    if(mode!=='success')assert.doesNotMatch(current,/data-trend-deck=|詳細を見る日付/);
    else {
      const id=current.match(/aria-describedby="([^"]+)"/)[1];
      assert.ok(current.includes(`id="${id}" role="status"`));
      assert.ok(current.includes(metric==='encounter'?'遭遇率の推移グラフ':'勝率の推移グラフ'));
      assert.ok(current.includes(metric==='encounter'?'20.0%':'50.0%'));
      assert.ok(current.includes('var(--chart-lightness)'));
      assert.ok(current.includes(date));
      assert.equal(current.includes('サンプル不足'),metric==='winrate');
    }
    const lightToken=fs.readFileSync('src/app/theme.css','utf8').match(/--chart-lightness:\s*(\d+%)/)[1];
    assert.equal(lightToken,'36%');
    assert.doesNotMatch(current,/各日付を含む|環境開始前は|当日は集計対象|観測がない箇所|両プレイヤーの視点|ミラー対戦は|対象登録戦績10件未満|日付ごとの詳細で件数|集計対象：/);
    if(mode==='success'){assert.match(current,/詳細を見る日付/);assert.match(current,/data-trend-deck="deck-a"/);if(metric==='winrate')assert.match(current,/サンプル不足/,'detail sample labels remain');}
  }
});
