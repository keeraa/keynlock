import {readFile,writeFile,stat} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {locationMeta} from './archive-assets-plugin.mjs';
const repository=fileURLToPath(new URL('../../../../',import.meta.url));
/** Build the pinned Lair sources beside the archive, on the archive's origin. */
export async function buildConnectedLair(output){
 const workspace=join(repository,'js/3d');
 const viteEntry=join(workspace,'node_modules/vite/dist/node/index.js');
 if(!await stat(viteEntry).catch(()=>null))
  execFileSync('npm',['ci','--ignore-scripts','--no-audit','--no-fund'],{cwd:workspace,stdio:'inherit'});
 const {build}=await import(pathToFileURL(viteEntry));
 await build({root:join(workspace,'scenes/lair'),base:'./',mode:'manor-release',build:{outDir:output,emptyOutDir:true},logLevel:'warn'});
 const index=join(output,'index.html');
 await writeFile(index,locationMeta(await readFile(index,'utf8'),'art-archive','../'));
}
