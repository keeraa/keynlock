// @ts-check
import * as T from '../vendor/three.js';
import {mergeGeometries,mergeVertices} from '../vendor/utils/BufferGeometryUtils.js';
import {retainPaintedMap,releasePaintedMap} from './textures.js';
import {removeEmptyTriangles,removeCollinearPoints} from './geometry-cleanup.js';
import {VESSEL_SMOKE_OUTLET} from './vessel-anchors.js';

export const VESSELS = Object.freeze([
  {id:'skiff',name:'Соль и вереск',type:'Рыбацкая лодка',category:'МАЛЫЙ ПРОМЫСЕЛ',length:5.4,beam:1.9,depth:.8,color:'#6f8980',propulsion:'Вёсла',district:'Старый квартал',subtitle:'Сосновые борта · смоляные швы · утренний улов',story:'До рассвета она проходит под низкими мостами. На дне — корзины с рыбой, на банках — следы соли. Самая неприметная лодка города знает все его берега.',details:'Открытый набор шпангоутов, поперечные банки, пара вёсел, бухта каната и плетёные рыбные корзины.'},
  {id:'ferry',name:'Через туман',type:'Крытый речной паром',category:'ГОРОДСКИЕ ПЕРЕПРАВЫ',length:9,beam:3.5,depth:1,color:'#927549',propulsion:'Шест и канат',district:'Богемный квартал',subtitle:'Полосатый навес · широкая палуба · тихий ход',story:'Перевозит художников, корзины цветов и тех, кто опоздал к мосту. Выцветший полосатый навес укрывает пассажиров от мелкого речного дождя.',details:'Плоскодонный корпус, две скамьи под тентовой крышей, входы с обоих концов и длинный шест вдоль борта.'},
  {id:'schooner',name:'Дальний свет',type:'Торговая шхуна',category:'ДАЛЬНИЕ МОРСКИЕ ПУТИ',length:17,beam:5,depth:1.9,color:'#597e79',propulsion:'Две мачты',district:'Порт',subtitle:'Льняные паруса · медная обшивка · дальние берега',story:'В её трюмах прибывают чай, пигменты и запертые дорожные сундуки. Две мачты видны над складскими крышами задолго до того, как порт просыпается.',details:'Гафельные паруса и кливер, бегучий такелаж, палубный люк, грузовые ящики и кормовая каюта с медной крышей.'},
  {id:'tug',name:'Медный жук',type:'Колёсный буксир',category:'ПОРТОВЫЕ МАШИНЫ',length:11,beam:3.7,depth:1.3,color:'#9a5943',propulsion:'Пар / бортовые колёса',district:'Промышленный район',subtitle:'Заклёпанная труба · плицы колёс · тяжёлая работа',story:'Тянет баржи от фабричных причалов к морю. Невысокий, упрямый и всегда в работе: его колёса слышны даже за закрытыми окнами мастерских.',details:'Два вращающихся гребных колеса, котёл с латунными обручами, высокая труба, остеклённая рубка и буксирная дуга.'},
  {id:'cutter',name:'Седьмая печать',type:'Таможенный катер',category:'ГОРОДСКАЯ СЛУЖБА',length:12.5,beam:3.2,depth:1.35,color:'#374f65',propulsion:'Гафельный парус',district:'Портовая таможня',subtitle:'Синий борт · латунная отделка · запертый груз',story:'Узкий катер обходит внешние причалы и проверяет печати на прибывших грузах. Золотой ключ на мачтовом знамени обещает порядок в неспокойных водах.',details:'Стройный корпус, высокий гафельный парус, штурвал, кормовая каюта, латунные иллюминаторы и государственный флаг.'},
]);

export const VESSEL_DETAILS=Object.freeze({
  high:Object.freeze({stations:24,strakes:6,tube:32,loop:64,radial:5,spar:8,cylinder:8,sail:8,barrel:10,torus:20}),
  medium:Object.freeze({stations:24,strakes:6,tube:24,loop:48,radial:5,spar:6,cylinder:6,sail:6,barrel:8,torus:16}),
  low:Object.freeze({stations:16,strakes:3,tube:16,loop:32,radial:4,spar:5,cylinder:5,sail:4,barrel:6,torus:12}),
});

/** @param {string} id @param {{textures?:boolean,mergeStatic?:boolean,detail?:'high'|'medium'|'low'}} [options] */
export function createVessel(id,{textures=typeof document!=='undefined',mergeStatic=true,detail='high'}={}){
  const quality=VESSEL_DETAILS[detail];if(!quality)throw new Error(`Unknown vessel detail: ${detail}`);
  const H=quality.stations,V=quality.strakes;
  const data=VESSELS.find(v=>v.id===id);if(!data)throw new Error(`Unknown vessel: ${id}`);
  const root=new T.Group();root.name=data.name;root.userData.hudGroup=data.type;
  const maps=new Map();
  const map=(kind,options={})=>{if(!textures)return null;const key=JSON.stringify([kind,options]);if(!maps.has(key))maps.set(key,retainPaintedMap(kind,options));return maps.get(key);};
  const wood=map('wood'),ash=map('ash');
  const hullMap=map('hull',{color:data.color,ports:id==='schooner'||id==='cutter',length:data.length,depth:data.depth});
  const material=(color,map=wood,extra={})=>new T.MeshStandardMaterial({color,map,roughness:.92,...extra});
  const definitions={hull:()=>material(hullMap?'#ffffff':data.color,hullMap),
    timber:()=>material('#efddbd'),deck:()=>material(textures?'#ffffff':'#c9aa76',map('deck',{color:'#c9aa76',beam:data.beam})),dark:()=>material('#443d31'),edge:()=>material('#eee3c9',ash),
    copper:()=>material('#788f76',null,{metalness:.22}),brass:()=>material('#bc9550',null,{metalness:.5,roughness:.42}),
    red:()=>material('#995949'),blue:()=>material('#435b70'),rope:()=>material('#b4a281',null),
    sail:()=>material('#ffffff',map('sail'),{side:T.DoubleSide,bumpMap:map('sail'),bumpScale:.016}),stripe:()=>material('#b6c8b0',map('sail'),{side:T.DoubleSide,bumpMap:map('sail'),bumpScale:.016}),
    crate:()=>material(textures?'#ffffff':'#b49463',map('crate',{color:'#c4a573'})),
    barrel:()=>material(textures?'#ffffff':'#8e633d',map('barrel',{color:'#987345'})),
    basket:()=>material(textures?'#ffffff':'#b4a281',map('basket',{color:'#b39b6f'}),{side:T.DoubleSide}),
    coil:()=>material('#ffffff',map('rope'),{transparent:false,alphaTest:.4,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),
    glass:()=>material('#709c9d',null,{metalness:.18,roughness:.24}),black:()=>material('#383c35',null)};
  // A vessel only creates the materials and atlas leases it actually uses.
  // Cached values are enumerable; unvisited getters are not, including on dispose.
  const m={};
  for(const [name,create] of Object.entries(definitions))Object.defineProperty(m,name,{configurable:true,get(){
    const value=create();Object.defineProperty(m,name,{value,enumerable:true});return value;
  }});

  const resources=new Set(),wheels=[];let disposed=false;
  const mesh=(geo,mat,parent=root)=>{const o=new T.Mesh(geo,mat);o.castShadow=![m.rope,m.coil,m.brass,m.glass].includes(mat);o.receiveShadow=true;parent.add(o);resources.add(geo);return o;};
  const box=(x,y,z,a,b,c,mat,parent=root)=>{const o=mesh(new T.BoxGeometry(a,b,c),mat,parent);o.position.set(x,y,z);return o;};
  const cyl=(x,y,z,r,h,mat,parent=root,r2=r)=>{const o=mesh(new T.CylinderGeometry(r2,r,h,quality.cylinder),mat,parent);o.position.set(x,y,z);return o;};
  const tube=(points,r,mat,parent=root,segments=points.length===2&&detail!=='high'?1:Math.min(quality.tube,Math.max(2,points.length*2)),closed=false)=>{
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed);
    const g=new T.TubeGeometry(curve,segments,r,quality.radial,closed);
    if(!closed){
      const parts=[g];
      for(const end of [0,1]){
        const cap=new T.CircleGeometry(r,quality.radial),tangent=curve.getTangentAt(end).multiplyScalar(end?1:-1);
        cap.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),tangent));cap.translate(...curve.getPointAt(end).toArray());parts.push(cap);
      }
      const capped=mergeGeometries(parts);for(const part of parts)part.dispose();
      const o=mesh(capped,mat,parent);o.userData.endpoints=[points[0],points.at(-1)];return o;
    }
    const o=mesh(g,mat,parent);o.userData.closed=true;return o;
  };
  const spar=(a,b,r,mat=m.timber,parent=root)=>{
    const aa=new T.Vector3(...a),bb=new T.Vector3(...b),delta=bb.clone().sub(aa);
    const o=mesh(new T.CylinderGeometry(r*.83,r,delta.length(),quality.spar),mat,parent);
    o.position.copy(aa.add(bb).multiplyScalar(.5));o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());o.userData.endpoints=[a,b];return o;
  };
  const L=data.length,B=data.beam,D=data.depth;
  const width=t=>B*.5*Math.pow(Math.max(0,Math.sin((t+1)*Math.PI*.5)),.62)*(1-.13*t);
  const sheer=t=>.22+Math.pow(Math.abs(t),3)*D*.3;
  const surface=(t,v,side)=>[t*L*.5,-D*.65+D*v+sheer(t),side*width(t)*(.2+.8*Math.sin(v*Math.PI*.5))];
  const hullMeshes=[],hullLining=[];
  // Deck intersections use these exact triangles, including their coarse LOD facets.
  for(const side of [-1,1])for(let band=0;band<V;band++){
    const pos=[],uv=[],indices=[];
    for(let i=0;i<=H;i++)for(let j=0;j<2;j++){
      pos.push(...surface(-1+i*2/H,(band+j)/V,side));uv.push(i/H,(band+j)/V);
      if(i<H&&j===0){const n=i*2;indices.push(n,n+2,n+1,n+1,n+2,n+3);}
    }
    if(side<0)for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
    // Double-sided wood avoids missing interior faces on these small open boats.
    m.hull.side=T.DoubleSide;const hull=mesh(g,m.hull);hull.name='hull-shell';hullMeshes.push(hull);
  }
  const innerSurface=(t,v,side)=>{const p=surface(t,v,side);p[2]*=.97;p[1]+=.02*(1-v);return p;};
  for(const side of [-1,1]){
    const pos=[],uv=[],idx=[];
    for(let i=0;i<=H;i++)for(let j=0;j<=V;j++){
      pos.push(...innerSurface(-1+i*2/H,j/V,side));uv.push(i/H,j/V);
      if(i<H&&j<V){const k=i*(V+1)+j;idx.push(k,k+V+1,k+1,k+1,k+V+1,k+V+2);}
    }
    if(side>0)for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    const lining=mesh(g,m.hull);lining.name='hull-lining';hullLining.push(lining);
    const top=[],topUV=[],topIdx=[];
    for(let i=0;i<=H;i++){
      const t=-1+i*2/H;top.push(...surface(t,1,side),...innerSurface(t,1,side));topUV.push(i/H,0,i/H,1);
      if(i<H){const k=i*2;topIdx.push(k,k+2,k+1,k+1,k+2,k+3);}
    }
    const cap=new T.BufferGeometry();cap.setAttribute('position',new T.Float32BufferAttribute(top,3));cap.setAttribute('uv',new T.Float32BufferAttribute(topUV,2));cap.setIndex(topIdx);cap.computeVertexNormals();mesh(cap,m.hull).name='bulwark-top';
  }
  function hullLoop(v){
    const points=[];
    for(let i=0;i<=H;i++)points.push(surface(-1+i*2/H,v,-1));
    for(let i=H-1;i>0;i--)points.push(surface(-1+i*2/H,v,1));
    return points;
  }
  tube(hullLoop(1),.06,m.edge,root,quality.loop,true).name='gunwale';
  // Close the bottom between the two lower strakes.
  const bottomPositions=[],bottomUV=[],bottomIndices=[];
  for(let i=0;i<=H;i++)for(const side of [-1,1]){
    bottomPositions.push(...surface(-1+i*2/H,0,side));bottomUV.push(i/H,(side+1)*.5);
    if(i<H&&side===-1){const k=i*2;bottomIndices.push(k,k+2,k+1,k+1,k+2,k+3);}
  }
  const bottomGeo=new T.BufferGeometry();bottomGeo.setAttribute('position',new T.Float32BufferAttribute(bottomPositions,3));bottomGeo.setAttribute('uv',new T.Float32BufferAttribute(bottomUV,2));bottomGeo.setIndex(bottomIndices);bottomGeo.computeVertexNormals();mesh(bottomGeo,m.hull).name='hull-bottom';
  const innerBottom=bottomGeo.clone(),innerPositions=innerBottom.attributes.position;
  for(let i=0;i<innerPositions.count;i++){innerPositions.setZ(i,innerPositions.getZ(i)*.97);innerPositions.setY(i,innerPositions.getY(i)+.02);}
  const innerIdx=innerBottom.index.array;for(let i=0;i<innerIdx.length;i+=3)[innerIdx[i+1],innerIdx[i+2]]=[innerIdx[i+2],innerIdx[i+1]];innerBottom.computeVertexNormals();mesh(innerBottom,m.hull).name='hull-inner-bottom';
  // Fair keel follows the hull without a spline overshooting its stem.
  tube(Array.from({length:33},(_,i)=>{const t=-1+i/16;return [t*L*.5,-D*.65+sheer(t),0];}),.035,m.dark);
  // Stay below the lowest gunwale on every hull, including the shallow ferry/tug.
  const deckY=surface(0,1,1)[1]-.04;root.userData.deckY=deckY;
  const hullSlices=new Map();
  function hullSlice(y){
    if(hullSlices.has(y))return hullSlices.get(y);
    const points=[];
    // Intersect every starboard hull triangle with a horizontal plane.
    for(const hull of hullLining){
      const g=hull.geometry,p=g.attributes.position,index=g.index;
      for(let i=0;i<index.count;i+=3){
        const tri=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,index.getX(i+j)));
        if(tri.every(v=>v.z<0))continue;
        for(let j=0;j<3;j++){
          const a=tri[j],b=tri[(j+1)%3];
          if((a.y-y)*(b.y-y)>0||Math.abs(a.y-b.y)<1e-9)continue;
          const f=(y-a.y)/(b.y-a.y);if(f<0||f>1)continue;
          const point=a.clone().lerp(b,f);if(point.z>=-1e-8)points.push([point.x,Math.max(0,point.z)]);
        }
      }
    }
    points.sort((a,b)=>a[0]-b[0]);
    const slice=points.filter((p,i)=>i===0||Math.abs(p[0]-points[i-1][0])>1e-6);hullSlices.set(y,slice);return slice;
  }
  function sliceWidth(profile,x){
    for(let i=1;i<profile.length;i++)if(x<=profile[i][0]+1e-7){
      const a=profile[i-1],b=profile[i],t=T.MathUtils.clamp((x-a[0])/(b[0]-a[0]),0,1);return a[1]+(b[1]-a[1])*t;
    }
    return profile.at(-1)[1];
  }
  function deck(y=deckY,inside=false){
    const thickness=inside?.025:.045,top=hullSlice(y),bottom=hullSlice(y-thickness);
    const xs=[...new Set([...top,...bottom].map(p=>Math.round(p[0]*1e6)/1e6))].sort((a,b)=>a-b);
    const ring=(profile,height)=>{
      const points=xs.map(x=>[x,height,sliceWidth(profile,x)]);
      return points.concat(xs.slice(1,-1).reverse().map(x=>[x,height,-sliceWidth(profile,x)]));
    };
    const upper=ring(top,y),lower=ring(bottom,y-thickness),parts=[];
    for(const [points,down] of [[upper,false],[lower,true]]){
      const shape=new T.Shape(),contour=detail==='high'?points:removeCollinearPoints(points);contour.forEach((p,i)=>i?shape.lineTo(p[0],-p[2]):shape.moveTo(p[0],-p[2]));shape.closePath();
      const g=new T.ShapeGeometry(shape);g.rotateX(-Math.PI/2);g.translate(0,points[0][1],0);
      if(down){const idx=g.index.array;for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];g.computeVertexNormals();}
      parts.push(g);
    }
    const pos=[],uv=[],idx=[];
    const clip=(polygon,height,above)=>{
      const out=[];
      for(let i=0;i<polygon.length;i++){
        const a=polygon[i],b=polygon[(i+1)%polygon.length],aIn=above?a.y>=height:a.y<=height,bIn=above?b.y>=height:b.y<=height;
        if(aIn)out.push(a);
        if(aIn!==bIn)out.push(a.clone().lerp(b,(height-a.y)/(b.y-a.y)));
      }
      return out;
    };
    // The slab's side follows the wall triangles themselves, not a new diagonal
    // spanning two contours; that diagonal could escape an acute stem by millimetres.
    for(const lining of hullLining){
      const g=lining.geometry,p=g.attributes.position,indices=g.index;
      for(let i=0;i<indices.count;i+=3){
        let polygon=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,indices.getX(i+j)));
        polygon=clip(clip(polygon,y-thickness,true),y,false);
        const start=pos.length/3;
        for(const v of polygon){pos.push(v.x,v.y,v.z);uv.push(v.x/L+.5,v.z/B+.5);}
        for(let j=1;j<polygon.length-1;j++)idx.push(start,start+j+1,start+j);
      }
    }
    const edge=new T.BufferGeometry();edge.setAttribute('position',new T.Float32BufferAttribute(pos,3));edge.setAttribute('uv',new T.Float32BufferAttribute(uv,2));edge.setIndex(idx);edge.computeVertexNormals();parts.push(edge);
    for(const g of parts){const p=g.attributes.position,u=g.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i)/L+.5,p.getZ(i)/B+.5);}
    const geometry=mergeGeometries(parts);for(const part of parts)part.dispose();const o=mesh(geometry,m.deck);o.name=inside?'floorboards':'deck';
    o.userData.deckHeight=y;o.userData.thickness=thickness;
  }
  function barrel(x,y,z,s=.55){
    const points=[0,.08,.3,.6,.9,1.12,1.2].map(h=>new T.Vector2(s*(.37+.07*Math.sin(h/1.2*Math.PI)),s*h));
    const body=mesh(new T.LatheGeometry(points,quality.barrel),m.barrel);body.position.set(x,y,z);
    const lid=mesh(new T.CircleGeometry(s*.37,12),m.timber);lid.rotation.x=-Math.PI/2;lid.position.set(x,y+s*1.2,z);
  }
  function crate(x,y,z,s=.7){box(x,y+s*.5,z,s,s,s,m.crate).name='crate';}
  function coil(x,y,z,s=.3){
    const o=mesh(new T.PlaneGeometry((s+.12)*2,(s+.12)*2),m.coil);o.rotation.x=-Math.PI/2;o.position.set(x,y,z);o.castShadow=false;o.name='rope-coil';
  }

  function lantern(x,y,z){
    cyl(x,y-.11,z,.095,.04,m.brass);cyl(x,y,z,.07,.18,m.glass);cyl(x,y+.13,z,.12,.06,m.dark);
    for(const dx of [-.065,.065])for(const dz of [-.065,.065])spar([x+dx,y-.1,z+dz],[x+dx,y+.11,z+dz],.009,m.brass);
  }
  function railing(x1,x2,y,z){
    const rail=[];
    for(let i=0;i<=7;i++){
      const x=x1+(x2-x1)*i/7,t=x/(L*.5),zz=Math.sign(z)*sliceWidth(hullSlice(deckY),x)*.93,base=deckY;
      spar([x,base,zz],[x,base+.5,zz],.025,m.edge).name='rail-post';rail.push([x,base+.5,zz]);
    }
    tube(rail,.026,m.edge);
  }

  function cabin(x,y,z,a,b,requestedDepth){
    const allowance=Math.min(...[-1,1].map(side=>width((x+side*(a*.5+.10))/(L*.5))*.90));
    const c=Math.min(requestedDepth,2*(allowance-.12));
    const bodyGeo=new T.BoxGeometry(a,b,c);bodyGeo.setIndex(Array.from(bodyGeo.index.array).slice(12,24));
    const body=mesh(bodyGeo,m.edge);body.position.set(x,y+b*.5,z);body.name='cabin-body';
    const panelMaterials=new Map();
    const panel=(kind,length,height,px,py,pz,ry)=>{
      if(!panelMaterials.has(kind)){
        const atlas=map('cabin',{color:'#eee2c4',length,height,end:kind==='end'});
        const mat=material('#ffffff',atlas);resources.add(mat);panelMaterials.set(kind,mat);
      }
      const mat=panelMaterials.get(kind);
      const o=mesh(new T.PlaneGeometry(length,height),mat);o.name='cabin-panel';o.position.set(px,py,pz);o.rotation.y=ry;
    };
    for(const side of [-1,1]){
      panel('side',a,b,x,y+b*.5,z+side*(c*.5),side>0?0:Math.PI);
      panel('end',c,b,x+side*(a*.5),y+b*.5,z,side*Math.PI/2);
    }
    const roof=box(x,y+b+.05,z,a+.18,.12,c+.18,m.copper);roof.name='cabin-roof';
    return {x,y:y+b+.11,depth:c,front:x+a*.5};
  }
  function oar(side){
    const handle=new T.Vector3(-.65,.84,side*.28),tip=new T.Vector3(1.4,.18,side*1.82);
    const axis=tip.clone().sub(handle),length=axis.length();axis.normalize();
    const right=new T.Vector3().crossVectors(axis,new T.Vector3(0,1,0)).normalize(),normal=new T.Vector3().crossVectors(right,axis);
    const group=new T.Group();group.name='oar';group.position.copy(handle);group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,axis,normal));root.add(group);
    group.userData.dynamic=true;
    const shaft=mesh(new T.LatheGeometry([[0,0],[.029,0],[.029,length-.85],[.022,length-.62],[.010,length-.52],[0,length-.52]].map(p=>new T.Vector2(...p)),8),m.timber,group);shaft.name='oar-shaft';
    const start=length-.72,shape=new T.Shape();
    shape.moveTo(-.028,start);shape.quadraticCurveTo(-.055,start+.12,-.13,start+.25);shape.lineTo(-.145,length-.12);
    shape.quadraticCurveTo(-.14,length,-.055,length+.025);shape.lineTo(.055,length+.025);
    shape.quadraticCurveTo(.14,length,.145,length-.12);shape.lineTo(.13,start+.25);shape.quadraticCurveTo(.055,start+.12,.028,start);shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{depth:.024,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.006,bevelThickness:.006,curveSegments:3});g.translate(0,0,-.012);
    const blade=mesh(g,m.timber,group);blade.name='oar-blade';
    const f=(.95-.28)/(1.82-.28),lockPosition=handle.clone().lerp(tip,f);
    group.userData.rowlock=lockPosition.toArray();
    cyl(lockPosition.x,.515,lockPosition.z,.017,.07,m.brass);
    const lock=mesh(new T.TorusGeometry(.05,.009,4,12),m.brass);lock.position.copy(lockPosition);lock.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),axis);
  }
  function sail(points,striped=false){
    const [a,b,c,d]=points.map(p=>new T.Vector3(...p));const pos=[],uv=[],ind=[],n=quality.sail;
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/n;
      const p=a.clone().lerp(b,u).lerp(d.clone().lerp(c,u),v);
      p.z+=Math.sin(u*Math.PI)*Math.sin(v*Math.PI)*.5;
      pos.push(p.x,p.y,p.z);uv.push(u,v);
      if(i<n&&j<n){const k=j*(n+1)+i;ind.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();const cloth=mesh(g,striped?m.stripe:m.sail);cloth.name='sail-cloth';cloth.userData.corners=points;
    // Perimeter bolt ropes remain structural; stitchwork lives entirely in the atlas.
    for(let i=0;i<4;i++)if(new T.Vector3(...points[i]).distanceTo(new T.Vector3(...points[(i+1)%4]))>.001)spar(points[i],points[(i+1)%4],.018,m.rope).name='sail-edge';
  }

  function mast(x,height,spread,green=false){
    const y=deckY+.65;const shaft=spar([x,deckY,0],[x,height,0],.09);shaft.name='mast';cyl(x,height+.05,0,.13,.10,m.brass).name='mast-cap';
    const boomZ=spread*.32,gaffZ=spread*.2;
    spar([x,y+1,0],[x-spread,y+.88,boomZ],.055).name='boom';
    spar([x,height-1,0],[x-spread*.78,height-.55,gaffZ],.045).name='gaff';
    sail([[x,y+1,0],[x-spread,y+.88,boomZ],[x-spread*.78,height-.55,gaffZ],[x,height-1,0]],green);
    for(const side of [-1,1])for(const dx of [-1,1]){
      const xx=x+dx*.8,t=xx/(L*.5);
      tube([[xx,surface(t,1,side)[1],side*width(t)],[x,height-.5,0]],.017,m.rope).name='shroud';
    }
    // The sheet descends outboard of the cabin rather than cutting through it.
    const sheetX=x-spread,sheetT=sheetX/(L*.5);
    tube([[sheetX,y+.88,boomZ],[sheetX,surface(sheetT,1,1)[1],width(sheetT)]],.018,m.rope).name='mainsheet';
    for(const yy of [1.25,2,2.75])cyl(x,y+yy,0,.11,.055,m.brass);
  }
  function flag(x,y,z,width=1.3){
    const height=width/1.5;
    const staff=spar([x,y,z],[x,y+height+.22,z],.025,m.timber);staff.name='flagstaff';staff.userData.mount=[x,y,z];
    cyl(x,y+.0125,z,.065,.025,m.brass).name='flag-mount';
    if(textures){const tex=map('flag');
      const mat=new T.MeshStandardMaterial({map:tex,side:T.DoubleSide,roughness:1});resources.add(mat);
      const g=new T.PlaneGeometry(width,height,8,3),p=g.attributes.position;
      for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(p.getX(i)/width*9)*width*.045*(.5-p.getX(i)/width));g.computeVertexNormals();const o=mesh(g,mat);o.position.set(x-width*.5,y+.12+height*.5,z);o.name='state-flag';
    }else box(x-width*.5,y+.12+height*.5,z,width,height,.015,m.blue).name='state-flag';
  }
  function wheel(x,y,z){
    const group=new T.Group();group.position.set(x,y,z);group.userData.dynamic=true;root.add(group);wheels.push(group);
    for(const zz of [-.2,.2]){const ring=mesh(new T.TorusGeometry(1,.075,quality.radial,quality.torus),m.red,group);ring.position.z=zz;}
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      spar([0,0,-.22],[Math.cos(a),Math.sin(a),-.22],.035,m.dark,group);
      const paddle=box(Math.cos(a),Math.sin(a),0,.22,.13,.64,m.timber,group);paddle.rotation.z=a;
    }
    const hub=cyl(0,0,0,.18,.65,m.brass,group);hub.rotation.x=Math.PI/2;
  }
  if(id==='skiff'){
    for(let i=-2;i<=2;i++){
      const x=i*.82;
      const seatHalfWidth=Math.min(...[-.14,.14].map(dx=>{
        const t=(x+dx)/(L*.5),v=T.MathUtils.clamp((.22+D*.65-sheer(t))/D,0,1);
        return surface(t,v,1)[2]-.015;
      }));
      box(x,.27,0,.28,.1,seatHalfWidth*2,m.deck).name='thwart';
      const t=x/(L*.5),floorV=T.MathUtils.clamp((.046+D*.65-sheer(t))/D,0,1),rib=[];
      for(const side of [-1,1])for(let j=0;j<=12;j++){
        const v=side<0?.92+(floorV-.92)*j/12:floorV+(.92-floorV)*j/12;
        const p=surface(t,v,side);p[2]=side*Math.max(0,Math.abs(p[2])-.05);rib.push(p);
      }
      const frame=tube(rib,.022,m.timber,root,18);frame.name='rib';
      const vertices=frame.geometry.attributes.position;
      for(let n=0;n<vertices.count;n++)vertices.setY(n,Math.max(.018,vertices.getY(n)));
      frame.geometry.computeVertexNormals();
    }
    deck(.02,true);
    for(const side of [-1,1])oar(side);
    barrel(-1.64,.32,0,.4);coil(.82,.32,0,.21);
    const basket=mesh(new T.CylinderGeometry(.30,.24,.3,detail==='high'?16:quality.barrel,1,true),m.basket);basket.position.set(0,.47,.1);
    const rim=mesh(new T.TorusGeometry(.30,.018,quality.radial,detail==='high'?24:quality.torus),m.rope);rim.rotation.x=Math.PI/2;rim.position.set(0,.62,.1);
    const bottom=mesh(new T.CircleGeometry(.24,16),m.basket);bottom.rotation.x=-Math.PI/2;bottom.position.set(0,.325,.1);
    basket.name='Рыбная корзина';lantern(1.64,.45,0);
  }else{
    deck();
    if(id==='ferry'){
      const roofHeight=z=>{
        // Same twelve facets as the actual canvas, not a different smooth curve.
        const q=T.MathUtils.clamp((z+1.35)/2.7*12,0,12),i=Math.min(11,Math.floor(q)),f=q-i;
        const h=j=>2.95+Math.cos((-1.35+j*2.7/12)/1.35*Math.PI/2)*.45;
        return h(i)+(h(i+1)-h(i))*f;
      };
      for(const side of [-1,1]){
        box(-.1,deckY+.4,side*.97,4.5,.14,.38,m.timber).name='ferry-seat';
        box(-.1,deckY+.8,side*1.15,4.5,.48,.08,m.timber).name='ferry-back';
        for(const x of [-2.15,1.95]){
          box(x,deckY+.165,side*.97,.12,.33,.30,m.timber).name='ferry-leg';
          // Mortised into the back: its visible faces must not coincide with the board.
          box(x,deckY+.49,side*1.15,.09,.98,.06,m.timber).name='ferry-back-support';
        }
        for(const x of [-2.5,2.35])spar([x,deckY,side*1.08],[x,roofHeight(side*1.08)-.04,side*1.08],.045,m.edge).name='canopy-post';
      }
      const arch=x=>Array.from({length:17},(_,j)=>{const z=-1.31+j*2.62/16;return [x,roofHeight(z)-.02,z];});
      for(const x of [-2.76,-2.5,2.35,2.76]){
        const beam=tube(arch(x),.025,m.edge);beam.name='canopy-beam';const p=beam.geometry.attributes.position;
        for(let j=0;j<p.count;j++)p.setY(j,Math.min(p.getY(j),roofHeight(p.getZ(j))));
        beam.geometry.computeVertexNormals();
      }
      for(let i=0;i<12;i++){
        const x=-2.8+i*(5.6/12),pos=[],uv=[],ind=[];
        for(let j=0;j<=12;j++)for(const dx of [0,5.6/12]){
          const z=-1.35+j*2.7/12;pos.push(x+dx,roofHeight(z),z);uv.push(dx/(5.6/12),j/12);
          if(j<12&&dx===0){const k=j*2;ind.push(k,k+1,k+2,k+1,k+3,k+2);}
        }
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();mesh(g,i%2?m.sail:m.stripe).name='canopy-cloth';
      }
      spar([-2.55,deckY+1.1,-1.08],[2.4,deckY+1.1,-1.08],.035,m.timber);crate(3.1,deckY,0,.65);coil(-3.5,deckY,0);
      spar([-2.5,2.7,1.08],[-2.46,2.66,1.08],.018,m.dark);lantern(-2.46,2.5,1.08);
    }
    if(id==='schooner'||id==='cutter'){
      const large=id==='schooner';
      const mainX=large?.9:1.1,mainHeight=large?10.5:9.4;
      mast(mainX,mainHeight,large?4.1:5);
      flag(mainX,mainHeight+.10,0);
      if(large)mast(-3.8,8.7,2.9);
      const tack=[L*.62,deckY+1.3,0],head=[mainX,mainHeight-.18,0];
      spar([L*.35,deckY,0],tack,.065).name='bowsprit';
      sail([[mainX,deckY+1.15,0],tack,head,head]);
      const house=cabin(-L*(large?.31:.27),deckY,0,large?2.6:2.3,1.2,large?2.7:1.8);
      for(const side of [-1,1]){
        railing(-L*.35,L*.25,deckY,side*B*.43);


      }
      tube(hullLoop(.72),.065,m.brass,root,quality.loop,true).name='hull-trim';
      box(-.8,deckY+.12,0,1.5,.24,1.5,m.dark).name='hatch';box(-.8,deckY+.26,0,1.3,.06,1.3,m.deck).name='hatch-lid';
      for(let i=0;i<(large?4:2);i++)crate(2.2+(i%2)*.85,deckY,Math.floor(i/2)*1.05-.5,.7);
      barrel(-2,deckY,large?1.25:.9,.55);coil(3.6,deckY,-.7,.32);
      const helmY=deckY+.8,helmX=Math.max(-L*.17,house.front+.55),steering=new T.Group();steering.name='helm';root.add(steering);
      const helm=mesh(new T.TorusGeometry(.3,.035,6,16),m.timber,steering);helm.position.set(helmX,helmY,0);helm.rotation.y=Math.PI/2;helm.name='helm-rim';
      for(let i=0;i<8;i++){const a=i*Math.PI/4;spar([helmX,helmY,0],[helmX,helmY+Math.sin(a)*.39,Math.cos(a)*.39],.018,m.brass,steering);}
      const hub=cyl(helmX,helmY,0,.075,.14,m.brass,steering);hub.rotation.z=Math.PI/2;
      spar([helmX,deckY,0],[helmX,helmY,0],.05,m.timber,steering).name='helm-post';lantern(house.x,house.y+.13,0);

    }
    if(id==='tug'){
      const tugHouse=cabin(-2.1,deckY,0,2.6,1.7,2.7);flag(tugHouse.x,tugHouse.y,0,1.0);
      const boiler=cyl(.75,deckY+.6,0,.66,3,m.black);boiler.rotation.z=Math.PI/2;
      for(const x of [-.4,.8,1.9]){const o=cyl(x,deckY+.6,0,.68,.08,m.brass);o.rotation.z=Math.PI/2;}
      cyl(.6,deckY+2.4,0,.34,3.2,m.dark);cyl(.6,deckY+3.8,0,.37,.22,m.brass);
      const funnelRim=cyl(.6,deckY+4.06,0,.43,.2,m.black);
      funnelRim.name='funnel-rim';
      const outlet=new T.Object3D();
      outlet.name=VESSEL_SMOKE_OUTLET;
      outlet.position.copy(funnelRim.position);
      outlet.position.y+=funnelRim.geometry.parameters.height/2;
      root.add(outlet);
      for(const z of [-2.15,2.15]){wheel(-.2,deckY-.1,z);box(-.2,deckY+1.18,z,2.6,.16,.87,m.red);
        for(const x of [-1.3,.9])spar([x,deckY,Math.sign(z)*1.65],[x,deckY+1.1,z],.035,m.dark);}
      for(const side of [-1,1])railing(-4.1,-3.3,deckY,side*1.2);
      tube([[-3.3,deckY,-.9],[-3.3,deckY+1.2,0],[-3.3,deckY,.9]],.065,m.dark);
      coil(-3.9,deckY,0,.35);barrel(3.4,deckY,.2,.65);
      spar([2,deckY+.3,-.4],[2.8,deckY+.3,-.4],.06,m.brass);
    }
  }
  // Merge static fittings by material; paddle wheels and oars stay independent.
  root.updateMatrixWorld(true);
  function batch(parent){
  const batches=new Map(),remove=[],inverse=new T.Matrix4().copy(parent.matrixWorld).invert();
  parent.traverse(o=>{
    if(!o.isMesh||(parent===root&&o.parent?.userData.dynamic))return;
    const geo=o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
    const flat=geo.index?geo.toNonIndexed():geo;if(flat!==geo)geo.dispose();
    // Every primitive supplies position, normal and UV to make batching predictable.
    const key=o.material;const list=batches.get(key)||[];list.push(flat);batches.set(key,list);remove.push(o);
  });
  for(const o of remove){o.removeFromParent();o.geometry.dispose();resources.delete(o.geometry);}
  for(const [mat,list] of batches){const g=mergeGeometries(list);if(g){const indexed=mergeVertices(g,1e-5);g.dispose();mesh(removeEmptyTriangles(indexed,detail==='high'?0:1e-18),mat,parent);}for(const item of list)item.dispose();}
  }
  if(mergeStatic){for(const moving of root.children.filter(o=>o.userData.dynamic))batch(moving);batch(root);}
  hullMeshes.length=0;hullLining.length=0;hullSlices.clear();
  root.userData.vesselId=id;root.userData.detail=detail;
  return {group:root,data,
    replaceGeometry(object,next){const old=object.geometry;resources.delete(old);resources.add(next);object.geometry=next;old.dispose();},
    update(time){for(const w of wheels)w.rotation.z=-time*.7;},
    dispose(){if(disposed)return;disposed=true;const geometries=new Set(resources),materials=new Set(Object.values(m));root.traverse(o=>{if(o.isMesh){geometries.add(o.geometry);materials.add(o.material);}});for(const r of geometries)r.dispose();for(const mat of materials)mat.dispose();for(const tex of maps.values())releasePaintedMap(tex);root.removeFromParent();},
  };
}
