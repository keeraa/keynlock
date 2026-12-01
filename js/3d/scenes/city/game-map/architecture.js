import {WIDTH,DEPTH,BUILDING_SCALE,toWorld,blocks,freightCanal,canalWidth,isDryLand,northBank,rail,railSiding,sites,seeded,tileKey} from './plan.js';
import {groundHeight,mountainHeight} from './heightfield.js';
import {cropFields} from './fields.js';
import {placeCivicDetails} from './civic-details.js';
import {closestPointOnPath,convexOverlap,orientedRect} from '../js/street/road-geometry.js';
import {createDistrictArchitecture,lotSizes} from './district-buildings.js';
import {connectLocalStreets} from './street-fabric.js';
import {planHouseFronts} from './house-fronts.js';
import {planOldQuarter} from './old-quarter.js';
import {planStreetLamps,createStreetLamps} from './street-lamps.js';
import {outskirtsRoadReserves,planOutskirts} from './outskirts.js';
import {freightYard,harborWarehouses,lairNeighbors,landmarks,mainStreets,mountainMonument,palaceGrounds,placeStreets,squares,streetReserves,warehouseApron} from './places.js';
import {fadeMapSurface} from './horizon.js';
import {gouacheAssetUrl} from '../modules/keynlock-materials/index.js';
import {placeMapManor} from './map-manor.js';
import {createScreenLod} from './screen-lod.js';
import {loadBakedCityObjects} from './baked-city-objects.js';

function roofGeometry(T){
  const a=[-.5,0,-.5],b=[.5,0,-.5],c=[.5,0,.5],d=[-.5,0,.5];
  const l=[-.5,1,0],r=[.5,1,0];
  const vertices=[],uv=[];
  const face=(...points)=>{
    for(let i=1;i<points.length-1;i++)for(const p of [points[0],points[i],points[i+1]]){
      vertices.push(...p);
      uv.push(p[0]+.5,p[2]+.5);
    }
  };
  face(a,l,r,b);face(d,c,r,l);face(a,d,l);face(b,r,c);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  return geometry;
}

function vaultGeometry(T,cap=false){
  const positions=[];
  for(let i=0;i<14;i++){
    const a=Math.PI*i/14,b=Math.PI*(i+1)/14;
    const x=-Math.cos(a)*.5,z=-Math.cos(b)*.5,y=Math.sin(a),h=Math.sin(b);
    positions.push(x,y,-.5,x,y,.5,z,h,.5,x,y,-.5,z,h,.5,z,h,-.5);
    if(cap)positions.push(0,0,-.5,x,y,-.5,z,h,-.5,0,0,.5,z,h,.5,x,y,.5);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  return geometry;
}

function domeRibsGeometry(T){
  const positions=[];
  const point=(theta,phi)=>[Math.sin(theta)*Math.sin(phi)*.5,Math.cos(theta),Math.sin(theta)*Math.cos(phi)*.5];
  for(let rib=0;rib<12;rib++)for(let i=0;i<10;i++){
    const phi=rib*Math.PI/6,from=i*Math.PI/20,to=(i+1)*Math.PI/20;
    const a=point(from,phi-.014),b=point(to,phi-.014),c=point(to,phi+.014),d=point(from,phi+.014);
    positions.push(...a,...b,...c,...a,...c,...d);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  return geometry;
}

function chimneyGeometry(T){
  // The profile turns down inside the lip before closing at the back of the flue.
  const profile=[[.53,-.5],[.49,-.46],[.39,.435],[.55,.445],[.55,.493],
    [.52,.5],[.34,.5],[.32,.478],[.30,.29],[0,.29]];
  const geometry=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),24);
  const colors=new Float32Array(geometry.attributes.position.count*3);
  for(let i=0;i<geometry.attributes.position.count;i++){
    const section=i%profile.length;
    const shade=section<6?1:section===6?.50:.19;
    colors.fill(shade,i*3,i*3+3);
  }
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  return geometry;
}

export function createCityBuildings(T,scene,invalidate,bridgeLamps=[],terrainHeight=groundHeight){
  const textures=[];
  let disposed=false;
  function addPainting(material,key){
    const map=new T.TextureLoader().load(gouacheAssetUrl('house',key),loaded=>{
      if(disposed)return;
      material.map=loaded;
      material.needsUpdate=true;
      invalidate();
    });
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    if(key==='roof')map.wrapS=map.wrapT=T.RepeatWrapping;
    textures.push(map);
  }
  const materials={
    box:new T.MeshLambertMaterial(),
    gable:new T.MeshLambertMaterial({side:T.DoubleSide}),
    detail:new T.MeshLambertMaterial(),
    crown:new T.MeshLambertMaterial({flatShading:true}),
    pine:new T.MeshLambertMaterial({flatShading:true}),
    entrance:new T.MeshLambertMaterial(),
    column:new T.MeshLambertMaterial({flatShading:true}),
    chimney:new T.MeshLambertMaterial({vertexColors:true}),
    vault:new T.MeshPhongMaterial({shininess:21,specular:'#9abab7',side:T.DoubleSide}),
    awning:new T.MeshLambertMaterial({side:T.DoubleSide}),
    drum:new T.MeshLambertMaterial(),
    dome:new T.MeshPhongMaterial({shininess:32,specular:'#849480'}),
    domeRibs:new T.MeshLambertMaterial({side:T.DoubleSide}),
    manorVault:new T.MeshLambertMaterial({side:T.DoubleSide}),
  };
  addPainting(materials.box,'plaster');
  addPainting(materials.gable,'roof');
  materials.gable.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      #if defined(USE_MAP) && defined(USE_INSTANCING)
        vMapUv*=vec2(length(instanceMatrix[0].xyz)/12.0,length(instanceMatrix[2].xyz)/11.0);
      #endif
    `);
  };
  for(const kind of ['detail','crown','pine','column','chimney','awning','entrance'])fadeMapSurface(T,materials[kind]);
  const pineHorizon=materials.pine.onBeforeCompile;
  materials.pine.onBeforeCompile=shader=>{
    pineHorizon(shader);
    // Depth contours lose the silhouette where a skirt meets the slope or another skirt.
    const varying='varying float skirtHeight;\n';
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n skirtHeight=position.y;');
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float edge=1.0-smoothstep(-.486,-.467,skirtHeight);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.30,edge*.82);
    `);
  };
  const cube=new T.BoxGeometry(1,1,1);
  const geometries={
    box:cube,detail:cube,entrance:cube,gable:roofGeometry(T),awning:roofGeometry(T),
    crown:new T.IcosahedronGeometry(.5,1),pine:new T.ConeGeometry(.5,1,7),
    pineTrunk:new T.CylinderGeometry(.5,.59,1,5),
    column:new T.CylinderGeometry(.5,.59,1,9),
    chimney:chimneyGeometry(T),
    vault:vaultGeometry(T),
    manorVault:vaultGeometry(T,true),
    drum:new T.CylinderGeometry(.5,.5,1,24),
    dome:new T.SphereGeometry(.5,24,10,0,Math.PI*2,0,Math.PI/2).scale(1,2,1),
    domeRibs:domeRibsGeometry(T),
  };
  const random=seeded(10981),parts=new Map(),footprints=[],heights=[],frontages=[],houses=[];
  const flagMounts=[];
  const cityObjects=loadBakedCityObjects(T);
  const landmarkParts=new Map();
  const frontageVariation=seeded(18365);
  const architecture=createDistrictArchitecture(T,scene,invalidate,terrainHeight,({x,z,top,bottom,w,depth,yaw})=>{
    part('entrance',x,(top+bottom)/2,z,w,top-bottom,depth,'#b0a38a',yaw);
  },cityObjects);
  const canalPath=freightCanal.map(toWorld);
  const railway=[rail,railSiding].map(path=>({width:6,path:path.map(toWorld)}));
  const landExclusion=[
    {width:canalWidth+3,p:canalPath},...railway.map(({path})=>({width:8,p:path})),
    ...[...mainStreets,...placeStreets].map(({width,path})=>({width:width+2,p:path})),
  ];
  const structures=[...squares.map(square=>square.building),...harborWarehouses.map(({bounds})=>bounds)];
  const reserved=[...structures,...squares.map(square=>square.area),palaceGrounds,
    mountainMonument.bounds,freightYard,warehouseApron,
    ...cropFields.map(field=>field.bounds)];
  const cleared=[...reserved,...outskirtsRoadReserves,
    ...streetReserves([...mainStreets,...placeStreets,...railway])];
  const oldQuarter=planOldQuarter(cleared,landExclusion);
  const protectedPlots=[...cleared,...oldQuarter.publicSpaces,...oldQuarter.lots.map(lot=>lot.bounds)];

  function part(kind,x,y,z,w,h,d,color,yaw=0){
    const key=kind+':'+tileKey(x,z,226);
    if(!parts.has(key))parts.set(key,{kind,items:[]});
    parts.get(key).items.push({x,y,z,w,h,d,color,yaw});
  }
  function landmarkPart(id,origin,span){
    const items=new Map();
    landmarkParts.set(id,{origin,span,items});
    return (kind,x,y,z,w,h,d,color,yaw=0)=>{
      if(!items.has(kind))items.set(kind,[]);
      items.get(kind).push({x,y,z,w,h,d,color,yaw});
    };
  }
  function groundPlot(x,z,w,d,yaw,lot){
    const heights=[groundHeight(x,z),terrainHeight(x,z),...lot.flatMap(point=>[groundHeight(...point),terrainHeight(...point)])];
    const min=Math.min(...heights),max=Math.max(...heights);
    if(max-min>.42){
      const height=max-min+.38;
      part('detail',x,max-height*.5-.21,z,w*.96,height,d*.93,'#9a8c76',yaw);
    }
    return max;
  }
  function canTerrace(lot,maxRise=3.15){
    const heights=lot.map(point=>groundHeight(...point));
    return Math.max(...heights)-Math.min(...heights)<maxRise;
  }
  function inside(point,polygon){
    const [x,z]=point;
    let result=false;
    for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
      const [ax,az]=polygon[i],[bx,bz]=polygon[j];
      if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)result=!result;
    }
    return result;
  }

  function addHouse(district,x,z,w,d,yaw,lot,{outskirts=false,partyWalls=false}={}){
    footprints.push(lot);
    houses.push({district,x,z,w,d,yaw,lot,outskirts,partyWalls});
  }

  for(const [u,v,width,depth,yaw] of lairNeighbors){
    const w=width*BUILDING_SCALE,d=depth*BUILDING_SCALE;
    const [x,z]=toWorld([u,v]),dx=Math.cos(yaw),dz=-Math.sin(yaw);
    const lot=orientedRect(x,z,[dx,dz],[-dz,dx],w,d);
    if(!canTerrace(lot)||protectedPlots.some(other=>convexOverlap(lot,other,.35))||
      footprints.some(other=>convexOverlap(lot,other,.6)))continue;
    addHouse('upper',x,z,w,d,yaw,lot);
  }

  for(const [district,percent] of blocks){
    if(district==='old')continue;
    const polygon=percent.map(toWorld);
    const center=polygon.reduce(([x,z],[a,b])=>[x+a/polygon.length,z+b/polygon.length],[0,0]);
    const {width,depth,gap}=lotSizes[district];
    for(let i=0;i<polygon.length;i++){
      const [ax,az]=polygon[i],[bx,bz]=polygon[(i+1)%polygon.length];
      const length=Math.hypot(bx-ax,bz-az);
      const dx=(bx-ax)/length,dz=(bz-az)/length;
      const nx=-dz,nz=dx;
      const direction=(center[0]-ax)*nx+(center[1]-az)*nz>0?1:-1;
      let start=null,end=null;
      let offset=2;
      while(offset<length-7){
        const w=(width[0]+random()*(width[1]-width[0]))*BUILDING_SCALE;
        const d=(depth[0]+random()*(depth[1]-depth[0]))*BUILDING_SCALE;
        const setback=d/2+1+1.8*frontageVariation();
        const x=ax+dx*(offset+w/2)+nx*setback*direction;
        const z=az+dz*(offset+w/2)+nz*setback*direction;
        const yaw=Math.atan2(-dz,dx);
        const lot=orientedRect(x,z,[dx,dz],[nx,nz],w,d);
        const clear=lot.every(point=>inside(point,polygon))&&canTerrace(lot)&&
          !protectedPlots.some(other=>convexOverlap(lot,other,1))&&
          !footprints.some(other=>convexOverlap(lot,other,.40))&&
          !landExclusion.some(road=>lot.some(point=>closestPointOnPath(road.p,...point).dist2<(road.width/2)**2));
        if(clear){
          start??=offset;
          end=offset+w;
          const facing=direction>0?yaw+Math.PI:yaw;
          addHouse(district,x,z,w,d,facing,lot);
        }
        offset+=clear?w+gap:3.2;
      }
      if(start!==null){
        const curb=along=>[ax+dx*along-nx*direction*.75,az+dz*along-nz*direction*.75];
        frontages.push({district,path:[curb(Math.max(0,start-2.4)),curb(Math.min(length,end+2.4))]});
      }
    }
  }
  for(const {bounds,...lot} of oldQuarter.lots){
    const {x,z,w,d,yaw}=lot;
    addHouse('old',x,z,w,d,yaw,bounds,{partyWalls:lot.partyWalls});
  }
  const outskirts=planOutskirts([...footprints,...cleared,...oldQuarter.publicSpaces]);
  for(const {district,bounds,...plot} of outskirts.lots){
    const maxRise=mountainHeight(plot.x,plot.z)>12?4.6:3.15;
    if(!canTerrace(bounds,maxRise))continue;
    addHouse(district,plot.x,plot.z,plot.w,plot.d,plot.yaw,bounds,{outskirts:true});
  }
  const streets=connectLocalStreets(frontages,[...footprints,...structures],
    [...placeStreets,...oldQuarter.streets,...outskirts.streets]);
  const access=planHouseFronts(houses,[...mainStreets,...streets],
    [...reserved,...oldQuarter.courts.map(({area})=>area)]);
  for(const {district,x,z,w,d,yaw,lot,outskirts,partyWalls} of houses){
    const y=architecture.house(district,{x,z,w,d,yaw,level:groundPlot(x,z,w,d,yaw,lot)},{outskirts,partyWalls});
    if(!outskirts)heights.push({x,z,w,d,y});
  }
  const lamps=planStreetLamps(streets,[...footprints,...structures],oldQuarter.courts,bridgeLamps);
  const streetLights=createStreetLamps(T,scene,lamps,groundHeight,cityObjects,invalidate);

  function at(site,w,d,height,model,partScale){
    const [x,z]=toWorld(sites[site]),level=groundHeight(x,z);
    const y=model({x,z,w,d,height,level});
    heights.push({x,z,w,d,y});
    const add=site==='gallery'||site==='factory'
      ?landmarkPart(site+'-parts',[x,level,z],Math.ceil(Math.max(w,d,height)/6)*6)
      :part;
    return (kind,dx,dy,dz,width,h,depth,color,yaw)=>add(kind,x+dx*partScale,level+dy*partScale,z+dz*partScale,
      width*partScale,h*partScale,depth*partScale,color,yaw);
  }
  const specialHouse=(id,w,d,height,config,{detail,scaleParts=false}={})=>
    at(id,w*BUILDING_SCALE,d*BUILDING_SCALE,height*BUILDING_SCALE,
      plot=>architecture.specialHouse(id,config,plot,detail),scaleParts?BUILDING_SCALE:1);

  const [lairX,lairZ]=toWorld(sites.lair);
  const manor=landmarkPart('lair',[lairX,groundHeight(lairX,lairZ),lairZ],47);
  heights.push(placeMapManor(manor,lairX,lairZ));
  for(const [i,{bounds,plasterColor,roofColor,...plot}] of harborWarehouses.entries()){
    const level=groundPlot(plot.x,plot.z,plot.w,plot.d,plot.yaw,bounds);
    const y=architecture.specialHouse('harbor-'+i,{
      width:12,depth:8,floors:i===3?2:1,roofHeight:2.45,plasterColor,roofColor,
      doorStyle:'cargo',windowStyle:'straight',frontWindows:i%2+2,sideWindows:1,shutters:false,chimney:false,
    },{...plot,level});
    heights.push({...plot,y});
  }
  for(const {site,model,scale,yaw} of landmarks){
    const [x,z]=toWorld(sites[site]);
    const dimensions=architecture.landmark(model,{x,z,yaw,level:groundHeight(x,z)},scale*BUILDING_SCALE);
    heights.push({x,z,...dimensions});
    if(dimensions.flagMount)flagMounts.push({site,position:dimensions.flagMount});
  }
  const gallery=specialHouse('gallery',71,32,14.2,{
    width:12,depth:10,roofType:'flat',floors:2,plasterColor:'#d3b78a',roofColor:'#4e7680',
    frontWindows:5,shutters:false,chimney:false,
  },{scaleParts:true});
  for(const x of [-23,0,23]){
    const w=x===0?24:21,depth=x===0?37:26,h=x===0?9.2:6.5;
    gallery('vault',x,13.9,0,w,h,depth,'#739ba7');
    for(const step of [-.36,-.18,0,.18,.36]){
      const y=13.9+h*Math.sqrt(1-(step*2)**2);
      gallery('detail',x+w*step,y+.08,0,.34,.26,depth+.2,'#aab09c');
    }
  }
  specialHouse('market',62,17,13,{
    width:12,depth:9,floors:1,roofHeight:3.5,plasterColor:'#b8a075',roofColor:'#73908c',
    doorStyle:'cargo',frontWindows:5,chimney:false,
  });
  const warehouse=specialHouse('warehouse',58,19,15,{
    width:12,depth:9,floors:2,roofHeight:2.7,plasterColor:'#b58b6f',roofColor:'#53696d',
    doorStyle:'cargo',windowStyle:'straight',shutters:false,frontWindows:5,chimney:false,
  });
  for(const [x,z] of [[-18,18],[-15,17],[-13,19],[14,17],[17,18],[17,20]]){
    warehouse('box',x,1.2,z,2,2.4,1.9,'#b38a51');
    warehouse('detail',x,2.2,z,2.1,.31,2,'#836440');
  }
  for(const x of [-25,25]){
    warehouse('detail',x,5.2,20,.76,10.4,.77,'#665747');
    warehouse('detail',x-3,10,20,7.1,.55,.66,'#665747');
    warehouse('detail',x-6.1,7.5,20,.17,4.8,.17,'#463b31');
  }
  const factory=specialHouse('factory',81,26,10.4,{
    width:12,depth:10,floors:2,roofType:'flat',plasterColor:'#a76b56',roofColor:'#636e72',
    doorStyle:'cargo',windowStyle:'straight',frontWindows:5,shutters:false,chimney:false,
  },{scaleParts:true});
  for(const x of [-31,-12,7,26])factory('gable',x,10,0,18,6,26,'#637073',Math.PI/2);
  const [factoryX,factoryZ]=toWorld(sites.factory),factoryLevel=groundHeight(factoryX,factoryZ);
  const smokeSources=[[-20,31],[0,33.9],[22,32.4]].map(([x,lip])=>{
    factory('chimney',x,(lip+1)/2,-11,4.4,lip-1,4.4,'#97694f');
    return {position:new T.Vector3(factoryX+x*BUILDING_SCALE,factoryLevel+lip*BUILDING_SCALE,
      factoryZ-11*BUILDING_SCALE),size:1,active:true};
  });
  smokeSources.push(...architecture.smokeSources);
  const [fx,fz]=toWorld(sites.oldSquare);
  const fountainZ=fz-5;
  part('column',fx,groundHeight(fx,fountainZ)+.46,fountainZ,5.3,.95,5.3,'#b99d72');
  part('column',fx,groundHeight(fx,fountainZ)+.99,fountainZ,4.2,.22,4.2,'#527d7d');
  part('column',fx,groundHeight(fx,fountainZ)+1.48,fountainZ,.8,2.2,.8,'#b9a681');
  placeCivicDetails(part,houses);

  const trees=[];
  const green=['#687d4b','#77874c','#647549','#889452','#506941'];
  function tree(x,z,scale=1){
    const y=groundHeight(x,z),tone=green[Math.floor(random()*green.length)];
    part('column',x,y+2.3*scale,z,.8*scale,4.9*scale,.8*scale,'#665842');
    part('crown',x,y+6.2*scale,z,6.4*scale,8.1*scale,6.3*scale,tone,random()*6);
    part('crown',x+1.4*scale,y+5.1*scale,z-1.6*scale,4.7*scale,6.0*scale,4.6*scale,
      green[(green.indexOf(tone)+1)%green.length]);
    trees.push([x,z]);
  }
  for(const {x,z,w,angle,feature} of oldQuarter.courts){
    const cx=x+Math.cos(angle)*w*.28,cz=z+Math.sin(angle)*w*.28;
    const y=groundHeight(cx,cz);
    if(feature==='tree'){
      tree(cx,cz,.57);
    }else{
      part('column',cx,y+.45,cz,2.3,.9,2.3,'#a69880');
      part('column',cx,y+.94,cz,2.55,.19,2.55,'#c0ae91');
      part('column',cx,y+1.025,cz,1.85,.035,1.85,'#577575');
    }
    const bx=x-Math.cos(angle)*w*.31,bz=z-Math.sin(angle)*w*.31;
    part('detail',bx,groundHeight(bx,bz)+.47,bz,2.35,.24,.61,'#7a5743',-angle);
    for(const sign of [-1,1]){
      const lx=bx+sign*Math.cos(angle)*.82,lz=bz+sign*Math.sin(angle)*.82;
      part('detail',lx,groundHeight(lx,lz)+.20,lz,.20,.43,.53,'#8b7b66',-angle);
    }
  }
  const clearTree=(x,z)=>{
    const u=(x/WIDTH+.5)*100,v=(z/DEPTH+.5)*100;
    const edge=northBank.findIndex(([a])=>a>=u);
    if(edge<1)return false;
    const [ax,az]=northBank[edge-1],[bx,bz]=northBank[edge];
    if(v>az+(bz-az)*(u-ax)/(bx-ax)-.5)return false;
    const shape=orientedRect(x,z,[1,0],[0,1],4,4);
    return !footprints.some(lot=>convexOverlap(lot,shape,.6))&&
      !reserved.some(lot=>convexOverlap(lot,shape,.7))&&
      !trees.some(([u,v])=>(u-x)**2+(v-z)**2<5.5**2)&&
      !lamps.some(lamp=>(x-lamp.x)**2+(z-lamp.z)**2<2.8**2)&&
      !oldQuarter.courts.some(court=>convexOverlap(court.area,shape))&&
      !streets.some(({path})=>closestPointOnPath(path,x,z).dist2<3.4**2)&&
      !landExclusion.some(road=>closestPointOnPath(road.p,x,z).dist2<(road.width/2+1.1)**2);
  };
  for(let i=0;i<1350;i++){
    const u=random()*100,v=random()*(u<9?85:80);
    const greenery=v<6||u<2.5||u>97.5||v<32||random()>.65;
    if(!greenery)continue;
    const [x,z]=toWorld([u,v]);
    if(clearTree(x,z))tree(x,z,.63+random()*.4);
  }
  for(const [a,b] of [[toWorld([29.8,37]),toWorld([52,17])],
    [toWorld([54,51]),toWorld([35,52])],[toWorld([19,83.6]),toWorld([6,88.6])]]){
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    for(let offset=9;offset<length;offset+=12)for(const side of [-1,1]){
      const x=a[0]+dx*offset/length-dz*side*6.8/length;
      const z=a[1]+dz*offset/length+dx*side*6.8/length;
      if(clearTree(x,z))tree(x,z,.9);
    }
  }
  const fringe=seeded(1611);
  for(const [u,v,r] of [[-5,11,45],[-4,76,37],[13,-5,36],[37,-8,43],[51,-13,30],
    [70,-6,38],[109,12,45],[106,40,26],[111,61,23],[57,110,25],[79,108,29],[13,109,32]]){
    const [cx,cz]=toWorld([u,v]);
    for(let i=0;i<38;i++){
      const angle=fringe()*Math.PI*2,rad=r*Math.sqrt(fringe());
      const x=cx+Math.cos(angle)*rad,z=cz+Math.sin(angle)*rad;
      if(!isDryLand(x,z,2.9))continue;
      const shape=orientedRect(x,z,[1,0],[0,1],4.8,4.8);
      if(footprints.some(plot=>convexOverlap(plot,shape))||
        convexOverlap(palaceGrounds,shape)||
        cropFields.some(({bounds})=>convexOverlap(bounds,shape))||
        trees.some(([tx,tz])=>(x-tx)**2+(z-tz)**2<5.5**2)||
        lamps.some(lamp=>(x-lamp.x)**2+(z-lamp.z)**2<2.8**2)||
        streets.some(road=>closestPointOnPath(road.path,x,z).dist2<((road.width??3)/2+3)**2))continue;
      tree(x,z,.58+fringe()*.57);
    }
  }
  const forest=seeded(65117);
  const firColors=['#405c47','#4e6951','#56714f','#647a54','#425f50'];
  for(let row=-671;row< -215;row+=7.8)for(let column=-223;column<731;column+=7.8){
    const x=column+(forest()-.5)*8,z=row+(forest()-.5)*8;
    const elevation=mountainHeight(x,z);
    if(elevation<14||forest()>.33+Math.min(.63,elevation*.012)||!clearTree(x,z))continue;
    const y=groundHeight(x,z),scale=.67+forest()*.65,yaw=forest()*Math.PI;
    const tone=Math.floor(forest()*firColors.length);
    part('pineTrunk',x,y+1.5*scale-1,z,.67*scale,4.4*scale+2,.67*scale,'#665842');
    part('pine',x,y+4.9*scale,z,7.1*scale,7.8*scale,6.8*scale,firColors[tone],yaw);
    part('pine',x,y+7.9*scale,z,5.4*scale,7.5*scale,5.1*scale,firColors[(tone+1)%firColors.length],yaw+.27);
    trees.push([x,z]);
  }
  architecture.finish();
  const dummy=new T.Object3D(),color=new T.Color();
  const scenery=new T.Group(),overview=new T.Group(),detail=new T.Group(),forestTiles=new T.Group();
  forestTiles.name='Лес на северных склонах';
  scenery.add(overview,detail,forestTiles);
  const forestMaterials={pine:'pine',pineTrunk:'column'};
  const crowns=new Map(),crownLods=[];
  const distantCrown=new T.IcosahedronGeometry(.53,0);
  scene.add(scenery);
  function addScenery(kind,items,root,geometry=geometries[kind],material=materials[forestMaterials[kind]??kind]){
    const mesh=new T.InstancedMesh(geometry,material,items.length);
    if(kind==='entrance')mesh.name='Ступени домов';
    for(const [i,item] of items.entries()){
      dummy.position.set(item.x,item.y,item.z);dummy.scale.set(item.w,item.h,item.d);
      dummy.rotation.y=item.yaw;
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i,color.set(item.color));
    }
    mesh.castShadow=['box','gable','crown','column','chimney','vault','pine','pineTrunk','entrance'].includes(kind);
    mesh.receiveShadow=true;
    mesh.userData.mapCategory='scenery';
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  const sceneryLods=[],landmarkGroups=[],landmarkMaterials=[];
  let pixelsPerUnit=0;
  for(const [id,{origin,span,items}] of landmarkParts){
    const near=new T.Group();
    near.name='Исходные детали '+id;
    for(const [kind,parts] of items){
      // Every landmark has its own LOD uniform and can be at a different stage in the fade.
      const source=materials[kind],material=source.clone();
      material.onBeforeCompile=source.onBeforeCompile;
      landmarkMaterials.push(material);
      addScenery(kind,parts,near,geometries[kind],material);
    }
    scenery.add(near);
    landmarkGroups.push(near);
    cityObjects.then(library=>{
      if(disposed)return;
      const surface=library?.surface(id);
      if(!surface)return;
      const far=surface.mesh.clone();
      far.material=surface.material.clone();
      landmarkMaterials.push(far.material);
      far.position.add(new T.Vector3(...origin));
      far.receiveShadow=true;
      far.userData.mapCategory='scenery';
      far.name='Детали BakeDown '+id;
      scenery.add(far);
      sceneryLods.push(createScreenLod(near,[far],span,210,262,pixelsPerUnit));
      invalidate();
    });
  }
  landmarkParts.clear();
  const byKind=new Map();
  for(const {kind,items} of parts.values()){
    if(kind==='crown'){
      for(const item of items){
        const span=Math.ceil(Math.max(item.w,item.h,item.d)/2)*2;
        if(!crowns.has(span))crowns.set(span,new Map());
        const tiles=crowns.get(span),key=tileKey(item.x,item.z,240);
        if(!tiles.has(key))tiles.set(key,[]);
        tiles.get(key).push(item);
      }
      continue;
    }
    if(forestMaterials[kind]){
      addScenery(kind,items,forestTiles);
      continue;
    }
    if(!byKind.has(kind))byKind.set(kind,[]);
    byKind.get(kind).push(items);
    addScenery(kind,items,detail);
  }
  for(const [kind,tiles] of byKind)addScenery(kind,tiles.flat(),overview);
  const crownBatches=new T.Group();
  crownBatches.name='Кроны деревьев';
  scenery.add(crownBatches);
  for(const [span,tiles] of crowns){
    const groups=[];
    const all=[...tiles.values()].flat();
    for(const [label,geometry] of [['Ближние',geometries.crown],['Дальние',distantCrown]]){
      const variant=new T.Group(),wide=new T.Group(),local=new T.Group();
      variant.name=label+' кроны '+span;
      variant.add(wide,local);
      crownBatches.add(variant);
      const material=materials.crown.clone();
      fadeMapSurface(T,material);
      addScenery('crown',all,wide,geometry,material);
      for(const tile of tiles.values())addScenery('crown',tile,local,geometry,material);
      groups.push({variant,wide,local,material});
    }
    const [near,far]=groups;
    crownLods.push({groups,lod:createScreenLod(near.variant,far.variant,span,11,15,0)});
  }
  detail.visible=false;
  let spatial=false;
  function showSpatial(enabled){
    architecture.setSpatial(enabled);
    streetLights.setSpatial(enabled);
    overview.visible=!enabled;
    detail.visible=enabled;
    for(const {groups} of crownLods)for(const {wide,local} of groups){
      wide.visible=!enabled;
      local.visible=enabled;
    }
  }
  showSpatial(false);
  return {
    streets,footprints,courts:oldQuarter.courts,access,lamps,squares,smokeSources,flagMounts,facades:architecture.facades,
    setWallSector:architecture.setWallSector,
    setLodView(pixels){
      pixelsPerUnit=pixels;
      for(const lod of sceneryLods)lod.setView(pixels);
      architecture.setLodView(pixels);
      streetLights.setLodView(pixels);
      for(const {lod} of crownLods)lod.setView(pixels);
    },
    updateLod(dt){
      let settled=architecture.updateLod(dt);
      settled=streetLights.updateLod(dt)||settled;
      for(const {lod} of crownLods)settled=lod.update(dt)||settled;
      for(const lod of sceneryLods)settled=lod.update(dt)||settled;
      return settled;
    },
    setNight:streetLights.setNight,
    setSpatial(enabled){
      if(spatial===enabled)return;
      spatial=enabled;
      showSpatial(enabled);
    },
    withSpatial(draw){
      if(spatial){draw();return;}
      showSpatial(true);
      try{draw();}
      finally{showSpatial(false);}
    },
    anchorHeight(x,z){
      const roof=heights.reduce((best,item)=>{
        const distance=Math.hypot(item.x-x,item.z-z);
        return distance<Math.max(item.w,item.d)*.55&&distance<(best?.distance??Infinity)?{distance,y:item.y}:best;
      },null);
      return roof?.y??groundHeight(x,z)+2;
    },
    dispose(){
      disposed=true;
      architecture.dispose();
      streetLights.dispose();
      scenery.removeFromParent();
      for(const group of landmarkGroups)for(const mesh of group.children)mesh.dispose();
      for(const material of landmarkMaterials)material.dispose();
      cityObjects.then(library=>library?.dispose());
      for(const mesh of [...overview.children,...detail.children,...forestTiles.children])mesh.dispose();
      for(const {groups} of crownLods)for(const {variant,material} of groups){
        variant.traverse(mesh=>{if(mesh.isInstancedMesh)mesh.dispose();});
        material.dispose();
      }
      distantCrown.dispose();
      for(const geometry of new Set(Object.values(geometries)))geometry.dispose();
      for(const material of Object.values(materials))material.dispose();
      for(const texture of textures)texture.dispose();
    },
  };
}
