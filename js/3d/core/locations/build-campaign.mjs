import {readFile,writeFile,mkdir,cp,readdir,rm} from 'node:fs/promises';
import {locationMeta} from './archive-assets-plugin.mjs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const repository=fileURLToPath(new URL('../../../../',import.meta.url));
/** Preserve the existing campaign entry and rules under the connected origin. */
export async function buildConnectedCampaign(output,{imageBase}={}){
 await mkdir(output,{recursive:true});
 const html=await readFile(join(repository,'index.html'),'utf8');
 await writeFile(join(output,'index.html'),locationMeta(html,'lair','../lair/'));
 const directories=new Set([...html.matchAll(/(?:src|href)="(js\/[^/]+)\//g)].map(match=>match[1]));
 directories.add('js/modules');directories.add('js/3d/core/game');directories.add('css');directories.add('assets');
 for(const path of directories){await mkdir(join(output,path,'..'),{recursive:true});await cp(join(repository,path),join(output,path),{recursive:true});}
 // Campaign paintings use the same immutable-image policy as archive details.
 // Keep local copies in previews; the release pins original bytes to its commit.
 if(imageBase){
  const catalog=join(output,'js/data/paintings.js');let source=await readFile(catalog,'utf8');
  const paintings=[...source.matchAll(/image:'(assets\/restoration\/[^']+)'/g)].map(match=>match[1]);
  for(const path of paintings){source=source.replaceAll("image:'"+path+"'","image:'"+imageBase+path+"'");await rm(join(output,path));}
  await writeFile(catalog,source);
 }
 const images=[];
 async function walk(path){for(const item of await readdir(join(output,path),{withFileTypes:true})){const file=path+'/'+item.name;if(item.isDirectory())await walk(file);else if(/\.(png|jpe?g|webp|svg|gif)$/i.test(item.name))images.push(file);}}
 await walk('assets');
 await writeFile(join(output,'asset-manifest.json'),JSON.stringify({images:images.sort()}));
}
