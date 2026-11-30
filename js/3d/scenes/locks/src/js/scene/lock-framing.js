/** Frame the mechanism in the stage between the menu and the tool previews. */
export function createLockFraming({THREE,camera,controls,root,canvas,panel,wrenchPicker,oilTool}){
  const bounds=new THREE.Box3(),meshBounds=new THREE.Box3();
  const center=new THREE.Vector3(),back=new THREE.Vector3(),right=new THREE.Vector3();
  const up=new THREE.Vector3(),corner=new THREE.Vector3(),originalTarget=new THREE.Vector3();
  let originalDistance=0,originalMaxDistance=0,active=false;
  let layout=null,layoutDirty=true,settled=false;
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(()=>{layoutDirty=true;}):null;
  for(const element of [canvas,panel,wrenchPicker,oilTool])observer?.observe(element);

  function measureLayout(){
    const frame=canvas.getBoundingClientRect();
    if(!frame.width||!frame.height)return;
    const menu=panel.getBoundingClientRect();
    const tools=wrenchPicker.getBoundingClientRect();
    const oil=oilTool.getBoundingClientRect();
    const left=18,rightEdge=frame.width-18,top=menu.bottom-frame.top+16;
    const bottomEdge=Math.min(
      tools.height?tools.top-frame.top:frame.height,
      oil.height?oil.top-frame.top:frame.height)-16;
    if(rightEdge<=left||bottomEdge<=top)return;
    const zoom=Math.min(1,(rightEdge-left)/(frame.height*.91),(bottomEdge-top)/(frame.height*.54));
    const next={width:frame.width,height:frame.height,left,rightEdge,top,bottomEdge,zoom};
    layoutDirty=false;
    if(layout&&Object.keys(next).every(key=>next[key]===layout[key]))return;
    layout=next;
    settled=false;
    camera.setViewOffset(frame.width,frame.height,
      (frame.width-left-rightEdge)*.5,(frame.height-top-bottomEdge)*.5,
      frame.width,frame.height);
  }

  function restore(){
    if(!active)return;
    back.subVectors(camera.position,controls.target).normalize();
    controls.target.copy(originalTarget);
    camera.position.copy(originalTarget).addScaledVector(back,originalDistance);
    controls.maxDistance=originalMaxDistance;
    controls.update();
    active=false;
    settled=false;
  }

  function update(explode,insert=0){
    if(!observer||layoutDirty)measureLayout();
    if(layout){
      // A lens adjustment keeps the orbit position and look direction intact.
      const inspection=THREE.MathUtils.smoothstep(insert,.015,.985)*
        (1-THREE.MathUtils.smoothstep(explode,0,.36));
      const zoom=layout.zoom*(1+.09*inspection);
      if(camera.zoom!==zoom){
        camera.zoom=zoom;
        camera.updateProjectionMatrix();
      }
    }
    if(explode<.002||!root.visible){restore();return;}
    if(!layout||(settled&&explode>.998))return;
    const {height,left,rightEdge,top,bottomEdge}=layout;

    bounds.makeEmpty();
    root.updateMatrixWorld();
    root.traverseVisible(mesh=>{
      if(!mesh.isMesh||(mesh.material.transparent&&mesh.material.opacity<.03))return;
      if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
      bounds.union(meshBounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
    });
    if(bounds.isEmpty())return;
    back.subVectors(camera.position,controls.target).normalize();
    if(!active){
      originalTarget.copy(controls.target);
      originalDistance=camera.position.distanceTo(controls.target);
      originalMaxDistance=controls.maxDistance;
      active=true;
    }
    const blend=THREE.MathUtils.smoothstep(explode,0,.36);
    center.copy(originalTarget).lerp(bounds.getCenter(corner),blend);
    right.crossVectors(camera.up,back).normalize();
    up.crossVectors(back,right);
    const tan=Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))/camera.zoom;
    const horizontal=tan*(rightEdge-left)/height;
    const vertical=tan*(bottomEdge-top)/height;
    let fit=originalDistance;
    for(const x of [bounds.min.x,bounds.max.x])
      for(const y of [bounds.min.y,bounds.max.y])
        for(const z of [bounds.min.z,bounds.max.z]){
          corner.set(x,y,z).sub(center);
          fit=Math.max(fit,corner.dot(back)+
            Math.max(Math.abs(corner.dot(right))/horizontal,Math.abs(corner.dot(up))/vertical));
        }
    const distance=THREE.MathUtils.lerp(originalDistance,fit,blend);
    controls.maxDistance=Math.max(originalMaxDistance,distance+.5);
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(back,distance);
    camera.lookAt(center);
    settled=explode>.998;
  }
  return {update,restore};
}
