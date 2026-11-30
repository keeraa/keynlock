import assert from 'node:assert/strict';
import {createMapEditor} from '../js/path-builder/editor-controller.js';
import {loadBuildings,loadGround,loadLandscape,loadPavingMode,MAX_BUILDINGS} from '../js/path-builder/editor-storage.js';
import {starterCity,starterCityStreets,STARTER_CITY_BRIDGE_PAIRS,STARTER_CITY_DISTRICTS} from '../js/path-builder/starter-city.js';
import {referenceFootprint} from '../js/path-builder/model-types.js';
import {landscapePlacementCheck,normalizeLandscape,starterTrees} from '../js/path-builder/landscape-model.js';
import {planBuildingPaths,validateBuildingPlacement} from '../js/navigation/path-layout.js';
import {addAutomaticChannelBridges} from '../js/path-builder/auto-channel-bridges.js';
import {citySquares} from '../js/path-builder/city-places.js';

const districts=starterCity();
const placed=districts.map(item=>({...item,...referenceFootprint(item.type,item.config)}));
const originalTerrain=normalizeLandscape({trees:starterTrees()});
assert.equal(STARTER_CITY_DISTRICTS.length,7);
assert.equal(districts.length,782);
assert.ok(districts.length<=MAX_BUILDINGS,'The starter city must fit in a saved game');
for(const district of STARTER_CITY_DISTRICTS)
  assert.ok(districts.filter(item=>item.id.startsWith(`city-${district.id}-`)).length>=5);
for(const building of placed){
  assert.ok(validateBuildingPlacement(building,placed).valid,building.id);
  assert.ok(landscapePlacementCheck(originalTerrain,building).valid,building.id);
}
const connectedTerrain=addAutomaticChannelBridges(originalTerrain,placed,STARTER_CITY_BRIDGE_PAIRS);
const streets=starterCityStreets(placed,connectedTerrain);
assert.ok(streets.filter(path=>path.kind==='street'&&path.p.length>3).length>=10);
for(const id of ['cargo-road','museum-avenue','palace-boulevard','terrace-road','old-town-crossing'])
  assert.ok(streets.some(path=>path.id===`city-arterial-${id}`),id);
for(const id of ['old-churchyard-loop','port-bridge-market','port-trade-yards',
  'bohemian-studio-backstreet','arts-promenade','industrial-depot-loop','upper-orchard-loop']){
  assert.ok(districts.some(building=>building.id.startsWith(`city-${id}-`)),id);
  assert.ok(streets.some(path=>path.lane===`city-${id}`),id);
}
assert.ok(placed.filter(item=>item.type==='custom-house'&&
  Math.abs(Math.sin(item.rotation*2))>.2).length>placed.length/2);
const roads=planBuildingPaths(placed,{landscape:connectedTerrain,streets});
assert.equal(roads.connected,placed.length,'All districts are connected through existing and auto bridges');
assert.equal(roads.failures,0);
for(const id of ['city-port-lair','city-port-warehouse']){
  assert.ok(streets.some(path=>path.id===`frontage-${id}`),`Missing entrance for ${id}`);
}
assert.equal(placed.find(building=>building.id==='city-port-warehouse')?.type,'port-warehouse');
for(const lane of ['bridge-square-street','bridge-quay','bridge-riverside-walk','bridge-courtyard-lane','warehouse-backstreet']){
  assert.ok(streets.some(path=>path.lane===`city-port-${lane}`),`Missing bridge-quarter street ${lane}`);
}
const portRoute=roads.network.findRoute('city-port-lair','city-port-warehouse');
const museumAvenue=streets.find(path=>path.id==='city-arterial-museum-avenue');
for(const [x,z] of museumAvenue.p.slice(3,5)){
  assert.ok(portRoute?.some(([u,v])=>Math.hypot(x-u,z-v)<.001),
    'The route between the two city places passes through both bridgeheads');
}
assert.deepEqual(citySquares(placed,connectedTerrain).map(square=>square.id),['market-square','quay-square']);

const values=new Map();
const storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
const seen={};
const view={
  stats:stats=>{seen.status=stats.status;},
  paving:mode=>{seen.paving=mode;},
  history:history=>{seen.canUndo=history.canUndo;},
  download:data=>{seen.export=data;},
  tools(){},toast(){},ground(){},selection(){},
};
const scene={
  syncBuildings:buildings=>buildings.map(building=>({...building,...referenceFootprint(building.type,building.config)})),
  setPavingStyle:mode=>{seen.scenePaving=mode;},
  setLandscapePlan(){},setGroundPlan(){},setPathPlan(){},setPathsVisible(){},
  setLandscapeTool(){},setSelected(){},setTrees(){},setTool(){},setView(){},
  dispose(){seen.sceneDisposed=true;},
};
const layout={paths:[],plazas:[],network:{nodes:[],edges:[]}};
const planner={
  plan:async()=>layout,
  dispose(){seen.plannerDisposed=true;},
};
const editor=createMapEditor({view,storage,planner,
  requestFrame:()=>1,cancelFrame:id=>{seen.cancelledFrame=id;}});
const finishPlan=()=>new Promise(resolve=>setImmediate(resolve));

editor.start(scene);
await finishPlan();
assert.equal(seen.status,'ready');
assert.equal(editor.getState().length,districts.length);

editor.clearMap();
assert.equal(editor.getState().length,0);
assert.deepEqual(loadBuildings(()=>null,storage),[]);
editor.undo();
assert.equal(editor.getState().length,districts.length);
editor.redo();
assert.equal(editor.getState().length,0);

editor.landscapeAction('hill',{x:100,z:50},{hillRadius:8,hillHeight:5});
assert.equal(loadLandscape(storage).landscape.hills.length,1);
editor.undo();
assert.equal(editor.getLandscape().hills.length,0);
editor.redo();
assert.equal(editor.getLandscape().hills.length,1);

editor.setPaving('street');
assert.equal(loadPavingMode(storage),'street');
editor.undo();
assert.equal(seen.paving,'auto');
assert.equal(seen.scenePaving,'auto');
editor.redo();
assert.equal(loadPavingMode(storage),'street');
await finishPlan();
editor.download();
assert.equal(seen.export.landscape.hills.length,1);
assert.deepEqual(seen.export.buildings,[]);

editor.loadDemo();
assert.equal(editor.getState().length,districts.length);
assert.equal(editor.getLandscape().hills.length,1);
editor.undo();
assert.deepEqual(editor.getState(),[]);

editor.setGroundValue('grass',81,{begin:true});
assert.equal(seen.canUndo,true);
editor.dispose();
assert.equal(seen.cancelledFrame,1);
assert.equal(loadGround(storage).grass,81,'A pending slider edit is saved at teardown');
assert.equal(seen.sceneDisposed,true);
assert.equal(seen.plannerDisposed,true);
console.log('Map editing without a DOM: history, paving, terrain, persistence, export and teardown OK');
