import {fadeMapSurface,horizonDepth,horizonWidth} from './horizon.js';
import {palaceGateDepth,palaceLocal,palacePoint,seeded} from './plan.js';
import {palaceGardenJunction,palaceWalk,palaceWalkStart} from './places.js';

export function createPalaceAvenue(T,terrainHeight,pavingMaterial){
  const root=new T.Group();
  root.name='Парадная аллея дворца';
  const halfWidth=palaceWalk.width/2,end=palaceGateDepth;
  const rows=Math.ceil((end-palaceWalkStart)/1.6),columns=6;
  const rowStep=(end-palaceWalkStart)/rows,columnStep=palaceWalk.width/columns;
  const positions=[],uv=[],indices=[],colors=[];
  const clamp01=t=>Math.max(0,Math.min(1,t));

  for(let row=0;row<=rows;row++)for(let column=0;column<=columns;column++){
    const depth=palaceWalkStart+row*rowStep,side=-halfWidth+column*columnStep;
    const [x,z]=palacePoint(side,depth);
    const landing=clamp01(Math.min(depth-palaceWalkStart,end-depth)/4);
    const crown=1-(side/halfWidth)**2;
    const y=terrainHeight(x,z)+.035+landing*(.10+.14*crown);
    positions.push(x,y,z);
    uv.push(x/horizonWidth+.5,.5-z/horizonDepth);
    // Light bands of stone sit against a warmer edge beside the curb.
    const shade=.90+.1*crown;
    colors.push(shade,shade,shade);
    if(row<rows&&column<columns){
      const a=row*(columns+1)+column,b=a+columns+1;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const paving=new T.BufferGeometry();
  paving.setIndex(indices);
  paving.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  paving.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  paving.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  paving.computeVertexNormals();
  const surface=new T.Mesh(paving,pavingMaterial);
  surface.name='Мощение парадной аллеи';
  surface.receiveShadow=true;
  root.add(surface);

  const heights=paving.attributes.position;
  function heightAt(x,z){
    const [side,depth]=palaceLocal(x,z);
    if(Math.abs(side)>halfWidth||depth<palaceWalkStart||depth>end)return null;
    const u=(side+halfWidth)/columnStep,v=(depth-palaceWalkStart)/rowStep;
    const column=Math.min(columns-1,Math.floor(u)),row=Math.min(rows-1,Math.floor(v));
    const a=row*(columns+1)+column,b=a+columns+1,dx=u-column,dz=v-row;
    const top=heights.getY(a),bottom=heights.getY(b),left=heights.getY(a+1),right=heights.getY(b+1);
    return dx+dz<=1?top+(left-top)*dx+(bottom-top)*dz:right+(bottom-right)*(1-dx)+(left-right)*(1-dz);
  }

  const stones=[],stoneColors=[],random=seeded(8116);
  const tint=new T.Color('#baa685');
  const profile=[[-.30,-.32],[-.30,.25],[-.16,.43],[.16,.43],[.30,.28],[.30,-.32]];
  const curbRanges=[[palaceWalkStart+.9,palaceGardenJunction-3.1],[palaceGardenJunction+3.1,end-4.2]];
  const triangle=(a,b,c,shade)=>{
    stones.push(...a,...b,...c);
    for(let i=0;i<3;i++)stoneColors.push(tint.r*shade,tint.g*shade,tint.b*shade);
  };
  const quad=(a,b,c,d,shade)=>{
    triangle(a,b,c,shade);
    triangle(a,c,d,shade);
  };
  for(const sign of [-1,1])for(const [start,stop] of curbRanges){
    const count=Math.ceil((stop-start)/2.1),span=(stop-start)/count;
    for(let i=0;i<count;i++){
      const stoneStart=start+i*span+.024,stoneEnd=start+(i+1)*span-.024;
      const section=depth=>profile.map(([offset,height])=>{
        const [x,z]=palacePoint(sign*(halfWidth+offset),depth);
        const rise=1+.52*clamp01((depth-99)/22);
        return [x,terrainHeight(x,z)+height*rise,z];
      });
      const from=section(stoneStart),to=section(stoneEnd),tone=.91+random()*.15;
      for(let k=1;k<profile.length;k++)quad(from[k-1],to[k-1],to[k],from[k],tone*(k===1||k===5 ? .69 : 1));
      for(let k=1;k<profile.length-1;k++){
        triangle(from[0],from[k],from[k+1],tone*.74);
        triangle(to[0],to[k+1],to[k],tone*.74);
      }
    }
  }
  for(const sign of [-1,1]){
    const depth=end-4.25,side=sign*(halfWidth+.27);
    const floor=terrainHeight(...palacePoint(side,depth));
    const rings=[[.57,-.33],[.57,.12],[.42,.22],[.42,1.19],[.55,1.26],[.55,1.45],[.48,1.52]]
      .map(([half,height])=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>{
        const [x,z]=palacePoint(side+u*half,depth+v*half);
        return [x,floor+height,z];
      }));
    for(let i=1;i<rings.length;i++)for(let corner=0;corner<4;corner++){
      const next=(corner+1)%4,a=rings[i-1],b=rings[i];
      quad(a[corner],a[next],b[next],b[corner],i===4||i===6?1.04:.87);
    }
    const [a,b,c,d]=rings.at(-1);
    quad(d,c,b,a,1.07);
  }
  const curb=new T.BufferGeometry();
  curb.setAttribute('position',new T.Float32BufferAttribute(stones,3));
  curb.setAttribute('color',new T.Float32BufferAttribute(stoneColors,3));
  curb.computeVertexNormals();
  const masonry=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  fadeMapSurface(T,masonry);
  const edging=new T.Mesh(curb,masonry);
  edging.name='Каменный бордюр аллеи';
  edging.receiveShadow=edging.castShadow=true;
  root.add(edging);

  return {root,heightAt,dispose(){
    root.removeFromParent();
    paving.dispose();curb.dispose();masonry.dispose();
  }};
}
