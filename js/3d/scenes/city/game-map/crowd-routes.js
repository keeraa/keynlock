import {isDryLand} from './plan.js';
import {mainStreets,squares} from './places.js';
import {streetLifeRoutes} from './street-life-plan.js';

export const extraResidents=1292;

export function planCrowdRoutes(streets){
  const plazas=streetLifeRoutes.slice(0,2).map(({path},i)=>({
    path:i===0?path.slice(0,5):path,width:5,plaza:true,
  }));
  const routes=[];
  let total=0;
  for(const {path,width=2.7,plaza} of [...plazas,...mainStreets,...streets]){
    const lane=Math.min(1.65,Math.max(.38,width/2-.68));
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],span=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(span<3.8)continue;
      const dx=(b[0]-a[0])/span,dz=(b[1]-a[1])/span;
      const [x,z]=a;
      const steps=Math.ceil(span/3.1);
      let start=-1;
      const safe=distance=>{
        const px=x+dx*distance,pz=z+dz*distance;
        if(px<-505||px>552||pz<-305||pz>284)return false;
        const edge=lane+.34;
        return isDryLand(px-dz*edge,pz+dx*edge,.46)&&isDryLand(px+dz*edge,pz-dx*edge,.46);
      };
      for(let step=0;step<=steps;step++){
        const distance=span*step/steps;
        const dry=safe(distance);
        if(dry){
          if(start<0)start=step;
          if(step<steps&&distance-start*span/steps<66)continue;
        }
        if(start<0)continue;
        const end=dry?distance:span*(step-1)/steps;
        const begin=span*start/steps,length=end-begin;
        if(length>=8){
          const cx=x+dx*(begin+length*.5),cz=z+dz*(begin+length*.5);
          const nearest2=Math.min(...squares.map(({center:[u,v]})=>(cx-u)**2+(cz-v)**2));
          const centerWeight=.16+.96*Math.exp(-nearest2/(105*105));
          const weight=length*centerWeight*(plaza?2.75:Math.min(1.25,width/4.5));
          total+=weight;
          routes.push({x:x+dx*begin,z:z+dz*begin,dx,dz,length,lane,weight});
        }
        start=dry?step:-1;
      }
    }
  }
  let target=0,assigned=0;
  return routes.flatMap(route=>{
    target+=route.weight;
    const next=Math.round(extraResidents*target/total);
    const count=next-assigned;
    assigned=next;
    return count?[{...route,count}]:[];
  });
}
