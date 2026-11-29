import {mirrorGame} from '../game/sync.mjs';
import {cp,rm,readFile,writeFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep,extname} from 'node:path';
import {mirrorRendering,illustrationModules,materialModules} from '../rendering/sync.mjs';
import {syncMaterials} from '../../shared/materials/sync.mjs';

/** Serve and package the current workbench source, rather than an old snapshot. */
export function workbenchLocationAssets(){
 const source=fileURLToPath(new URL('../../scenes/workbench/public/',import.meta.url));
 let output,command;
 const embeddedHTML=html=>html.replace('</head>','<style>html,body,.app{background:transparent!important} #scene,#mechBoard,#codeCanvas{opacity:0!important}</style></head>');
 const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.wasm':'application/wasm'};
 async function prepare(){
  await mirrorGame(new URL('../../scenes/workbench/public/vendor/shared-game/',import.meta.url));
  await syncMaterials({mode:'sync',consumerPrefix:'js/3d/scenes/workbench/'});
  await mirrorRendering(new URL('../../scenes/workbench/public/vendor/shared-rendering/',import.meta.url),[...illustrationModules,...materialModules]);
 }
 return {
  name:'keynlock-current-workbench',
  configResolved(config){output=resolve(config.root,config.build.outDir,'stations/workbench');command=config.command;},
  async buildStart(){await prepare();},
  async configureServer(server){
   await prepare();
   server.middlewares.use('/stations/workbench',async(req,res,next)=>{
    try{
     const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);
     const file=resolve(source,'.'+(pathname==='/'||pathname===''?'/index.html':pathname));
     if(!file.startsWith(source.replace(/\/$/,'')+sep)){res.statusCode=403;res.end();return;}
     if(!(await stat(file)).isFile()){next();return;}
     res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(extname(file)==='.html'?embeddedHTML(await readFile(file,'utf8')):await readFile(file));
    }catch(error){if(error.code==='ENOENT'){next();return;}next(error);}
   });
  },
  async closeBundle(){
   if(command!=='build')return;
   await rm(output,{recursive:true,force:true});
   await cp(source,output,{recursive:true});
   await writeFile(resolve(output,'index.html'),embeddedHTML(await readFile(resolve(source,'index.html'),'utf8')));
  },
 };
}
