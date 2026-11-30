export function worldRoofUvScale(T,mesh,matrixWorld){
  const geometry=mesh.geometry,uv=geometry.getAttribute('uv'),position=geometry.getAttribute('position');
  const index=geometry.index;
  const [a,b,c]=[0,1,2].map(i=>index?.getX(i)??i);
  const du1=uv.getX(b)-uv.getX(a),du2=uv.getX(c)-uv.getX(a);
  const dv1=uv.getY(b)-uv.getY(a),dv2=uv.getY(c)-uv.getY(a);
  const area=du1*dv2-du2*dv1;
  if(Math.abs(area)<.00001)return [1,1];
  const origin=new T.Vector3().fromBufferAttribute(position,a).applyMatrix4(matrixWorld);
  const first=new T.Vector3().fromBufferAttribute(position,b).applyMatrix4(matrixWorld).sub(origin);
  const second=new T.Vector3().fromBufferAttribute(position,c).applyMatrix4(matrixWorld).sub(origin);
  // Convert the source sheet's UV gradients into metres on the scaled roof.
  // This also handles a shallow, exceptionally long warehouse pitch.
  const along=first.clone().multiplyScalar(dv2).addScaledVector(second,-dv1).length()/Math.abs(area);
  const slope=second.multiplyScalar(du1).addScaledVector(first,-du2).length()/Math.abs(area);
  return [along/12,slope/6.2];
}
