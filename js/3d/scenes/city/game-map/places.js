import {closestPointOnPath,orientedRect,segmentCorridor} from '../js/street/road-geometry.js';
import {avenues,bankZAt,BUILDING_SCALE,northBank,palaceFront,palaceGateDepth,palacePoint,palaceRight,palaceYaw,sites,toWorld} from './plan.js';

export const landmarks=[
  {site:'palace',model:'palace',scale:2.52,yaw:palaceYaw},
  {site:'museum',model:'museum',scale:1.90,yaw:0},
  {site:'theater',model:'theater',scale:1.32,yaw:0},
  {site:'clock',model:'townhall',scale:1.32,yaw:0},
  {site:'church',model:'church',scale:1.46,yaw:Math.PI},
  {site:'tower',model:'tower',scale:1.14,yaw:0},
];

export const lairNeighbors=[
  [23.62,21.66,10.5,8,-.09],[23.62,24.2,11,9,.13],
  [23.8,18.6,11.5,8.4,.20],[27.5,17.5,10.5,8,0],
  [23.6,30.2,10.5,8,0],[31.59,21.48,10.5,9,.18],[31.24,24.18,11,8,.14],
];

const palaceRect=(side,depth,w,d)=>orientedRect(...palacePoint(side,depth),palaceRight,palaceFront,w,d);
export const palaceGrounds=palaceRect(0,23,194,190);
export const palaceGardenJunction=86;
export const palaceGardens=[-1,1].map(side=>{
  const local=(x,z)=>palacePoint(side*58+x,palaceGardenJunction+z);
  const w=46,d=44;
  return {local,w,d,bounds:palaceRect(side*58,palaceGardenJunction,w,d)};
});

const monumentYaw=-.43,monumentCos=Math.cos(monumentYaw),monumentSin=Math.sin(monumentYaw);
export const mountainMonument={
  x:-135,z:-399,yaw:monumentYaw,
  bounds:orientedRect(-135,-399,[monumentCos,-monumentSin],[monumentSin,monumentCos],61,48),
};

// Each square starts beside the entrance and has a link to a major street.
const places=[
  ['lair','upper',42,36,37,11,30,[[24.5,28.6]]],
  ['gallery','arts',77,38,64,24,38,[[46.2,48.3],[47,53]]],
  ['museum','arts',50,42,55,25,41,[[57.4,49.1],[58,53]]],
  ['theater','bohemian',31,39,49,20,37,[[19.4,50],[21,54]]],
  ['market','old',65,20,48,10,19,[[36,81]]],
  ['clock','old',28,23,28,13,23,[[34.15,65.2],[34.5,65.2]]],
  ['oldSquare','old',25,17,48,32,0,[[28,78]]],
  ['warehouse','port',62,22,43,6.5,18.6,[[59,81.45]]],
  ['factory','industrial',86,32,50,14,30,[[85,47],[82,48]]],
  ['church','old',29,43,30,13,-36,[[43,70.6]]],
  ['tower','upper',19,20,24,14,21,[[41.7,17.5],[42.7,21.4],[43,24]]],
];

export const squares=places.map(([id,district,w,d,plazaWidth,plazaDepth,offset,entrance])=>{
  const [x,z]=toWorld(sites[id]),center=[x,z+offset];
  const scale=id==='oldSquare'?1:BUILDING_SCALE;
  return {id,district,center,
    building:orientedRect(x,z,[1,0],[0,1],w*scale,d*scale),
    area:orientedRect(...center,[1,0],[0,1],plazaWidth,plazaDepth),
    path:[center,...entrance.map(toWorld)],width:3.8,
    pad:{x,z,rx:w*scale/2+6,rz:d*scale/2+5}};
});
const [palaceX,palaceZ]=palacePoint(0,0);
const palaceCourtDepth=61,palaceCourtHalfDepth=10;
const palaceCenter=palacePoint(0,palaceCourtDepth);
export const palaceWalkStart=palaceCourtDepth+palaceCourtHalfDepth;
squares.push({id:'palace',district:'palace',center:palaceCenter,
  building:palaceRect(0,0,148,100),area:palaceRect(0,palaceCourtDepth,62,palaceCourtHalfDepth*2),
  path:[palaceCenter,palacePoint(0,54)],width:3.8,pad:{x:palaceX,z:palaceZ}});

export const bridgeMarketStreet={district:'old',width:6.5,path:[
  ...[[28,78],[29.65,75],[30.45,71.4],[31.05,68.5]].map(toWorld),squares.find(({id})=>id==='clock').center,
]};
const shore=northBank.map(toWorld);
const quayPoint=x=>[x,bankZAt(shore,x)-3.9];
export const harborWarehouses=[
  [416,181,14,6.8,7.7,'#a48469','#62716b'],
  [437,178,18,7.5,9.3,'#ac9476','#596e6b'],
  [459,174.8,15,7.2,7.9,'#a08069','#67676b'],
  [486,170.8,20,8.2,10.3,'#a98b71','#5b686b'],
  [511,165.8,17,8,8.6,'#ab937b','#66716d'],
  [532,164.7,16,8.6,7.4,'#9b826a','#5c6969'],
].map(([x,z,w,d,height,plasterColor,roofColor])=>{
  const yaw=-Math.atan2(bankZAt(shore,x+9)-bankZAt(shore,x-9),18);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return {x,z,w,d,height,yaw,plasterColor,roofColor,bounds:orientedRect(x,z,[c,-s],[s,c],w,d)};
});
const portRoad=avenues[6][1].map(toWorld);
const harborApproach=closestPointOnPath(portRoad,400,173.65);
export const harborServiceRoads=[
  [toWorld([100,77]),[523,151.75],[550,151.8],quayPoint(550)],
  [[harborApproach.x,harborApproach.z],quayPoint(400),...[423,445,470,488,515,535,550].map(quayPoint)],
].map(path=>({path,width:3.8,district:'port'}));
export const quayStairs=[{x:-257,width:5.7},{x:91,width:4.4}].map(stair=>({...stair,z:bankZAt(shore,stair.x)}));
export const freightYard=orientedRect(264,173,[1,0],[0,1],88,28);
export const warehouseApron=orientedRect(86,173.5,[1,0],[0,1],70,11);
export const palaceWalk={district:'palace',surface:'street',width:12,path:[palacePoint(0,palaceGateDepth),palaceCenter]};
export const mainStreets=[...avenues.map(([width,path])=>({width,path:path.map(toWorld)})),bridgeMarketStreet,palaceWalk];
export const placeStreets=[
  ...squares.map(({district,path,width})=>({district,path,width})),
  ...palaceGardens.map(({local})=>({district:'palace',width:4.6,path:[palacePoint(0,palaceGardenJunction),local(0,0)]})),
  {district:'old',width:3.65,path:[[quayStairs[0].x,quayStairs[0].z-2.6],[-257,167],squares.find(({id})=>id==='oldSquare').center]},
  {district:'port',width:5,path:[[249,173],toWorld([77,81.5]),[265,186],[262,bankZAt(shore,262)-.5]]},
  ...harborServiceRoads,
];
export const streetReserves=streets=>streets.flatMap(({width=2.7,path})=>
  path.slice(1).map((end,i)=>segmentCorridor(path[i],end,width/2+.72)));
