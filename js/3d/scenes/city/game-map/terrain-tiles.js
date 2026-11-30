// Tile the existing triangles. All views keep the exact same terrain samples,
// UVs and normals, including along shared tile edges.
export function createTerrainTiles(T,geometry,material){
  const root=new T.Group();
  root.name='Рельеф города';
  root.visible=false;
  const {widthSegments:columns,heightSegments:rows}=geometry.parameters;
  const step=16,source=geometry.index.array,position=geometry.attributes.position;
  const indices=new source.constructor(source.length),ranges=[],probe=new T.Vector3();
  let offset=0;
  for(let z=0;z<rows;z+=step)for(let x=0;x<columns;x+=step){
    const endX=Math.min(x+step,columns),endZ=Math.min(z+step,rows),start=offset;
    const bounds=new T.Box3();
    for(let row=z;row<=endZ;row++)for(let col=x;col<=endX;col++){
      bounds.expandByPoint(probe.fromBufferAttribute(position,row*(columns+1)+col));
    }
    for(let row=z;row<endZ;row++){
      const first=(row*columns+x)*6,last=(row*columns+endX)*6;
      indices.set(source.subarray(first,last),offset);
      offset+=last-first;
    }
    ranges.push({start,count:offset-start,bounds});
  }
  const index=new T.BufferAttribute(indices,1);
  for(const {start,count,bounds} of ranges){
    const range=new T.BufferGeometry();
    range.attributes=geometry.attributes;
    range.setIndex(index);
    range.setDrawRange(start,count);
    range.boundingBox=bounds;
    range.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
    const tile=new T.Mesh(range,material);
    tile.castShadow=tile.receiveShadow=true;
    root.add(tile);
  }
  return {root,dispose(){
    root.removeFromParent();
    for(const tile of root.children)tile.geometry.dispose();
  }};
}
