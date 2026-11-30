import {closestPointOnPath,convexOverlap,segmentCorridor} from '../js/street/road-geometry.js';
import {isDryLand} from './plan.js';

export function planHouseFronts(houses,streets,reserved){
  const obstacles=[...reserved,...houses.map(house=>house.lot)];
  const access=[];

  function approach(house,yaw,range){
    const {x,z,d,lot}=house,fx=Math.sin(yaw),fz=Math.cos(yaw),front=d/2+.32;
    const entry=[x+fx*front,z+fz*front];
    const options=streets.map(({path})=>closestPointOnPath(path,...entry))
      .filter(point=>point.dist2<=range*range&&(point.x-x)*fx+(point.z-z)*fz>=front-.15)
      .sort((a,b)=>a.dist2-b.dist2);
    for(const {x:px,z:pz,dist2} of options){
      if(dist2<1)return {path:null};
      const end=[px,pz],route=segmentCorridor(entry,end,.48);
      if(obstacles.some(other=>other!==lot&&convexOverlap(route,other)))continue;
      if(![0,.33,.66,1].every(t=>isDryLand(entry[0]+(px-entry[0])*t,entry[1]+(pz-entry[1])*t,.25)))continue;
      return {path:[entry,end]};
    }
    return null;
  }

  for(const house of houses){
    const {yaw,x,z}=house;
    // Favor the camera side of a lot when its entrance can still reach a street.
    const towardView=Math.cos(yaw)*(770-z)-Math.sin(yaw)*x;
    const alternate=!house.partyWalls&&towardView<-35?approach(house,yaw+Math.PI,24):null;
    if(alternate)house.yaw=yaw+Math.PI;
    const entry=alternate??(house.district==='old'&&!house.outskirts?approach(house,yaw,11):null);
    if(entry?.path)access.push(entry.path);
  }
  return access;
}
