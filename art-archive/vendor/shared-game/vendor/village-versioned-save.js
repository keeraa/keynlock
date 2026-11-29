// Portable versioned save document. Bali keeps its own working save format;
// consumer games choose their own key, schema, migrations and validation.
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const clone=value=>JSON.parse(JSON.stringify(value));

export function createVillageSaveCodec({format,version,migrations={},validate=()=>true}){
 if(typeof format!=='string'||!format||!Number.isSafeInteger(version)||version<1||
   typeof validate!=='function')throw new Error('Invalid village save codec');

 function decode(raw){
  if(raw===null||raw===undefined)return {status:'empty',data:null};
  let doc;
  try{doc=typeof raw==='string'?JSON.parse(raw):clone(raw);}
  catch{return {status:'invalid',data:null};}
  if(!isRecord(doc)||doc.format!==format||!Number.isSafeInteger(doc.version)||doc.version<1)
   return {status:'invalid',data:null};
  if(doc.version>version)return {status:'newer',data:null,savedVersion:doc.version};
  const original=doc.version;
  try{
   while(doc.version<version){
    const migration=migrations[doc.version];
    if(typeof migration!=='function')throw Error('Missing save migration');
    const next=migration(clone(doc));
    if(!isRecord(next)||next.format!==format||next.version!==doc.version+1)
     throw Error('Invalid save migration result');
    doc=clone(next);
   }
   if(!Object.hasOwn(doc,'data')||!isRecord(doc.data)||validate(clone(doc.data))!==true)
    throw Error('Invalid village save data');
  }catch{return {status:'invalid',data:null};}
  return {status:original<version?'migrated':'ready',data:clone(doc.data),savedVersion:original};
 }

 function encode(data){
  if(!isRecord(data))throw new TypeError('Save data must be a plain JSON object');
  let payload;
  try{payload=clone(data);}
  catch{throw new TypeError('Save data must be JSON serializable');}
  if(!isRecord(payload)||validate(clone(payload))!==true)throw Error('Save validation failed');
  return JSON.stringify({format,version,data:payload});
 }

 return Object.freeze({format,version,decode,encode});
}

export function createVillageSaveStore({storage,key,format,version,migrations={},
 validate=()=>true,createInitial=()=>({})}){
 if(typeof storage?.getItem!=='function'||typeof storage?.setItem!=='function'||
   typeof key!=='string'||!key||typeof createInitial!=='function')
  throw new Error('Invalid village storage adapter');
 const codec=createVillageSaveCodec({format,version,migrations,validate});
 const listeners=new Set();
 let loaded;
 try{loaded=codec.decode(storage.getItem(key));}
 catch{loaded={status:'unavailable',data:null};}
 const initial=()=>{
  const data=createInitial();
  codec.encode(data);
  return clone(data);
 };
 let status=loaded.status;
 // Corrupted or unreadable saves are also protected from an automatic rewrite;
 // the game must resolve them explicitly (for example via a user-confirmed reset).
 let readOnly=['newer','invalid','unavailable'].includes(status);
 let current=loaded.data===null?initial():clone(loaded.data);

 function commit(data){
  if(readOnly)throw new Error('Protected village save is read-only');
  const serialized=codec.encode(data);
  // Persistent write first. Failed storage leaves memory and listeners intact.
  storage.setItem(key,serialized);
  current=JSON.parse(serialized).data;
  status='ready';
  for(const listener of [...listeners])listener(clone(current));
  return clone(current);
 }

 function importDocument(raw){
  const decoded=codec.decode(raw);
  if(decoded.status!=='ready'&&decoded.status!=='migrated')return false;
  commit(decoded.data);
  return true;
 }

 return Object.freeze({
  get status(){return status;},get readOnly(){return readOnly;},
  read(){return clone(current);},
  document(){return JSON.parse(codec.encode(current));},
  commit,importDocument,
  reset(){return commit(initial());},
  onChange(listener){
   if(typeof listener!=='function')throw new TypeError('Invalid save listener');
   listeners.add(listener);return ()=>listeners.delete(listener);
  }
 });
}
