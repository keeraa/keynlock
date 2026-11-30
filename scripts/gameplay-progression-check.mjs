import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const values={};
const store={getJSON:(k,f)=>structuredClone(values[k]??f),setJSON:(k,v)=>values[k]=structuredClone(v)};
const context={window:{KeynlockSaveStore:store},CustomEvent:class{}};
context.window.dispatchEvent=()=>{};
for(const file of [
  'js/data/world.js','js/data/campaign.js','js/core/game-catalog.js','js/core/campaign-route.js',
  'prototypes/gameplay-progression/zone-search.js','prototypes/gameplay-progression/deduction-puzzle.js',
  'js/core/painting-rewards.js',
])runInNewContext(read(file),context,{filename:file});
const w=context.window;
for(let slot=0;slot<3;slot++){
  const zones=w.KeynlockZoneSearch.create({store,random:()=>slot/3+.01});
  const owner=`test${slot}`;
  const first=zones.begin(owner,1);
  assert.equal(zones.clear({...first,zoneCycle:first.zoneCycle+1}),null);
  assert.equal(zones.clear({...first,zoneLock:2}),null);
  const result=zones.clear(first);assert.equal(result.painting,slot===0);
  assert.equal(zones.clear(first),null,'Repeated solve must not award a second time');
  const reloaded=w.KeynlockZoneSearch.create({store,random:()=>.99});
  let found=Number(result.painting);
  for(let i=1;i<3;i++){
    const run=reloaded.begin(owner,1);assert.equal(run.zoneLock,i);
    found+=Number(reloaded.clear(run).painting);
  }
  assert.equal(found,1,'Exactly one painting slot in every search');
  assert.equal(reloaded.status(owner,1).complete,true);
  assert.equal(reloaded.begin(owner,1).zoneCycle,2,'Completed searches can be repeated');
  assert.equal(reloaded.begin(owner,2).zoneLock,0,'Difficulty progress is separate');
  assert.equal(reloaded.begin(owner,1,true).zoneLock,0,'Free play cannot advance the story');
}
const route=w.KeynlockCampaignRoute,config=w.KeynlockContent.campaign;
const orders=route.buildOrders({catalog:w.GameCatalog,places:w.KeynlockContent.world.missionPlaces,...config});
assert.equal(orders.length,72);assert(orders.every(o=>o.steps.length===3));
for(const order of orders)assert(order.steps.every((s,i)=>i===0||s.mode!==order.steps[i-1].mode),'Adjacent locks must differ');
let progress=route.createProgress(orders);
for(const order of orders)for(const step of order.steps){
  assert.equal(progress.step(order).id,step.id);
  assert.equal(progress.complete(order.id,step.id,step.mode,step.tier),true);
  progress=route.createProgress(orders,progress.snapshot());
}
assert.equal(progress.completed.length,72);
const legacy=route.createProgress(orders,{version:2,completedSteps:['wharf-1/main']});
assert.equal(legacy.done(orders[0]),true,'Old completed orders must stay completed');
legacy.beginReplay(orders[0]);legacy.complete('wharf-1','main','wharf',1);
const replay=route.createProgress(orders,legacy.snapshot());
assert.equal(replay.step(orders[0]).id,'inner','Replay progress survives reload');
assert.equal(replay.complete('wharf-1','inner','keyprofile',1),true);
assert.equal(replay.complete('wharf-1','last','pairednodes',1),true);
progress.beginReplay(orders[0]);progress.complete('wharf-1','main','wharf',1);
progress.beginReplay(orders[1]);progress.complete('keyprofile-1','main','keyprofile',1);
progress.beginReplay(orders[0]);assert.equal(progress.step(orders[0]).id,'inner','Switching replay orders must retain each partial search');
for(const tier of [1,2,3])for(let sample=0;sample<20;sample++){
  const puzzle=w.KeynlockDeductionPuzzle.create(tier);
  let solutions=0,solution;
  function visit(xs){
    if(xs.length<puzzle.count){for(let v=0;v<=puzzle.max;v++)visit([...xs,v]);return;}
    if(xs.reduce((a,b)=>a+b,0)!==puzzle.total)return;
    if(!puzzle.relations.every(({a,b,delta})=>xs[b]-xs[a]===delta))return;
    solutions++;solution=xs;
  }
  visit([]);assert.equal(solutions,1,'Clues must determine exactly one profile');
  assert.equal(puzzle.check(solution).correct,true);
  const wrong=[...solution];wrong[0]=(wrong[0]+1)%(puzzle.max+1);
  assert.equal(puzzle.check(wrong).correct,false);
  assert.equal(puzzle.check(wrong).matches,puzzle.count-1);
}
const paintings=[{id:'port',district:'port',title:'Port'},{id:'town',district:'town',title:'Town'}];
const base={run:{id:'keyprofile-1',mode:'keyprofile',zoneMode:'wharf',tier:1,roundId:10,zoneId:'x',zoneResult:{painting:false}},currentRoundId:10,currentMode:'keyprofile',missionsDone:{},missionPlaces:[{mode:'wharf',district:'port'},{mode:'keyprofile',district:'town'}],paintings,random:()=>0};
assert.equal(w.KeynlockPaintingRewards.award(base),null);
base.run.zoneResult.painting=true;
assert.equal(w.KeynlockPaintingRewards.award(base).id,'port','Painting belongs to the search location, not the secondary mechanic');
console.log('Gameplay progression OK — 216 locks, unique deduction solutions, fixed treasure, retries, reload, independent zones, legacy saves and persistent replays.');
