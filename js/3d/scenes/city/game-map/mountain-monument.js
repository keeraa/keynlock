import {mergeGeometries} from '../vendor/utils/BufferGeometryUtils.js';
import {fadeMapSurface} from './horizon.js';
import {mountainMonument} from './places.js';
import {createMonumentPaint} from './monument-paint.js';

// An open section makes the cape wrap around the figure without closing
// over the coat. Closed sections give the cloth and boots their silhouette.
function loft(T,rings,{segments=12,gap=0,fold=0,seam=0}={}){
  const positions=[],uvs=[],indices=[];
  const bottom=rings[0][0],height=rings.at(-1)[0]-bottom;
  for(const [j,[y,x,z,rx,rz]] of rings.entries()){
    for(let i=0;i<=segments;i++){
      const angle=seam+gap+(Math.PI*2-2*gap)*i/segments;
      const pleat=1+fold*(Math.sin(angle*7+.21*j)+.34*Math.sin(angle*11-.65*j));
      positions.push(x+Math.sin(angle)*rx*pleat,y,z+Math.cos(angle)*rz*pleat);
      uvs.push(i/segments,(y-bottom)/height);
      if(j&&i){
        const a=(j-1)*(segments+1)+i-1,b=a+segments+1;
        indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  if(!gap){
    for(let i=1;i<segments-1;i++){
      indices.push(0,i+1,i);
      const last=(rings.length-1)*(segments+1);
      indices.push(last,last+i,last+i+1);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  if(!gap){
    const normal=geometry.getAttribute('normal');
    for(let j=0;j<rings.length;j++){
      const a=j*(segments+1),b=a+segments;
      const n=new T.Vector3().fromBufferAttribute(normal,a).add(new T.Vector3().fromBufferAttribute(normal,b)).normalize();
      normal.setXYZ(a,n.x,n.y,n.z);
      normal.setXYZ(b,n.x,n.y,n.z);
    }
  }
  return geometry;
}

export function createMountainMonument(T,scene,surfaceHeight){
  const {x,z,yaw,bounds}=mountainMonument;
  const support=bounds.map(([u,v])=>surfaceHeight(x+(u-x)*.72,z+(v-z)*.72));
  support.push(surfaceHeight(x,z));
  const level=Math.max(...support),low=Math.min(...support);
  const root=new T.Group();
  root.name='Горный монумент';
  root.position.set(x,level,z);
  root.rotation.y=yaw;
  scene.add(root);

  const paint=createMonumentPaint(T);
  const figure=new T.MeshStandardMaterial({map:paint.texture,vertexColors:true,roughness:.88,side:T.DoubleSide});
  const stone=new T.MeshStandardMaterial({vertexColors:true,roughness:.95});
  fadeMapSurface(T,figure);
  fadeMapSurface(T,stone);
  const groups=new Map([[figure,[]],[stone,[]]]);
  const color=new T.Color();
  function add(geometry,tone,material=figure){
    if(geometry.index){
      const unfolded=geometry.toNonIndexed();
      geometry.dispose();
      geometry=unfolded;
    }
    const p=geometry.getAttribute('position'),shades=new Float32Array(p.count*3);
    if(material===figure)paint.applyUV(geometry,tone);
    color.set(material===figure?'#ffffff':tone);
    for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),w=p.getZ(i);
      const patina=.98+.026*Math.sin(u*2.71+v*.9+w*4.2)+.017*Math.cos(v*4.9-u*1.4);
      shades.set([color.r*patina,color.g*patina,color.b*patina],i*3);
    }
    geometry.setAttribute('color',new T.BufferAttribute(shades,3));
    groups.get(material).push(geometry);
  }
  const sphere=(position,dimensions,tone,tilt=0)=>{
    const geometry=new T.SphereGeometry(1,12,8).scale(...dimensions).rotateZ(tilt).translate(...position);
    add(geometry,tone);
  };
  function beam(from,to,atStart,atEnd,tone){
    const a=new T.Vector3(...from),b=new T.Vector3(...to),direction=new T.Vector3().subVectors(b,a);
    const geometry=new T.CylinderGeometry(atEnd,atStart,direction.length(),10);
    geometry.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize()));
    geometry.translate(...a.add(b).multiplyScalar(.5).toArray());
    add(geometry,tone);
  }
  const slab=(u,y,v,w,h,d,tone)=>add(new T.BoxGeometry(w,h,d).translate(u,y,v),tone,stone);

  const foundationDepth=level-low+1.8;
  slab(0,-foundationDepth/2+.12,0,41,foundationDepth,31,'#a49c87');
  slab(0,.49,0,44,1.02,34,'#b9b29b');
  slab(0,1.31,-1,32,.69,25,'#c6bea6');
  slab(0,3.72,-1,26,4.31,20,'#aba58e');
  slab(0,5.7,-1,28,.77,21.4,'#cbc4ab');
  slab(0,6.47,-1,29,.67,22,'#b2ab92');
  // The five steps sit on the terrace and meet the front of the first plinth.
  slab(0,3.70,9.10,10.5,2.05,.39,'#6d7768');
  for(let step=0;step<5;step++){
    const height=.135*(5-step);
    slab(0,1+height/2,11.8+step*.68,14,height,.71,'#b8b19a');
  }

  // Boots and the divided coat show the stance below the sweep of the cape.
  for(const side of [-1,1]){
    const sx=side*.58,front=side<0?.22:.02;
    add(loft(T,[[0,sx,front+.20,.31,.58],[.19,sx,front+.19,.32,.58],
      [.42,sx,front,.29,.39],[.86,sx,front-.10,.26,.27],[1.39,sx,front-.12,.31,.30],
      [2.02,sx,front-.14,.36,.36],[2.50,sx*.95,front-.16,.39,.35],[3.76,side*.5,-.04,.49,.42]],
      {seam:-Math.PI}),'boots');
    add(loft(T,[[2.23,side*.67,-.04,.57,.47],[2.39,side*.62,.01,.62,.55],
      [3.25,side*.53,.02,.58,.55],[4.45,side*.44,0,.53,.57]],{seam:-Math.PI,fold:.032}),'skirts');
  }
  add(loft(T,[[4.06,0,0,.91,.52],[4.31,0,.02,.89,.55],[4.80,0,0,.86,.52],
    [5.62,0,0,1.02,.59],[6.18,0,-.04,1.21,.62],[6.54,0,-.04,1.09,.53],
    [6.74,0,-.03,.62,.39],[6.92,0,-.03,.38,.31]],{segments:20,seam:-Math.PI}),'coat');
  add(loft(T,[[4.40,0,.035,.91,.59],[4.49,0,.042,.93,.62],[4.66,0,.037,.92,.59]],
    {segments:20,seam:-Math.PI}),'belt');

  const cloak=[
    [.24,-.18,-.48,2.16,.94],[.62,-.15,-.52,2.17,.99],[1.70,-.16,-.43,2.01,.98],
    [2.86,-.09,-.34,1.78,.97],[4.10,-.025,-.29,1.52,.86],[5.19,.03,-.27,1.38,.78],
    [5.93,.025,-.21,1.43,.73],[6.37,0,-.18,1.34,.64],[6.56,0,-.12,1.17,.53],
    [6.72,0,-.15,.92,.48],[6.88,0,-.13,.57,.39],[7.015,0,-.08,.31,.25],
  ];
  add(loft(T,cloak,{segments:32,gap:.65,fold:.09}),'cape');
  add(loft(T,[[5.97,0,.588,.15,.062],[6.28,0,.509,.29,.06],[6.56,0,.38,.22,.071]],
    {segments:11,fold:.055}),'linen');

  // The lifted arm and the scroll hand are separate silhouettes.
  const raisedShoulder=[-1.02,6.38,.08],raisedElbow=[-1.94,6.96,.25],raisedWrist=[-2.65,7.94,.40];
  beam(raisedShoulder,raisedElbow,.43,.32,'sleeve');
  sphere(raisedElbow,[.326,.315,.323],'sleeve');
  beam(raisedElbow,raisedWrist,.32,.228,'sleeve');
  beam([-2.52,7.75,.37],[-2.70,8.015,.42],.249,.234,'linen');
  sphere([-2.84,8.23,.43],[.23,.35,.145],'skin',.52);
  for(const [start,middle,end] of [
    [[-3.00,8.28,.50],[-3.18,8.34,.49],[-3.31,8.44,.43]],
    [[-2.99,8.44,.48],[-3.30,8.68,.46],[-3.44,8.73,.38]],
    [[-2.94,8.50,.47],[-3.17,8.82,.45],[-3.33,8.92,.37]],
    [[-2.83,8.54,.45],[-2.97,8.86,.45],[-3.09,8.96,.41]],
    [[-2.75,8.46,.46],[-2.72,8.71,.44],[-2.79,8.82,.41]],
  ]){
    beam(start,middle,.069,.058,'skin');
    beam(middle,end,.060,.045,'skin');
    sphere(end,[.046,.047,.047],'skin');
  }
  beam([1.035,6.35,.00],[1.40,5.29,.09],.407,.286,'sleeve');
  sphere([1.40,5.29,.09],[.292,.31,.314],'sleeve');
  beam([1.40,5.29,.09],[1.44,5.10,.66],.292,.206,'sleeve');
  beam([1.44,5.14,.49],[1.515,5.10,.713],.224,.223,'skin');
  beam([1.41,4.71,.81],[2.06,6.34,.81],.226,.247,'sealedScroll');
  beam([2.025,6.26,.81],[2.078,6.39,.81],.260,.258,'scroll');
  beam([2.073,6.376,.81],[2.09,6.415,.81],.165,.16,'boots');
  sphere([1.52,5.11,.79],[.217,.206,.135],'skin',.3);
  // Texture carries the expression and embroidery. Geometry keeps the head and nose readable in profile.
  beam([0,6.53,-.02],[.018,7.18,.015],.286,.271,'skin');
  add(loft(T,[[6.93,.045,.03,.225,.245],[7.09,.062,.035,.34,.32],[7.28,.068,.028,.447,.409],
    [7.55,.07,.002,.465,.435],[7.83,.058,-.027,.418,.432],[8.025,.03,-.075,.30,.32],
    [8.102,.005,-.085,.13,.17]],{segments:20,seam:-Math.PI}),'face');
  sphere([.067,7.76,-.22],[.481,.513,.376],'hair',-.13);
  for(const [u,v,w,r] of [[-.33,7.49,-.22,.21],[-.415,7.72,-.18,.22],[-.35,7.94,-.12,.23],
    [-.16,8.055,-.11,.25],[.09,8.09,-.12,.225],[.284,8.025,-.155,.207],[.43,7.85,-.17,.195],
    [.455,7.59,-.22,.176],[-.30,7.24,-.25,.16]])sphere([u,v,w],[r,r*1.25,r],'hair',-.21);
  for(const side of [-1,1]){
    sphere([.073+side*.442,7.43,.019],[.081,.146,.073],'skin',side*.12);
  }
  sphere([.105,7.437,.432],[.095,.149,.146],'skin',.18);
  sphere([.079,7.13,.251],[.30,.222,.213],'hair',-.11);

  const figureScale=7.05,topOfPlinth=6.805;
  for(const geometry of groups.get(figure)){
    geometry.scale(figureScale,figureScale,figureScale);
    geometry.translate(0,topOfPlinth,0);
  }
  const meshes=[];
  for(const [material,parts] of groups){
    const merged=mergeGeometries(parts);
    for(const part of parts)part.dispose();
    const mesh=new T.Mesh(merged,material);
    mesh.name=material===figure?'Фигура в плаще':'Каменный постамент';
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    meshes.push(mesh);
  }
  root.userData.footLevel=level+topOfPlinth;
  return {dispose(){
    root.removeFromParent();
    for(const mesh of meshes)mesh.geometry.dispose();
    paint.texture.dispose();figure.dispose();stone.dispose();
  }};
}
