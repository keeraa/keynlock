/** Canonical textures are edited here; standalone asset folders are mirrors. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const repository=resolve(dirname(fileURLToPath(import.meta.url)),'../../../..');
const hash=data=>createHash('sha256').update(data).digest('hex');
export async function syncMaterials({mode='check',consumerPrefix='',root=repository}={}){
 const manifest=JSON.parse(await readFile(resolve(root,'js/3d/shared/materials/manifest.json'),'utf8'));
 let changed=0;
 for(const material of manifest.materials){
  const consumers=material.consumers.filter(path=>path.startsWith(consumerPrefix));
  if(!consumers.length&&consumerPrefix)continue;
  const bytes=await readFile(resolve(root,material.path));
  if(material.sha256&&hash(bytes)!==material.sha256)throw Error('Canonical texture changed without manifest update: '+material.path);
  for(const consumer of consumers){
   if(consumer===material.path)continue;
   const destination=resolve(root,consumer);let same=false;
   try{same=bytes.equals(await readFile(destination));}catch(error){if(error.code!=='ENOENT')throw error;}
   if(same)continue;
   changed++;
   if(mode==='sync'){await mkdir(dirname(destination),{recursive:true});await writeFile(destination,bytes);}
   else throw Error('Texture mirror out of sync: '+consumer);
  }
 }
 return {mode,changed};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const result=await syncMaterials({mode:process.argv.includes('--sync')?'sync':'check'});
 console.log(result.mode+': '+result.changed+' mirror(s) updated');
}
