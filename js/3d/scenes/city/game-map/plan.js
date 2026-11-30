import {closestPointOnPath} from '../js/street/road-geometry.js';
import {isInMouthCutout,joinRiverAndCanal} from './shoreline.js';

// Percent coordinates match the illustrated map and the campaign's anchors.
export const WIDTH=1000,DEPTH=WIDTH*941/1672;
export const toWorld=([u,v])=>[u*WIDTH/100-WIDTH/2,v*DEPTH/100-DEPTH/2];
export const toMap=([x,z])=>[(x/WIDTH+.5)*100,(z/DEPTH+.5)*100];
export const WATER_LEVEL=-.92;
export const BUILDING_SCALE=1.3;
export const tileKey=(x,z,size)=>Math.floor(x/size+.5)+':'+Math.floor(z/size+.5);

export function bankZAt(bank,x){
  const i=bank.findIndex(([u])=>u>x);
  if(i<1)return null;
  const [a,b]=bank[i-1],[c,d]=bank[i];
  return b+(d-b)*(x-a)/(c-a);
}

function roundWaterway(points,inset){
  const result=[points[0]];
  const distance=(a,b)=>Math.hypot((a[0]-b[0])*WIDTH/100,(a[1]-b[1])*DEPTH/100);
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1];
    const before=distance(a,b),after=distance(b,c);
    const turn=Math.abs((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]))*
      WIDTH*DEPTH/(10000*before*after);
    if(turn<.06){result.push(b);continue;}
    const cut=Math.min(inset,before*.35,after*.35);
    const start=b.map((value,index)=>value+(a[index]-value)*cut/before);
    const end=b.map((value,index)=>value+(c[index]-value)*cut/after);
    for(let sample=0;sample<=5;sample++){
      const t=sample/5,s=1-t;
      result.push(b.map((value,index)=>s*s*start[index]+2*s*t*value+t*t*end[index]));
    }
  }
  result.push(points.at(-1));
  return result;
}

export const northBank=roundWaterway([[-30,92],[-20,93],[0,93],[5,89],[12,85],[19,84],[27,82],[37,83],[48,84],
  [56,82],[64,82],[64.37,82.185],[66,83],[66.45,83.6],[69,87],[78,85],[89,85],
  [96,83],[100,82],[120,82],[130,81]],20);
export const southBank=roundWaterway([[-30,101],[-20,100],[0,100],[8,97],[18,96],[27,96],[39,97],[51,96],[63,98],
  [76,98],[87,96],[100,94],[120,94],[130,93]],20);
export const canalWidth=20;
export const canalQuays=roundWaterway([[130,20.9],[120,22.1],[100,23.3],[96,24],[91,29.3],[87,33.6],
  [82,35.1],[76,36.5],[71.3,38.8],[70.6,43],[69.2,50],[68.4,57],[67.4,66],
  [66.1,75],[65.43,82.72]],12);
export const freightCanal=[...canalQuays,[65.1,86.4]];
const [northShore,southShore]=[northBank,southBank].map(bank=>bank.map(toWorld));
const canalPath=freightCanal.map(toWorld);
export const {edges:waterEdges,mouth:canalMouth}=joinRiverAndCanal(northShore,southShore,canalPath,canalWidth/2);

export function isDryLand(x,z,margin=1.3){
  const near=bankZAt(northShore,x),far=bankZAt(southShore,x);
  return near!==null&&far!==null&&(z<near-margin||z>far+margin)&&
    closestPointOnPath(canalPath,x,z).dist2>(canalWidth/2+margin)**2&&
    !canalMouth.some(corner=>isInMouthCutout(corner,x,z,margin));
}

export const sites={
  lair:[27.45,23.1], palace:[68.3,6.3], gallery:[44.4,39.7], museum:[57.1,41.1],
  theater:[19.4,43], market:[37.6,78], clock:[32.4,61.3], oldSquare:[25,77],
  warehouse:[58.7,78], factory:[85.8,41.9],
  church:[44.7,76.8],tower:[41.7,12.5],
};

const [palaceX,palaceZ]=toWorld(sites.palace),[hallX,hallZ]=toWorld(sites.clock);
export const palaceYaw=Math.atan2(hallX-palaceX,hallZ-palaceZ);
export const palaceRight=[Math.cos(palaceYaw),-Math.sin(palaceYaw)];
export const palaceFront=[-palaceRight[1],palaceRight[0]];
export const palacePoint=(side,depth)=>[
  palaceX+side*palaceRight[0]+depth*palaceFront[0],
  palaceZ+side*palaceRight[1]+depth*palaceFront[1],
];
export const palaceLocal=(x,z)=>{
  const dx=x-palaceX,dz=z-palaceZ;
  return [dx*palaceRight[0]+dz*palaceRight[1],dx*palaceFront[0]+dz*palaceFront[1]];
};
export const palaceGateDepth=138;
const palaceGate=toMap(palacePoint(0,palaceGateDepth));

export const districts=[
  ['upper',23,12],['palace',...toMap(palacePoint(0,66))],['arts',46,47],['bohemian',13.5,47],
  ['old',33.8,66],['industrial',86.5,53],['port',76,78],
];

const upperCrossing=closestPointOnPath(canalPath,414,-117);
const crossingPoint=offset=>{
  const {x,z,tangent:[dx,dz]}=upperCrossing;
  return [(x+dz*offset)/WIDTH*100+50,(z-dx*offset)/DEPTH*100+50];
};
export const upperCanalBridge=[crossingPoint(-16.2),crossingPoint(16.2),6.3];

// Roads that run into a bridge are split at the quays. The ends meet a
// single bridge mesh exactly, including the smaller freight crossings.
export const bridges=[
  [[27,82],[27,96],12,'river'],[[66.3,56.8],[70.5,56.8],8.6],[[65.2,69],[69.1,69],7.5],
  upperCanalBridge,
  [[86,85],[86,96.1818],10,'river'],
];

export const avenues=[
  [10,[[0,38],[6,33],[14,33],[21,37],[28,39],[34,34],[43,24],[53,16],palaceGate]],
  [9,[[27,82],[27,78.8],[28,78],[34,74.2],[43,70.6],[46,69.8],[51,68],[57,61],[61,55],[65,49],[69,38],[68,34],[59,29],palaceGate]],
  [8,[[0,66],[7,59],[13,54],[21,54],[27,53],[36,54],[47,53],[58,53],[64,55],[65.2,56.8],[66.3,56.8]]],
  [7.2,[[70.5,56.8],[77,57],[85,58],[94,58],[100,56]]],
  [6.6,[[43,70.6],[46.4,70.8],[48.9,73.4],[52,76],[55,74.6],[61.5,73.8],[63.45,74.2],[64.1,69],[65.2,69]]],
  [7,[[69.1,69],[77,69],[85,70],[94,71],[100,70]]],
  [7,[[70.7,69],[70.1,73.7],[69.6,76.9],[69.2,80],[77,81.5],[86,81.7],[94,80],[100,77]]],
  [6,[[0,89],[9,85],[19,83],[27,82],[36,81],[44.8,82.8],[48,82.9],[59,81.45],[63.35,81.1],[63.3,78.6],[63.45,74.2]]],
  [6,[[-14,108],[0,103.7],[8,100],[17,98.8],[25,98.6],[27,99.55],[30,99.05],[37,99.2],[53,98.5],[65,100.3],[82,100.1],[86,99.4],[93,98],[100,97.5],[112,97],[120,100.5]]],
  [6,[[6,33],[8,23],[13,14],[16,3]]],
  [6,[[14,33],[18,26],[24.5,28.6],[29,30.3],[34,34]]],
  [4.4,[[18,26],[20.8,25.9],[21.9,22.4],[22.7,17.1],[27.5,15.3],[31.6,17.2],[33.4,22.4],[32.4,27.5],[29,30.3]]],
  [6,[[28,39],[29,50],[27,53],[30,58.1],[39,58.1],[47,62],[53,65]]],
  [6,[[43,24],[49.7,31],[51.3,42.8],[50.5,46.7],[47,53]]],
  [5.5,[[51,68],[45,64],[41,59.075]]],
  [5.5,[[28,78],[24,72],[18,69],[11,64],[7,59]]],
  [6,[[85,58],[82,48],[79.2,46.2],[78.8,39.2]]],
  [6,[[77,69],[76,63],[77,57],[76,48],[74,43],[75,40.6],[78.8,39.2]]],
  [6,[[86,81.7],[85,70],[89,64],[94,58],[95,47],[97,40]]],
  [5,[[3,45],[8,48],[13,54],[14,63],[24,72]]],
  [5,[[21,37],[16.9,38],[16.15,41],[16.15,45],[16.8,48.2],[19.4,50],[21,54],[20,62],[18,69]]],
  [5,[[95,11],[95,18],crossingPoint(-32),upperCanalBridge[0]]],
  [5,[upperCanalBridge[1],crossingPoint(29),[91,34]]],
  [5.2,[[68,34],[74,31],[76,29],[76,26],[80,19],[85,12],[91,8],[95,11]]],
  [4.5,[[42.31,81+1.8*(42.31-36)/8.8],[42.31,78.4],[42.31,74.5],[40,71.8]]],
  [4.8,[[7,59],[5.4,64.6],[3.9,71.3],[4.1,78.2],[6,86.333333]]],
  [7.2,[[86,81.7],[86,85]]],
  [7.2,[[86,96.1818],[86,99.4],[86.4,101.3],[87,103.033333]]],
  [9,[[27,96],[27,99.55]]],
  [6,[[91,34],[98,29],[101.7,32.7],[107,33]]],
];

// Each block defines its own street wall. Irregular rows follow the older
// streets while the ridge has wider townhouses and enclosed gardens.
export const blocks=[
  ['upper',[[2,17],[5,8],[13,4],[11,16],[8,23],[3,27]]],
  ['upper',[[17,3],[27,3],[28,13],[18,16],[13,19]]],
  ['upper',[[29,3],[39,3],[42,14],[33,23],[30,16]]],
  ['upper',[[41,3],[51,3],[54,11],[46,18]]],
  ['upper',[[10,21],[13,16],[19,19],[22,24],[16,30],[12,26]]],
  ['upper',[[32,24],[42,16],[41,23],[34,31],[31,31]]],
  ['upper',[[18.4,18.9],[23.7,17.9],[23.1,22.5],[20.9,25.3],[18.4,25.2],[20.2,22.1]]],
  ['upper',[[24,18.4],[28.7,17.9],[30.9,20],[29.4,21.5],[24.6,21.1]]],
  ['upper',[[29.6,21.6],[31,20.2],[32,23.8],[31.1,27.9],[29.4,29.8],[29.8,26.1]]],
  ['upper',[[21.7,25.4],[23.6,24.4],[25.1,24.4],[25.5,27.7],[24.3,28.1],[22.3,27.3]]],
  ['upper',[[53,4],[60,3],[64,6],[60,10],[55,13]]],
  ['bohemian',[[2,38],[7,35],[13,35],[16,40],[12,47],[7,46],[3,43]]],
  ['bohemian',[[15,35],[20,39],[18,46],[22,51],[14,52],[11,47]]],
  ['bohemian',[[21,39],[28,40],[28,49],[25,52],[21,47]]],
  ['bohemian',[[2,46],[8,49],[12,55],[8,57],[2,63]]],
  ['bohemian',[[8,59],[14,55],[20,55],[18,63],[13,65]]],
  ['arts',[[34,34],[42,27],[47,32],[48,39],[40,44],[33,43]]],
  ['arts',[[52,22],[57,17],[63,15],[67,22],[64,31],[54,33]]],
  ['arts',[[53,34],[62,32],[66,37],[62,45],[55,44]]],
  ['arts',[[53,46],[60,46],[63,48],[59,53],[52,52]]],
  ['arts',[[30,45],[36,45],[37,51],[30,51]]],
  ['old',[[17,57],[24,56],[28,59],[27,65],[22,67],[18,63]]],
  ['old',[[29,55],[38,55],[38,59],[30,61]]],
  ['old',[[31,62],[39,61],[44,64],[42,69],[36,70],[29,68]]],
  ['old',[[39,55],[48,55],[56,54],[57,59],[53,64],[47,61],[41,59]]],
  ['old',[[44,66],[50,68],[43,72],[36,73],[35,71]]],
  ['old',[[9,67],[17,70],[23,73],[21,79],[14,82],[6,85],[1,88],[4,78]]],
  ['old',[[23,67],[27,65],[32,70],[29,75],[26,77],[24,72]]],
  ['old',[[4,67],[8,64],[12,66],[10,74],[4,79]]],
  ['old',[[51,70],[55,65],[59,59],[63,55],[65,59],[63,67],[58,73]]],
  ['palace',[[62,5],[69,3],[69,12],[66,18],[63,16]]],
  ['palace',[[91,5],[95,5],[99,10],[97,19],[92,23],[90,17]]],
  ['palace',[[88,22],[93,19],[95,23],[91,29],[87,31],[84,28]]],
  ['palace',[[66,24],[68,19],[72,22],[71,29],[67,36],[63,36]]],
  ['industrial',[[75,39],[81,37],[84,40],[82,46],[76,45]]],
  ['industrial',[[72,50],[75,45],[81,49],[82,55],[75,55]]],
  ['industrial',[[78,59],[85,60],[85,67],[78,67],[76,63]]],
  ['industrial',[[73,59],[75,59],[75,68],[69,68],[70,64]]],
  ['industrial',[[91,38],[96,32],[98,37],[95,45],[89,47]]],
  ['industrial',[[96,46],[100,43],[100,54],[95,56]]],
  ['industrial',[[90,59],[94,60],[100,59],[99,68],[91,68],[88,64]]],
  ['port',[[69.5,72],[74,71],[76,77],[72,79],[69,79]]],
  ['port',[[77,72],[83,72],[84,79],[78,79]]],
  ['port',[[88,72],[96,72],[95,77],[90,80],[87,78]]],
  ['port',[[57,65],[62,62],[64,67],[63,73],[58,75],[53,73]]],
  ['port',[[58,79],[63,77],[64,80],[59,81]]],
  ['upper',[[10,96.8],[16,96],[20,97],[14,99],[8,99]]],
  ['bohemian',[[68,98.6],[74,98.3],[80,97.7],[85,97.8],[86,100],[72,100]]],
];

export const rail=[[100,27],[97,35],[97,48],[98.5,59],[98,67],[94,75],[88,79],[79,80],[75.7,80.55],[72.2,80.55]];
export const railSiding=[[79,80],[76.7,81.65],[73.1,81.65]];

export const seeded=initial=>{
  let state=initial;
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
};

