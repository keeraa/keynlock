import {bridges,toWorld,WATER_LEVEL} from './plan.js';
import {groundHeight} from './heightfield.js';

const smooth=t=>{
  const v=Math.max(0,Math.min(1,t));
  return v*v*(3-2*v);
};

export function bridgeLayout([from,to,width,waterway]){
  const main=waterway==='river';
  const [x,z]=toWorld(from),[endX,endZ]=toWorld(to);
  const span=Math.hypot(endX-x,endZ-z),dx=(endX-x)/span,dz=(endZ-z)/span;
  const approach=main?14:7;
  const ax=x-dx*approach,az=z-dz*approach,bx=endX+dx*approach,bz=endZ+dz*approach;
  const length=span+approach*2;
  const left=groundHeight(ax,az)+.04,right=groundHeight(bx,bz)+.04;
  const peak=WATER_LEVEL+(main?18:10);
  const arches=(main?[.26,.74]:[.5]).map(t=>({
    center:approach+span*t,radius:span*(main?.205:.35),rise:main?16.8:8.6,
  }));
  function deckHeight(distance){
    if(distance<arches[0].center)return left+(peak-left)*smooth(distance/arches[0].center);
    const last=arches.at(-1).center;
    return peak+(right-peak)*smooth((distance-last)/(length-last));
  }
  return {ax,az,length,width,dx,dz,base:WATER_LEVEL-.8,arches,deckHeight};
}

export function createCrossings(T,scene){
  const stone=new T.MeshLambertMaterial({color:'#b49d77',side:T.DoubleSide});
  const masonry=new T.MeshLambertMaterial({color:stone.color,side:T.DoubleSide,vertexColors:true});
  const road=new T.MeshLambertMaterial({color:'#dbc59c'});
  const geometries=[];
  const group=new T.Group(),lamps=[];
  group.name='Мосты';
  for(const bridge of bridges){
    const {ax,az,length,width,dx,dz,base,arches,deckHeight}=bridgeLayout(bridge);
    const samples=40;
    const level=t=>deckHeight(t*length);
    for(const t of (arches.length===2?[.14,.37,.63,.86]:[.22,.78]))for(const side of [-1,1]){
      const offset=(width/2-.89)*side;
      lamps.push({x:ax+dx*length*t-dz*offset,z:az+dz*length*t+dx*offset,
        yaw:Math.atan2(dz*side,-dx*side),lightDirection:[dz*side,-dx*side],level:level(t)+.025,style:'gas'});
    }
    const arch=new T.Shape();
    arch.moveTo(0,base);
    for(let i=0;i<=samples;i++)arch.lineTo(length*i/samples,level(i/samples));
    arch.lineTo(length,base);
    for(const {center,radius,rise} of arches.toReversed()){
      for(let k=0;k<=20;k++){
        const theta=Math.PI*k/20;
        arch.lineTo(center+radius*Math.cos(theta),base+rise*Math.sin(theta));
      }
    }
    arch.closePath();
    const root=new T.Group();
    root.position.set(ax,0,az);
    root.rotation.y=Math.atan2(-dz,dx);
    const shell=new T.ExtrudeGeometry(arch,{depth:width,bevelEnabled:false});
    shell.translate(0,0,-width/2);
    const {position,normal}=shell.attributes;
    const colors=new Float32Array(position.count*3);
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i);
      const atOpening=arches.some(({center,radius})=>Math.abs(x-center)<=radius+.01);
      // The vault keeps its shade even when the light comes from the far bank.
      const vault=atOpening&&Math.abs(normal.getZ(i))<.2&&y<deckHeight(x)-.04;
      const heightShade=smooth((y-base)/5);
      const shade=vault?.55+.15*heightShade:.82+.18*heightShade;
      colors.set([shade,shade,shade],i*3);
    }
    shell.setAttribute('color',new T.BufferAttribute(colors,3));
    const mesh=new T.Mesh(shell,masonry);
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    geometries.push(shell);

    for(const [z,thickness,offset,material] of [[0,width-.7,.025,road],
      [-width/2+.25,.5,.85,stone],[width/2-.25,.5,.85,stone]]){
      const points=[];
      for(let i=0;i<samples;i++){
        const a=i/samples,b=(i+1)/samples,ya=level(a)+offset,yb=level(b)+offset;
        points.push(a*length,ya,z-thickness/2,a*length,ya,z+thickness/2,b*length,yb,z+thickness/2,
          a*length,ya,z-thickness/2,b*length,yb,z+thickness/2,b*length,yb,z-thickness/2);
        if(material===stone)for(const side of [-1,1]){
          const edge=z+side*thickness/2,x0=a*length,x1=b*length;
          points.push(x0,ya,edge,x1,yb,edge,x1,yb-offset,edge,
            x0,ya,edge,x1,yb-offset,edge,x0,ya-offset,edge);
        }
      }
      const path=new T.BufferGeometry();
      path.setAttribute('position',new T.Float32BufferAttribute(points,3));
      path.computeVertexNormals();
      const cap=new T.Mesh(path,material);
      cap.receiveShadow=true;
      cap.castShadow=material===stone;
      root.add(cap);
      geometries.push(path);
    }
    group.add(root);
  }
  scene.add(group);
  return {lamps,deckMaterial:road,dispose(){
    scene.remove(group);
    for(const geometry of geometries)geometry.dispose();
    stone.dispose();masonry.dispose();road.dispose();
  }};
}

