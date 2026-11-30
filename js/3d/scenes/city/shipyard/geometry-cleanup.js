// @ts-check
import * as T from '../vendor/three.js';

/** Removes only zero-area or exactly duplicated triangles; attributes stay intact. */
export function removeEmptyTriangles(geometry,epsilon=1e-18){
  const index=geometry.index,p=geometry.attributes.position,kept=[],seen=new Set();
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),ab=new T.Vector3(),ac=new T.Vector3();
  for(let i=0;i<index.count;i+=3){
    const x=index.getX(i),y=index.getX(i+1),z=index.getX(i+2);
    a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);c.fromBufferAttribute(p,z);
    if(ab.subVectors(b,a).cross(ac.subVectors(c,a)).lengthSq()<=epsilon)continue;
    const key=x<=y&&x<=z?`${x},${y},${z}`:y<=z?`${y},${z},${x}`:`${z},${x},${y}`;
    if(seen.has(key))continue;seen.add(key);kept.push(x,y,z);
  }
  geometry.setIndex(kept);return geometry;
}

/** Exact straight runs on a planar contour need only their two end points. */
export function removeCollinearPoints(points){
  return points.filter((b,i)=>{
    const a=points[(i+points.length-1)%points.length],c=points[(i+1)%points.length];
    const cross=(b[0]-a[0])*(c[2]-b[2])-(b[2]-a[2])*(c[0]-b[0]);
    return Math.abs(cross)>1e-11;
  });
}
