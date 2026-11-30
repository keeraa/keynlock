import {bankZAt,bridges,northBank,toWorld} from './plan.js';
import {bridgeLayout} from './bridges.js';
import {bridgeMarketStreet,harborServiceRoads,mainStreets,palaceWalk,squares} from './places.js';
import {pointOnPath} from '../js/street/road-geometry.js';

const square=id=>squares.find(place=>place.id===id);
const [mx,mz]=square('oldSquare').center;
const [tx,tz]=square('theater').center;
const riverwalk=harborServiceRoads[1].path.slice(2);
const shore=northBank.map(toWorld);
const quay=x=>[x,bankZAt(shore,x)-3.9];
const warehouseRoad=mainStreets[7].path.slice(6,9);
const warehouseStart=pointOnPath(warehouseRoad,107);

export const streetLifeRoutes=[
  {name:'Рынок и ратуша',path:[[mx-21,mz+2],[mx-9,mz+4],[mx+7,mz+3],[mx+17,mz+2],
    ...bridgeMarketStreet.path],count:12,pace:1.38,wait:3.8},
  {name:'Театр',path:[[tx-21,tz-2],[tx-8,tz+5],[tx+4,tz+4],[tx+21,tz-3]],count:7,pace:1.19,wait:4.7},
  {name:'Логово',path:[...square('lair').path,[-274,-124.7]],count:5,pace:1.18,wait:3},
  {name:'Дворцовая аллея',path:palaceWalk.path,count:7,pace:1.26,wait:4.3},
  {name:'Галерея',path:square('gallery').path,count:5,pace:1.23,wait:4},
  {name:'Музей',path:square('museum').path,count:4,pace:1.26,wait:3.4},
  {name:'Фабричная улица',path:[...square('factory').path,[329,5.6],[342,30]],count:6,pace:1.38,wait:2.5},
  {name:'Старая набережная',path:mainStreets[7].path.slice(4,8),count:9,pace:1.24,wait:2.8},
  {name:'Восточная набережная',path:riverwalk,count:11,pace:1.42,wait:2.2,porter:true},
  {name:'Портовая тележка',path:[quay(435),quay(452),quay(469),quay(485),quay(500),quay(522)],
    count:1,pace:1.04,wait:5,cart:true},
  {name:'Тележка у склада',path:[[warehouseStart.x,warehouseStart.z],...warehouseRoad.slice(1)],
    count:1,pace:1.08,wait:4,cart:true},
  ...bridges.map((entry,index)=>{
    const bridge=bridgeLayout(entry);
    const {ax,az,dx,dz,length}=bridge;
    const path=[-4,0,length,length+4].map(distance=>[ax+dx*distance,az+dz*distance]);
    return {name:`Мост ${index+1}`,path,bridge,count:entry[3]==='river'?10:6,pace:1.32,wait:2.6};
  }),
];

export function streetLifeHeight(surfaceHeight,bridge,x,z){
  if(bridge){
    const distance=(x-bridge.ax)*bridge.dx+(z-bridge.az)*bridge.dz;
    if(distance>=-1e-6&&distance<=bridge.length+1e-6)return bridge.deckHeight(distance)+.025;
  }
  return surfaceHeight(x,z);
}

export function roundStreetPath(path,{cornerCut=.92,closed=false}={}){
  const first=closed?0:1,last=closed?path.length:path.length-1;
  const steps=closed?[]:[path[0]];
  for(let i=first;i<last;i++){
    const a=path.at(i-1),b=path[i],c=path[(i+1)%path.length];
    const toward=(end)=>{
      const distance=Math.hypot(end[0]-b[0],end[1]-b[1]);
      const t=Math.min(.32,cornerCut/(distance||1));
      return b.map((value,j)=>value+(end[j]-value)*t);
    };
    const before=toward(a),after=toward(c);
    steps.push(before,b.map((value,j)=>(before[j]+2*value+after[j])*.25),after);
  }
  steps.push(closed?steps[0]:path.at(-1));
  return steps;
}
