export const mapHouseFullLayer=5;
export const mapHouseViewLayer=6;

const tau=2*Math.PI,sectorCount=8,normalCount=64;
// Keep a face when it could be visible anywhere in the camera sector, taking
// the quantization of its geometric normal into account as well.
const backLimit=-Math.sin(Math.PI/sectorCount+Math.PI/normalCount+.012);
const hiddenMasks=Uint8Array.from({length:normalCount},(_,normal)=>{
  let mask=0;
  for(let sector=0;sector<sectorCount;sector++){
    if(Math.cos(tau*(normal/normalCount-sector/sectorCount))<backLimit)mask|=1<<sector;
  }
  return mask;
});

export function wallViewSector(yaw,overhead){
  if(overhead)return -1;
  const sector=Math.round(yaw*sectorCount/tau)%sectorCount;
  return (sector+sectorCount)%sectorCount;
}

function triangleMasks(geometry){
  const {array:indices}=geometry.index,{array:positions}=geometry.attributes.position;
  const masks=new Uint8Array(indices.length/3);
  let hasWalls=false;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const ux=positions[b]-positions[a],uy=positions[b+1]-positions[a+1],uz=positions[b+2]-positions[a+2];
    const vx=positions[c]-positions[a],vy=positions[c+1]-positions[a+1],vz=positions[c+2]-positions[a+2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const horizontal=Math.hypot(nx,nz);
    // Winding, rather than smoothed shading normals, determines which face
    // WebGL sees. Roofs and sloped faces stay in the unconditional range.
    if(horizontal<1e-8||Math.abs(ny)>horizontal*.0001)continue;
    const angle=Math.round(Math.atan2(nx,nz)*normalCount/tau);
    masks[i/3]=hiddenMasks[(angle+normalCount)%normalCount];
    hasWalls=true;
  }
  return hasWalls?masks:null;
}

export function createWallVisibility(T){
  const views=[];
  let sector=0;

  function apply({geometry,ranges}){
    const {start,count}=ranges[sector];
    geometry.setDrawRange(start,count);
  }

  function addBatch(full,tiles){
    if(full.material.side!==T.FrontSide)return;
    const geometry=full.geometry,masks=triangleMasks(geometry);
    if(!masks)return;
    const original=geometry.index.array,counts=new Uint32Array(1<<sectorCount);
    for(const mask of masks)counts[mask]+=3;
    let capacity=0;
    for(let mask=0;mask<counts.length;mask++){
      for(let heading=0;heading<sectorCount;heading++){
        if(!(mask&(1<<heading)))capacity+=counts[mask];
      }
    }
    const packed=new original.constructor(capacity);
    const overview=[],parts=tiles.map(()=>[]);
    let offset=0;
    // Preserve triangle order and share the same indices between the whole
    // material batch and its spatial tiles. Rotation selects a draw range.
    for(let heading=0;heading<sectorCount;heading++){
      const first=offset,bit=1<<heading;
      for(const [tile,source] of tiles.entries()){
        const {start,count}=source.geometry.drawRange;
        const tileStart=offset;
        for(let i=start;i<start+count;i+=3){
          if(masks[i/3]&bit)continue;
          packed[offset++]=original[i];
          packed[offset++]=original[i+1];
          packed[offset++]=original[i+2];
        }
        parts[tile].push({start:tileStart,count:offset-tileStart});
      }
      overview.push({start:first,count:offset-first});
    }
    const index=new T.BufferAttribute(packed,1);

    function addView(source,ranges){
      source.layers.set(mapHouseFullLayer);
      const range=new T.BufferGeometry();
      range.attributes=geometry.attributes;
      range.setIndex(index);
      range.boundingBox=source.geometry.boundingBox;
      range.boundingSphere=source.geometry.boundingSphere;
      const mesh=new T.Mesh(range,source.material);
      mesh.layers.set(mapHouseViewLayer);
      mesh.receiveShadow=source.receiveShadow;
      source.parent.add(mesh);
      const view={geometry:range,ranges};
      views.push(view);
      apply(view);
    }
    addView(full,overview);
    for(const [i,tile] of tiles.entries())addView(tile,parts[i]);
  }

  return {addBatch,clear(){views.length=0;},setSector(value){
    if(value<0||value===sector)return;
    sector=value;
    for(const view of views)apply(view);
  }};
}
