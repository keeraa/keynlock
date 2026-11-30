// All distances are metres; the archive's local floor is y=0 (world floor +8m).
export function makeLayout(config) {
  const {radius:r,wingLength:l,wingWidth:w}=config.building;
  if(config.halls.length<3 || config.halls.length>10) throw Error('Нужно от 3 до 10 крыльев');
  const start = r-2;
  const halls=config.halls.map((h,i)=>({...h,angle:i*Math.PI*2/config.halls.length,start,length:l,width:w}));
  const world=(h,x,z)=>({x:Math.cos(h.angle)*x+Math.sin(h.angle)*z,z:-Math.sin(h.angle)*x+Math.cos(h.angle)*z});
  const local=(h,x,z)=>({x:Math.cos(h.angle)*x-Math.sin(h.angle)*z,z:Math.sin(h.angle)*x+Math.cos(h.angle)*z});
  const inWing=(x,z,margin=0)=>halls.some(h=>{const p=local(h,x,z);return Math.abs(p.x)<=w/2-margin&&p.z>=start-margin&&p.z<=start+l-margin;});
  const inCenter=(x,z,margin=0)=>Array.from({length:8},(_,i)=>{
    const a=(i+.5)*Math.PI/4; return x*Math.cos(a)+z*Math.sin(a)<=r*Math.cos(Math.PI/8)-margin;
  }).every(Boolean);
  const walkable=(x,z)=>inCenter(x,z,.28)||inWing(x,z,.28);
  const walls=[];
  // Thematic zones split the two long walls; stable IDs survive title changes.
  for(const h of halls) for(const side of [-1,1]) {
    const zones=h.walls.filter((_,i)=>i%2===(side===-1?0:1));
    if(!zones.length) zones.push(h.walls[0]);
    zones.forEach(([theme,title],i)=>{
      const a=world(h,side*(w/2-.16),start+1+i*(l-2)/zones.length);
      const b=world(h,side*(w/2-.16),start+1+(i+1)*(l-2)/zones.length);
      walls.push({id:`${h.id}/${side}/${theme}`,hall:h.id,theme,title,a,b,length:(l-2)/zones.length,normal:world(h,-side,0)});
    });
  }
  // Cut each octagonal wall exactly where it intersects an open wing entrance.
  const centerSegments=[];
  for(let i=0;i<8;i++) {
    const a={x:r*Math.cos(i*Math.PI/4),z:r*Math.sin(i*Math.PI/4)};
    const b={x:r*Math.cos((i+1)*Math.PI/4),z:r*Math.sin((i+1)*Math.PI/4)};
    const cuts=[0,1];
    for(const h of halls){
      const u=local(h,a.x,a.z),v=local(h,b.x,b.z);
      for(const edge of [-w/2-.2,w/2+.2]) if(Math.abs(v.x-u.x)>1e-6){const t=(edge-u.x)/(v.x-u.x);if(t>0&&t<1) cuts.push(t);}
    }
    cuts.sort((a,b)=>a-b);
    for(let j=1;j<cuts.length;j++){
      const from=cuts[j-1],to=cuts[j],mid=(from+to)/2;
      if(inWing(a.x+(b.x-a.x)*mid,a.z+(b.z-a.z)*mid,-.2)) continue;
      const p={x:a.x+(b.x-a.x)*from,z:a.z+(b.z-a.z)*from},q={x:a.x+(b.x-a.x)*to,z:a.z+(b.z-a.z)*to};
      const length=Math.hypot(q.x-p.x,q.z-p.z);
      if(length<.15)continue;
      const normal={x:-(p.x+q.x),z:-(p.z+q.z)},n=Math.hypot(normal.x,normal.z);normal.x/=n;normal.z/=n;
      centerSegments.push({a:p,b:q,length,normal});
      if(length>.65) walls.push({id:`center/${i}/${j}`,hall:'center',theme:'master',title:'Мировые шедевры',a:p,b:q,length,normal});
    }
  }
  return {halls,walls,centerSegments,world,local,inWing,inCenter,walkable};
}
export function paintingSize(p,c) {
  const actual=p.physicalSizeM;
  let h=actual?.height??c.heightM,w=actual?.width??h*p.image.widthPx/p.image.heightPx;
  if(!actual&&w>c.maxWidthM){h*=c.maxWidthM/w;w=c.maxWidthM;}
  return {w:w+2*c.frameWidthM,h:h+2*c.frameWidthM,canvasH:h};
}
export function placementAllowed(wall,p,size,u,y,placements,sizes,config,exclude=p.id){
  const gap=config.gapM;
  if(wall.hall!==p.placement.hall||wall.theme!==p.placement.wall)return 'Другая тематическая стена';
  if(u<size.w/2+gap||u>wall.length-size.w/2-gap||y<size.h/2+.12||y+size.h/2>config.maxTopM)return 'Недостаточно места';
  for(const [id,s]of Object.entries(placements))if(id!==exclude&&s.wall===wall.id){
    const other=sizes.get(id);if(other&&Math.abs(s.u-u)<(size.w+other.w)/2+gap&&Math.abs(s.y-y)<(size.h+other.h)/2+gap)return 'Картины пересекаются';
  }
  return null;
}
