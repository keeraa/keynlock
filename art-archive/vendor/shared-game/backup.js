import {createVillageSaveCodec} from './vendor/village-versioned-save.js';
import {createSurfaceArchive,encodeSurface,decodeSurface} from './surfaces.js';
import {saveOwner,SAVE_REGISTRY} from './registry.js';
const valid=data=>data&&typeof data.values==='object'&&data.values!==null&&!Array.isArray(data.values)
 &&Object.entries(data.values).every(([key,value])=>saveOwner(key)&&typeof value==='string');
const supported=data=>valid(data)&&(!data.sections||Array.isArray(data.sections)&&data.sections.every(section=>SAVE_REGISTRY.some(known=>known.id===section.id&&Number.isInteger(section.version)&&section.version>=1&&section.version<=known.version)));
const codec=createVillageSaveCodec({format:'keynlock-backup',version:1,validate:supported});
/** Validate before mutation; rollback all changed keys on a failed write. */
export function createSaveBackup({storage,indexedDB}={}){
 const surfaces=createSurfaceArchive(indexedDB);
 return {
  async export(){
   const values={};
   if(!storage)throw Error('Storage unavailable');
   for(let i=0;i<storage.length;i++){const key=storage.key(i);if(saveOwner(key))values[key]=storage.getItem(key);}
   return codec.encode({values,surfaces:await encodeSurface(await surfaces.read()),sections:SAVE_REGISTRY.map(({id,version})=>({id,version}))});
  },
  inspect(raw){const decoded=codec.decode(raw);return {status:decoded.status,keys:Object.keys(decoded.data?.values??{})};},
  async import(raw){
   const decoded=codec.decode(raw);
   if(!['ready','migrated'].includes(decoded.status))throw Error('Unsupported or damaged backup');
   if(!storage||storage.persistent===false)throw Error('Storage unavailable');
   const entries=decodeSurface(decoded.data.surfaces??[]);
   if(!Array.isArray(entries)||entries.some(entry=>!Array.isArray(entry)||entry.length!==2||typeof entry[0]!=='string'||!entry[1]||typeof entry[1]!=='object'))throw Error('Invalid restoration data');
   if(entries.length&&!indexedDB)throw Error('Restoration storage unavailable');
   const oldSurfaces=await surfaces.read();
   const values=decoded.data.values,previous=new Map();
   for(let i=0;i<storage.length;i++){const key=storage.key(i);if(saveOwner(key))previous.set(key,storage.getItem(key));}
   for(const key of Object.keys(values))if(!previous.has(key))previous.set(key,storage.getItem(key));
   try{
    if(indexedDB)await surfaces.write(entries);
    for(const key of previous.keys())if(!Object.hasOwn(values,key))storage.removeItem(key);
    for(const [key,value] of Object.entries(values))storage.setItem(key,value);
   }
   catch(error){
    const errors=[error];
    if(indexedDB)try{await surfaces.write(oldSurfaces);}catch(restoreError){errors.push(restoreError);}
    for(const key of previous.keys())try{storage.removeItem(key);}catch(restoreError){errors.push(restoreError);}
    for(const [key,value] of previous)try{if(value===null)storage.removeItem(key);else storage.setItem(key,value);}catch(restoreError){errors.push(restoreError);}
    throw new AggregateError(errors,'Backup import failed; previous values were restored where storage allowed');
   }
   return {keys:previous.size};
  },
 };
}
