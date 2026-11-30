import {closestPointOnPath,convexOverlap,segmentCorridor} from '../js/street/road-geometry.js';
import {isDryLand} from './plan.js';
import {mainStreets,streetReserves} from './places.js';

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

function clearLane(a,b,plots){
  for(const t of [0,.25,.5,.75,1]){
    if(!isDryLand(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,1.7))return false;
  }
  const strip=segmentCorridor(a,b,2.07);
  return !plots.some(plot=>convexOverlap(plot,strip));
}

export function connectLocalStreets(rows,plots,existing=[]){
  const streets=rows.filter(({path:[a,b]})=>clearLane(a,b,plots));
  const foundation=[...mainStreets,...existing];
  const network=[...foundation,...streets].map(({path})=>path);
  const links=[];
  for(const {district,path} of [...streets,...existing])for(const end of [path[0],path.at(-1)]){
    let best=null;
    for(const road of network){
      if(road===path)continue;
      const contact=closestPointOnPath(road,...end);
      if(contact.dist2<.20**2){best=null;break;}
      if(contact.dist2>35**2||contact.dist2>=(best?.dist2??Infinity))continue;
      const target=[contact.x,contact.z];
      if(clearLane(end,target,plots))best={target,dist2:contact.dist2};
    }
    if(best&&!links.some(link=>link.path.some(point=>distance(point,end)<1.8)))links.push({district,path:[end,best.target]});
  }
  // A generated frontage belongs to the network only when it can reach
  // a planned street, square or alley. Discard standalone strips of paving.
  const reachable=streetReserves(foundation);
  const pending=[...streets,...links].map(street=>({street,reserves:streetReserves([street])}));
  const connected=[];
  let changed=true;
  while(changed){
    changed=false;
    for(let i=pending.length-1;i>=0;i--){
      const {street,reserves}=pending[i];
      if(!reserves.some(strip=>reachable.some(other=>convexOverlap(strip,other))))continue;
      connected.push(street);
      reachable.push(...reserves);
      pending.splice(i,1);
      changed=true;
    }
  }
  return existing.concat(connected);
}
