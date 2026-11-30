import {pathLength,pointOnPath} from '../js/street/road-geometry.js';
import {toWorld} from './plan.js';
import {roundStreetPath} from './street-life-plan.js';

export const carriageRoutes=[
  {count:2,points:[[7,59],[13,54],[21,54],[20,62],[18,69],[11,64]]},
  {count:2,points:[[77,57],[85,58],[94,58],[89,64],[85,70],[77,69],[76,63]]},
  {count:2,points:[[14,33],[21,37],[28,39],[34,34],[29,30.3],[24.5,28.6],[18,26]]},
].map(({count,points})=>{
  const rounded=roundStreetPath(points.map(toWorld),{cornerCut:2.2,closed:true});
  return {count,path:rounded,length:pathLength(rounded)};
});

export function carriagePoint({path,length},distance){
  const {x,z,tangent:[dx,dz]}=pointOnPath(path,(distance%length+length)%length);
  return {x,z,dx,dz};
}
