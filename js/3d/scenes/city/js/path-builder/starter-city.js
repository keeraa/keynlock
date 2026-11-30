import {DISTRICT_PROFILES} from '../street/district-profiles.js';
import {generateDistrictHouseConfig} from '../street/street-generator.js';
import {closestPointOnPath,convexOverlap,orientedRect,pathLength,pointOnPath,segmentCorridor} from '../street/road-geometry.js';
import {buildingEntrance,validateBuildingPlacement} from '../navigation/path-layout.js';
import {buildPedestrianNetwork} from '../navigation/pedestrian-network.js';
import {bridgeProfiles,landscapeCellAllowed,landscapePlacementCheck,normalizeLandscape} from './landscape-model.js';
import {BRIDGE_QUARTER_LOTS,BRIDGE_QUARTER_STREETS} from './bridge-quarter-plan.js';
import {bridgeWorld} from './bridge-frame.js';
import {referenceFootprint} from './model-types.js';

const north=Math.PI,south=0;
const neighborhoods=[
  // Smaller lanes turn off the through street around the churchyard, on
  // the inland bank where the Upper City was originally placed.
  {id:'old',x:81,z:319,seed:821,
    landmark:['church',41,27,Math.PI*.78],
    lanes:[
      ['bridge-street',6.3,[[-45,-70],[-38,-50],[-29,-31],[-10,-11],[13,-8],[31,-13],[58,-9]]],
      ['church-lane',3.8,[[-10,-11],[-16,6],[-11,26],[4,40],[19,42]]],
      ['market-lane',4.1,[[-72,8],[-51,3],[-34,4],[-16,6]]],
    ]},
  // The quay follows the bank. Cargo buildings fill the inland side;
  // the buildings on the water side leave room for unloading.
  {id:'port',x:-282,z:183,seed:405,
    landmark:['tower',45,43,north],
    lanes:[
      ['quay',8.4,[[-72,27],[-47,13],[-17,-8],[14,-25],[45,-53]],{sides:[1],gap:2.2}],
      ['warehouse-street',6.2,[[-47,13],[-33,32],[-9,39],[19,33],[45,20],[61,-1]],{gap:3.2}],
      ['customs-court',6.5,[[45,20],[45,36]],{sides:[]}],
      ['tavern-lane',4.1,[[-9,39],[-1,57],[18,68]],{sides:[1]}],
    ]},
  {id:'bohemian',x:-144,z:234,seed:129,
    landmark:['theater',64,45,north],
    lanes:[
      ['garden-street',5.3,[[-62,-25],[-41,-18],[-24,-16],[-8,-22],[15,-27],[43,-24],[64,-13],[79,5]]],
      ['court-lane',4.2,[[-41,-18],[-41,4],[-25,23],[-3,28],[23,25],[46,15],[64,-13]],{sides:[1]}],
      ['theater-lane',4.5,[[23,25],[48,27],[72,23]]],
    ]},
  {id:'arts',x:-520,z:-401,seed:313,
    landmark:['museum',46,12,north],
    lanes:[
      ['gallery-street',8.7,[[-70,13],[-44,4],[-16,-7],[11,-12],[37,-13],[46,-13],[57,-13]],{gap:2.1}],
      ['museum-court',7.1,[[46,-13],[46,2]],{sides:[]}],
      ['book-lane',4.2,[[-44,4],[-50,25],[-38,41],[-17,49],[8,48]],{gap:2.4}],
    ]},
  {id:'industrial',x:-704,z:545,seed:689,
    lanes:[
      ['works-street',9.4,[[-79,-24],[-46,-22],[-15,-28],[8,-33],[39,-35],[68,-25]],{gap:5,floors:1}],
      ['workers-lane',4.7,[[8,-33],[9,-10],[21,12],[17,38],[13,58]],{gap:1.25}],
      ['service-lane',6,[[-64,16],[-38,14],[-13,13],[21,12],[48,20]],{gap:3.5}],
    ]},
  {id:'upper',x:-654,z:-488,seed:567,
    lanes:[
      ['garden-road',7.2,[[-63,40],[-39,27],[-10,21],[20,17],[42,3],[62,-18]],{gap:6,setback:3.4}],
      ['terrace',5.3,[[20,17],[26,41],[50,60],[79,65]],{gap:6,setback:3}],
      ['orchard-lane',4.6,[[-10,21],[-22,-2],[-19,-28]],{gap:5,setback:3}],
    ]},
  {id:'palace',x:-474,z:-534,seed:907,
    landmark:['palace',8,-8,south],
    lanes:[
      ['palace-approach',10,[[6,72],[8,47],[8,20]],{sides:[]}],
      ['square-edge',7.2,[[-57,31],[-31,46],[8,47],[46,48],[76,28]],{sides:[1],gap:5.5,setback:3}],
      ['garden-wall',4.6,[[-57,31],[-61,9],[-47,-15]],{sides:[1],gap:4.5}],
    ]},
];

// The existing street ends and arterial junctions determine where the
// city can grow. Keep this infill separate so the original lots stay stable.
const extensions=[
  ['old','east-lane',4.7,[[139,310],[156,311],[169,326],[175,347],[163,363]],{gap:4}],
  ['old','churchyard-loop',4.3,[[100,361],[100,377],[112,391],[136,398],[151,385],[163,363]],{gap:4}],
  ['port','waterside-inns',4.5,[[-264,251],[-252,269],[-231,281],[-205,277],[-184,271]],{gap:4.5}],
  ['bohemian','studio-backstreet',4.2,[[-184,271],[-172,286],[-152,292],[-132,280]],{gap:4}],
  ['bohemian','theater-passage',3.7,[[-72,257],[-62,277],[-59,293],[-64,309],[-90,317],[-115,307],[-132,280]],{sides:[1],gap:4}],
  ['arts','promenade',5.8,[[-467,-444],[-445,-452],[-426,-451],[-407,-463],[-403,-439],[-419,-418],[-441,-413],[-463,-414]],{gap:5}],
  ['upper','orchard-loop',5.1,[[-592,-506],[-601,-529],[-619,-551],[-650,-558],[-674,-544],[-673,-516]],{gap:9}],
  ['industrial','depot-loop',7,[[-619,515],[-602,524],[-581,541],[-587,569],[-610,587],[-635,579],[-656,565]],{gap:6,floors:1}],
  ['port','bridge-market',5.4,[[-440,-43],[-462,-56],[-502,-47],[-529,-60],[-535,-89],[-503,-108],[-473,-89]],{gap:5.4}],
  ['port','trade-yards',6,[[-454,299],[-427,321],[-446,354],[-470,367],[-496,373],[-510,362]],{sides:[1],gap:6,floors:1}],
];

const growth=[
  ['old','copper-street',5.5,[[100,377],[103,386],[99,401],[94,412],[86,455],[96,497],[84,541],[85,577]],{gap:1.8}],
  ['old','dyers-lane',4.4,[[94,412],[68,403],[42,407],[12,419],[-8,440]],{gap:1.8}],
  ['old','bakers-lane',4.6,[[86,455],[58,451],[30,452],[-8,469],[-14,502]],{gap:1.8}],
  ['old','hospital-street',5,[[96,497],[65,503],[41,511],[6,511],[-14,502]],{gap:2.1}],
  ['old','candle-lane',4.4,[[84,541],[55,541],[30,548],[4,565]],{gap:1.8}],
  ['old','eastern-wall',5,[[163,363],[177,363],[181,380],[175,395],[169,428],[157,462],[155,500],[138,537],[85,577]],{gap:2.1}],
  ['old','well-street',4.4,[[94,412],[116,416],[145,421],[169,428]],{gap:2.2}],
  ['old','weavers-lane',4.6,[[86,455],[111,450],[134,456],[157,462]],{gap:1.8}],
  ['old','fountain-street',4.8,[[96,497],[122,496],[155,500]],{gap:2.2}],
  ['old','north-gate',5.8,[[36,249],[47,222],[57,189],[53,157],[62,130]],{gap:3.2}],
  ['old','north-market',5.2,[[57,189],[95,194],[139,186],[176,190],[190,218]],{gap:3.1}],
  ['old','wall-promenade',4.9,[[139,310],[153,276],[173,245],[190,218]],{gap:3.3}],
  ['bohemian','mill-lane',5,[[-90,317],[-107,345],[-117,373],[-126,413],[-120,452],[-126,486]],{gap:2.8}],
  ['bohemian','painters-street',4.6,[[-107,345],[-144,341],[-176,350],[-211,346],[-242,337]],{gap:2.5}],
  ['bohemian','paper-makers-lane',4.4,[[-117,373],[-145,377],[-178,383],[-205,380],[-247,386]],{gap:2.6}],
  ['bohemian','commons-road',4.8,[[-126,413],[-166,415],[-204,417],[-239,432],[-268,425]],{gap:3}],
  ['bohemian','lime-street',4.5,[[-120,452],[-155,456],[-191,461],[-220,479]],{gap:3.1}],
  ['bohemian','orchard-wall',5,[[-242,337],[-247,386],[-239,432],[-220,479]],{gap:3.5}],
  ['port','freight-terrace',6.5,[[-446,354],[-409,368],[-365,371],[-333,392],[-313,432],[-325,466]],{gap:3.8}],
  ['port','fishmongers-lane',5,[[-365,371],[-346,345],[-325,325],[-292,310],[-260,315],[-242,337]],{gap:3.7}],
  ['port','ropewalk',6,[[-333,392],[-378,412],[-418,418],[-452,434],[-497,442]],{gap:4.7,floors:1}],
  ['port','salt-street',5.1,[[-325,466],[-377,458],[-420,473],[-465,474],[-497,442]],{gap:4.5}],
  ['port','bridgeward-road',6,[[-535,-89],[-567,-112],[-607,-108],[-644,-98],[-684,-100],[-730,-118]],{gap:3.3}],
  ['port','market-west',5.3,[[-529,-60],[-561,-48],[-607,-52],[-649,-39],[-684,-46],[-712,-40]],{gap:3.5}],
  ['port','market-crossing',4.7,[[-607,-108],[-617,-81],[-607,-52],[-590,-26],[-610,6]],{gap:3.2}],
  ['port','outer-market',5,[[-684,-100],[-674,-75],[-684,-46],[-672,-12],[-638,4],[-610,6]],{gap:3.8}],
  ['port','river-steps',5.4,[[-610,6],[-573,1],[-551,12],[-529,5],[-512,-19],[-502,-47]],{gap:4}],
  ['industrial','mill-road',7.8,[[-783,521],[-814,546],[-851,550],[-880,572],[-924,575],[-960,600]],{gap:5.4,floors:1}],
  ['industrial','brickworks-avenue',6.4,[[-768,561],[-792,596],[-808,621],[-837,615],[-849,628],[-891,620],[-940,627],[-960,600]],{gap:5,floors:1}],
  ['industrial','foundry-street',6.2,[[-851,550],[-839,574],[-850,601],[-849,628]],{gap:4.2,floors:1}],
  ['industrial','workers-row',4.7,[[-891,620],[-880,596],[-880,572]],{gap:3}],
  ['industrial','southern-yards',6,[[-637,615],[-664,628],[-707,646],[-761,641],[-808,621]],{gap:6,floors:1}],
  ['industrial','mechanics-lane',5,[[-691,603],[-692,625],[-707,646]],{gap:4}],
  ['upper','hill-road',6.4,[[-717,-448],[-755,-455],[-797,-469],[-825,-470],[-861,-462],[-907,-479]],{gap:6}],
  ['upper','lime-avenue',6,[[-673,-516],[-690,-525],[-708,-542],[-746,-542],[-782,-553],[-818,-551],[-865,-556],[-907,-542]],{gap:6.5}],
  ['upper','park-road',5.8,[[-746,-542],[-734,-514],[-733,-488],[-755,-455],[-776,-414]],{gap:7}],
  ['upper','garden-crossing',5.1,[[-818,-551],[-807,-523],[-814,-499],[-825,-470]],{gap:6.5}],
  ['upper','western-terrace',5.5,[[-907,-542],[-896,-519],[-904,-496],[-907,-479]],{gap:7}],
  ['upper','south-terrace',5.7,[[-776,-414],[-822,-419],[-862,-405],[-900,-421],[-907,-479]],{gap:7.5}],
  ['arts','printers-street',5.3,[[-407,-463],[-386,-459],[-363,-476],[-371,-505],[-376,-531],[-378,-556]],{gap:3}],
  ['arts','restorers-avenue',5.8,[[-378,-556],[-403,-566],[-424,-583],[-451,-598],[-482,-595]],{gap:3.7}],
  ['arts','sculptors-walk',4.8,[[-371,-505],[-350,-525],[-339,-550],[-342,-581],[-367,-603],[-397,-606]],{gap:3.7}],
  ['arts','gallery-passage',4.5,[[-378,-556],[-388,-582],[-397,-606],[-403,-629],[-425,-652]],{gap:3.8}],
  ['palace','royal-gardens',6.4,[[-521,-549],[-546,-571],[-548,-610],[-531,-646],[-537,-680],[-526,-715]],{gap:8}],
  ['palace','embassy-avenue',7,[[-548,-610],[-515,-603],[-482,-595],[-461,-618],[-446,-648],[-425,-652]],{gap:6.2}],
  ['palace','court-terrace',6.6,[[-531,-646],[-506,-652],[-480,-647],[-446,-648]],{gap:6.5}],
  ['palace','observatory-road',5.8,[[-537,-680],[-511,-683],[-483,-681],[-454,-691],[-427,-687],[-425,-652]],{gap:7}],
];

const GROWTH_BUILDINGS=500;
export const STARTER_CITY_DISTRICTS=neighborhoods.map(({id,x,z})=>({id,x,z,name:DISTRICT_PROFILES[id].name}));
export const STARTER_CITY_BRIDGE_PAIRS=[
  ['city-bohemian-garden-street-r-9','city-old-bridge-street-r-1'],
];

export function districtsOnMap(buildings){
  return STARTER_CITY_DISTRICTS.filter(district=>buildings.some(building=>
    building.id.startsWith(`city-${district.id}-`)&&
    Math.hypot(building.x-district.x,building.z-district.z)<125));
}

export function cityViewBounds(buildings){
  if(!buildings.length)return null;
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(const {x,z} of buildings){
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
  }
  return {x:(minX+maxX)/2,z:(minZ+maxZ)/2,
    halfX:Math.max(105,(maxX-minX)/2+95),halfZ:Math.max(105,(maxZ-minZ)/2+95)};
}

const randomFromSeed=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const describe=building=>({...building,...referenceFootprint(building.type,building.config)});
const layoutTerrain=normalizeLandscape();
const streets=neighborhoods.flatMap(({id,x,z,lanes})=>lanes.map(([name,width,points,plots={}])=>({
  id:`city-${id}-${name}`,district:id,width,plots,p:points.map(([dx,dz])=>[x+dx,z+dz]),
})));
const plannedStreets=lines=>lines.map(([district,name,width,p,plots])=>({
  id:`city-${district}-${name}`,district,width,plots,p,
}));
const newStreets=plannedStreets(extensions);
const growthStreets=plannedStreets(growth);
const quarterStreets=plannedStreets(BRIDGE_QUARTER_STREETS);
const infillStreets=plannedStreets([
  ['old','church-close',3.4,[[100,361],[106,346],[106,332],[108,322],[110,306.52]],
    {gap:.8,setback:-.7}],
  ['port','market-landing',7.7,[[-440,-43],[-431,-53],[-422,-59],[-413,-77]],
    {sides:[1],gap:.9,setback:-.6,floors:2}],
]);
const streetCorridors=roads=>roads.flatMap(({width,p})=>
  p.slice(1).map((b,i)=>boundedPolygon(segmentCorridor(p[i],b,width/2+.7))));
const corridors=streetCorridors(streets);
const placeStreets=new Map(BRIDGE_QUARTER_LOTS.map(({building,street})=>[building.id,street]));

function footprint({x,z,width,depth,rotation}){
  const c=Math.cos(rotation),s=Math.sin(rotation);
  return orientedRect(x,z,[c,-s],[s,c],width,depth);
}

function boundedPolygon(shape,id){
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(const [x,z] of shape){
    minX=Math.min(minX,x);minZ=Math.min(minZ,z);
    maxX=Math.max(maxX,x);maxZ=Math.max(maxZ,z);
  }
  return {id,shape,minX,minZ,maxX,maxZ};
}

function overlapsLot(shape,lots,ignoredId=null){
  const {minX,minZ,maxX,maxZ}=boundedPolygon(shape);
  // Keep the exact rotated-footprint test for the nearby candidates.
  const margin=.3;
  return lots.some(lot=>lot.id!==ignoredId&&lot.minX<=maxX+margin&&lot.maxX>=minX-margin&&
    lot.minZ<=maxZ+margin&&lot.maxZ>=minZ-margin&&convexOverlap(shape,lot.shape,.15));
}

function openRoadSegment(a,b,width,lots,landscape,bridges=[]){
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  if(!length)return true;
  const corridor=segmentCorridor(a,b,width/2+.15);
  if(overlapsLot(corridor,lots))return false;
  const nx=-dz/length,nz=dx/length,steps=Math.ceil(length);
  for(let step=0;step<=steps;step++){
    const t=step/steps;
    if(![-width/2,0,width/2].every(offset=>landscapeCellAllowed(landscape,
      a[0]+dx*t+nx*offset,a[1]+dz*t+nz*offset,bridges)))return false;
  }
  return true;
}

function arterialPlans(bridges){
  const plaza=[-463,-414],fork=[-467,-444],quay=[-354,210];
  const middle=bridges.find(bridge=>bridge.id==='keynlock-middle-bridge');
  const west=bridges.find(bridge=>bridge.id==='keynlock-west-bridge');
  const canal=bridges.find(bridge=>!bridge.fixed&&Math.hypot(bridge.x+3.5,bridge.z-254)<12);
  const ends=(bridge,signs)=>signs.map(sign=>bridgeWorld(bridge,sign*(bridge.span/2+8)));
  return [
    ['cargo-road',7.4,[quay,[-380,244],[-454,299],[-510,362],[-559,426],
      [-610,464],[-617,501],[-619,515],[-636,520]]],
    ['port-lane',5,[[-221,182],[-210,190],[-206,209]]],
    ['museum-avenue',6.8,middle&&west&&[quay,[-343,175],[-327,145],...ends(middle,[1,-1]),
      [-440,-43],[-473,-89],[-503,-135],...ends(west,[1,-1]),[-507,-333],[-512,-353]]],
    ['palace-boulevard',8,[plaza,fork,[-468,-462]]],
    ['terrace-road',5,[fork,[-507,-449],[-542,-439],[-556,-420],[-575,-423]]],
    ['old-town-crossing',3.2,canal&&[[-65,239],[-40,237],...ends(canal,[-1,1]),[25,255],[36,249]]],
  ].flatMap(([id,width,p])=>p?[{id:`city-arterial-${id}`,kind:'street',pavingType:'street',width,p}]:[]);
}

function cityArterials(roads,lots,landscape){
  const bridges=bridgeProfiles(landscape);
  const terrace='city-arterial-terrace-road',boulevard='city-arterial-palace-boulevard';
  const joinsRoad=point=>roads.some(road=>closestPointOnPath(road.p,...point).dist2<.01);
  return arterialPlans(bridges).filter(({id,width,p})=>
    joinsRoad(p.at(-1))&&(id===terrace||joinsRoad(p[0]))&&
    p.slice(1).every((b,i)=>openRoadSegment(p[i],b,width,lots,landscape,bridges))
  ).filter((road,_,accepted)=>road.id!==terrace||accepted.some(path=>path.id===boulevard));
}

function buildStreetLots(buildings,lanes,corridors,seedOffset){
  for(const {id,seed} of neighborhoods){
    const profile=DISTRICT_PROFILES[id],random=randomFromSeed(seed+seedOffset);
    for(const lane of lanes.filter(road=>road.district===id)){
      const {sides=[-1,1],gap=2.1,setback=0,floors}=lane.plots;
      const length=pathLength(lane.p);
      for(const side of sides){
        let cursor=5+random()*6,lot=0;
        while(cursor<length-4){
          const config=generateDistrictHouseConfig(random,profile);
          if(floors)config.floors=floors;
          const center=cursor+config.width/2;
          const p=pointOnPath(lane.p,center);
          const [tx,tz]=p.tangent;
          const nx=-tz*side,nz=tx*side;
          const distance=lane.width/2+config.depth*.44+1.7+setback+random()*1.8;
          const building=describe({id:`${lane.id}-${side<0?'l':'r'}-${lot+1}`,type:'custom-house',
            x:p.x+nx*distance,z:p.z+nz*distance,rotation:Math.atan2(-nx,-nz),config});
          const clear=center+config.width/2<length-3&&
            validateBuildingPlacement(building,buildings).valid&&
            landscapePlacementCheck(layoutTerrain,building).valid&&
            !overlapsLot(footprint(building),corridors);
          if(clear){buildings.push(building);lot++;}
          cursor+=clear?config.width+gap+random()*2.2:3.5;
        }
      }
    }
  }
}

function connectedGrowthStreets(roots,growth,lots){
  const open=growth.filter(({width,p})=>
    p.slice(1).every((b,i)=>openRoadSegment(p[i],b,width,lots,layoutTerrain)));
  const rootIds=new Set(roots.map(road=>road.id));
  const network=buildPedestrianNetwork({paths:[...roots,...open]});
  const visited=new Set(),frontier=network.edges.filter(edge=>rootIds.has(edge.sourceId)).map(edge=>edge.from);
  while(frontier.length){
    const id=frontier.pop();
    if(visited.has(id))continue;
    visited.add(id);
    for(const edgeId of network.nodes[id].edges){
      const edge=network.edges[edgeId];
      frontier.push(edge.from===id?edge.to:edge.from);
    }
  }
  const connectedIds=new Set(network.edges.filter(edge=>visited.has(edge.from)).map(edge=>edge.sourceId));
  return open.filter(road=>connectedIds.has(road.id));
}

function buildNeighborhoods(){
  const buildings=neighborhoods.flatMap(({id,x,z,landmark})=>{
    if(!landmark)return [];
    const [type,dx,dz,rotation]=landmark;
    return [describe({id:`city-${id}-landmark`,type,x:x+dx,z:z+dz,rotation})];
  });
  buildStreetLots(buildings,streets,corridors,0);
  const existingLots=buildings.map(building=>boundedPolygon(footprint(building)));
  const usableExtensions=newStreets.filter(({width,p})=>
    p.slice(1).every((b,i)=>openRoadSegment(p[i],b,width,existingLots,layoutTerrain)));
  const arterialRoads=arterialPlans(bridgeProfiles(layoutTerrain));
  const reservedRoads=streetCorridors([...usableExtensions,...arterialRoads]);
  buildStreetLots(buildings,usableExtensions,[...corridors,...reservedRoads],1709);

  const growthRoads=connectedGrowthStreets([...streets,...usableExtensions,...arterialRoads],growthStreets,
    buildings.map(building=>boundedPolygon(footprint(building))));
  const baseCount=buildings.length;
  buildStreetLots(buildings,growthRoads,[...corridors,...reservedRoads,...streetCorridors(growthRoads)],4231);
  const candidates=buildings.splice(baseCount);
  // Select lots across the full street system to distribute the expansion.
  if(candidates.length<=GROWTH_BUILDINGS)buildings.push(...candidates);
  else for(let i=0;i<GROWTH_BUILDINGS;i++){
    const index=Math.floor((i+.5)*candidates.length/GROWTH_BUILDINGS);
    buildings.push(candidates[index]);
  }
  const oldRoads=[...corridors,...reservedRoads,...streetCorridors(growthRoads)];
  const quarterCorridors=streetCorridors(quarterStreets);
  const landmarkLots=[];
  for(const {building} of BRIDGE_QUARTER_LOTS){
    const item=describe(building);
    if(validateBuildingPlacement(item,landmarkLots).valid&&landscapePlacementCheck(layoutTerrain,item).valid&&
      !overlapsLot(footprint(item),[...oldRoads,...quarterCorridors]))landmarkLots.push(item);
  }
  const retained=buildings.filter(item=>validateBuildingPlacement(item,landmarkLots).valid&&
    !overlapsLot(footprint(item),quarterCorridors));
  buildings.splice(0,buildings.length,...retained,...landmarkLots);
  const protectedRoads=[...oldRoads,...quarterCorridors,...streetCorridors(infillStreets)];
  const lots=buildings.map(building=>boundedPolygon(footprint(building)));
  const infillRoads=infillStreets.filter(({p,width})=>
    p.slice(1).every((b,i)=>openRoadSegment(p[i],b,width,lots,layoutTerrain)));
  buildStreetLots(buildings,infillRoads,[...protectedRoads,...streetCorridors(infillRoads)],7409);
  return {buildings,growthRoads,infillRoads};
}

let starterLayout;
const starter=()=>starterLayout??=buildNeighborhoods();

export function starterCity(){
  const {buildings}=starter();
  // Connect bridge approaches and the main buildings before individual lots.
  const anchors=[['port',-309,144],['bohemian',-115,222],['old',15,285],
    ['arts',-514,-346],['upper',-588,-453],['palace',-466,-495],['industrial',-647,513]];
  const first=anchors.map(([district,x,z])=>buildings.filter(item=>item.id.startsWith(`city-${district}-`))
    .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]);
  return [...first,...buildings.filter(building=>!first.includes(building))]
    .map(({id,type,x,z,rotation,config})=>({id,type,x,z,rotation,...(config?{config:{...config}}:{})}));
}

export function starterCityStreets(buildings,landscape){
  const lots=buildings.map(building=>boundedPolygon(footprint(building),building.id));
  const buildingsByDistrict=new Map();
  for(const building of buildings){
    const district=/^city-([a-z]+)-(?!\d)/.exec(building.id)?.[1];
    if(!district)continue;
    if(!buildingsByDistrict.has(district))buildingsByDistrict.set(district,[]);
    buildingsByDistrict.get(district).push(building);
  }
  if(!buildingsByDistrict.size)return [];
  const {growthRoads,infillRoads}=starter();
  const hasBridgeQuarter=buildings.some(building=>building.id.startsWith('city-port-bridge-row-'));
  const occupiedInfill=infillRoads.filter(road=>buildingsByDistrict.get(road.district)
    ?.some(building=>building.id.startsWith(`${road.id}-`)));
  const roads=[...streets,...newStreets,...growthRoads,...occupiedInfill,
    ...(hasBridgeQuarter?quarterStreets:[])].flatMap(({id,district,width,p})=>{
    if(!buildingsByDistrict.get(district)?.some(building=>closestPointOnPath(p,building.x,building.z).dist2<22**2))return [];
    const sections=[];
    let current=[];
    for(let i=1;i<p.length;i++){
      const a=p[i-1],b=p[i];
      const clear=openRoadSegment(a,b,width,lots,landscape);
      if(clear){if(!current.length)current.push(a);current.push(b);}
      if((!clear||i===p.length-1)&&current.length){
        if(pathLength(current)>=8)sections.push({id:`${id}-${sections.length+1}`,lane:id,kind:'street',pavingType:'street',width,p:current});
        current=[];
      }
    }
    return sections;
  });
  const roadsByLane=new Map();
  for(const road of roads){
    if(!roadsByLane.has(road.lane))roadsByLane.set(road.lane,[]);
    roadsByLane.get(road.lane).push(road);
  }
  const arterials=cityArterials(roads,lots,landscape);
  const access=buildings.flatMap(building=>{
    if(!building.id.startsWith('city-'))return [];
    const {x,z}=buildingEntrance(building);
    const angle=building.rotation||0,fx=Math.sin(angle),fz=Math.cos(angle);
    const lane=building.id.match(/^(.*)-[lr]-\d+$/)?.[1];
    const placeStreet=hasBridgeQuarter?placeStreets.get(building.id):null;
    const roadsNearHouse=placeStreet?(roadsByLane.get(placeStreet)||[]):lane?(roadsByLane.get(lane)||[]):
      roads.filter(road=>building.id.startsWith(`${road.lane}-`));
    const approach=roadsNearHouse
      .map(road=>closestPointOnPath(road.p,x,z))
      .filter(point=>point.dist2<(placeStreet?29:19)**2&&(point.x-x)*fx+(point.z-z)*fz>1)
      .sort((a,b)=>a.dist2-b.dist2)
      .find(point=>{
        const corridor=segmentCorridor([x,z],[point.x,point.z],.55);
        if(overlapsLot(corridor,lots,building.id))return false;
        const steps=Math.ceil(Math.sqrt(point.dist2));
        for(let i=0;i<=steps;i++){
          const t=i/steps;
          if(!landscapeCellAllowed(landscape,x+(point.x-x)*t,z+(point.z-z)*t,[]))return false;
        }
        return true;
      });
    return approach?[{id:`frontage-${building.id}`,buildingId:building.id,kind:'path',
      pavingType:'walk',width:1.2,p:[[x,z],[approach.x,approach.z]]}]:[];
  });
  return [...roads,...arterials,...access];
}
