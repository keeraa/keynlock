/** The Atelier owns these PNG layers. Backups retain Blobs, not just flags. */
export function createSurfaceArchive(indexedDB){
 async function open(){
  if(!indexedDB)return null;
  return new Promise((resolve,reject)=>{
   const request=indexedDB.open('atelier-restoration',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('paintings');
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error??Error('Cannot open restoration data'));
   request.onblocked=()=>reject(Error('Close other game tabs before restoring'));
  });
 }
 async function transaction(mode,operation){
  const db=await open();
  if(!db)return mode==='readonly'?[]:null;
  try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction('paintings',mode),store=tx.objectStore('paintings');
   const result=operation(store);
   tx.oncomplete=()=>resolve(typeof result==='function'?result():result);
   tx.onabort=tx.onerror=()=>reject(tx.error??Error('Restoration storage failed'));
  });}finally{db.close();}
 }
 return {
  read:()=>transaction('readonly',store=>{const keys=store.getAllKeys(),values=store.getAll();return ()=>keys.result.map((key,i)=>[key,values.result[i]]);}),
  write:entries=>transaction('readwrite',store=>{store.clear();for(const [key,value] of entries)store.put(value,key);return true;}),
 };
}
export async function encodeSurface(value){
 if(value instanceof Blob){
  const bytes=new Uint8Array(await value.arrayBuffer());let binary='';
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {$blob:btoa(binary),type:value.type};
 }
 if(Array.isArray(value))return Promise.all(value.map(encodeSurface));
 if(value&&typeof value==='object')return Object.fromEntries(await Promise.all(Object.entries(value).map(async([k,v])=>[k,await encodeSurface(v)])));
 return value;
}
export function decodeSurface(value){
 if(value&&typeof value==='object'&&typeof value.$blob==='string'){
  if(value.type!=='image/png')throw Error('Unsupported restoration layer');
  const text=atob(value.$blob);return new Blob([Uint8Array.from(text,c=>c.charCodeAt(0))],{type:value.type});
 }
 if(Array.isArray(value))return value.map(decodeSurface);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,decodeSurface(v)]));
 return value;
}
