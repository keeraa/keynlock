// Strip triangles fully enclosed by another opaque box in the same template.
// The exterior silhouette, UVs and normals of the surviving faces stay intact.
export function visibleHouseSurfaces(T,root){
  const surfaces=[];
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const {geometry,material}=mesh;
    if(geometry.boundingBox===null)geometry.computeBoundingBox();
    surfaces.push({mesh,material,bounds:geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)});
  });
  const boxes=surfaces.filter(({mesh,material})=>mesh.geometry.type==='BoxGeometry'&&
    mesh.geometry.index?.count===36&&mesh.geometry.drawRange.count===Infinity&&
    !material.transparent&&material.opacity===1&&material.alphaTest===0&&material.side!==T.BackSide)
    .map(({mesh,bounds})=>({mesh,bounds,local:mesh.geometry.boundingBox.clone().expandByScalar(-.001),
      inverse:mesh.matrixWorld.clone().invert()}));
  const transform=new T.Matrix4(),point=new T.Vector3();
  return surfaces.flatMap(({mesh,material,bounds})=>{
    const geometry=mesh.geometry,position=geometry.getAttribute('position');
    const count=geometry.index?.count??position.count;
    let kept=null;
    for(const box of boxes){
      if(box.mesh===mesh||!box.bounds.intersectsBox(bounds)||box.local.isEmpty())continue;
      transform.multiplyMatrices(box.inverse,mesh.matrixWorld);
      const inside=new Uint8Array(position.count);
      let contained=0;
      for(let i=0;i<inside.length;i++){
        point.fromBufferAttribute(position,i).applyMatrix4(transform);
        if(box.local.containsPoint(point)){inside[i]=1;contained++;}
      }
      if(contained<3)continue;
      const source=kept??geometry.index?.array;
      const visible=[];
      for(let i=0;i<(kept?.length??count);i+=3){
        const a=source?source[i]:i,b=source?source[i+1]:i+1,c=source?source[i+2]:i+2;
        if(!inside[a]||!inside[b]||!inside[c])visible.push(a,b,c);
      }
      kept=visible;
      if(!kept.length)return [];
    }
    return [{mesh,material,...(kept&&kept.length<count?{triangleIndices:kept}:{})}];
  });
}
