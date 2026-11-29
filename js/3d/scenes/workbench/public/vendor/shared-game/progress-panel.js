import {createGameSession} from './session.js';
import {createSaveBackup} from './backup.js';

/** One player-facing backup and progress UI for the connected applications. */
export function mountProgressPanel({window,document,parent,storage:providedStorage,beforeSave=async()=>{},onOpen=()=>{},onClose=()=>{}}){
 if(!parent)return {dispose(){}};
 let storage,indexedDB;try{storage=providedStorage??window.localStorage;indexedDB=window.indexedDB;}catch{}
 const game=createGameSession({storage}),backup=createSaveBackup({storage,indexedDB});
 const en=document.documentElement.lang==='en',text=(ru,enText)=>en?enText:ru;
 const button=document.createElement('button');button.type='button';button.id='game-progress';button.className='visual-toggle';button.textContent=text('Прогресс','Progress');
 const dialog=document.createElement('dialog');dialog.id='game-progress-dialog';dialog.style.cssText='max-width:34rem;width:calc(100% - 3rem);background:#203832;color:#f5ecd5;border:1px solid #ad9564;padding:1.5rem;font:1rem/1.5 system-ui;z-index:10000';
 const title=document.createElement('h2');title.textContent=text('Прогресс игрока','Player progress');
 const summary=document.createElement('p'),status=document.createElement('p');status.setAttribute('role','status');
 const actions=document.createElement('div');actions.style.cssText='display:flex;gap:.75rem;flex-wrap:wrap';
 const exportButton=document.createElement('button'),importButton=document.createElement('button'),close=document.createElement('button');
 for(const el of [exportButton,importButton,close]){el.type='button';el.style.cssText='font:inherit;padding:.5rem .75rem';}
 exportButton.textContent=text('Скачать сохранение','Download save');importButton.textContent=text('Загрузить сохранение','Load save');close.textContent=text('Закрыть','Close');
 const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
 actions.append(exportButton,importButton,close);dialog.append(title,summary,actions,input,status);parent.append(button);document.body.append(dialog);
 let busy=false;
 const render=()=>{const inv=game.inventory();summary.textContent=text('Достижений: ','Milestones: ')+Object.keys(game.snapshot().milestones).length+text(' · Картин в коллекции: ',' · Collected paintings: ')+(Array.isArray(inv.paintings)?inv.paintings.length:0);};
 button.onclick=()=>{onOpen();document.exitPointerLock?.();window.dispatchEvent(new window.Event('blur'));document.body.classList.add('game-settings-open');render();dialog.showModal();};
 close.onclick=()=>{if(!busy)dialog.close();};
 dialog.addEventListener('close',()=>{document.body.classList.remove('game-settings-open');onClose();});
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 const keyboard=event=>{if(!dialog.open)return;if(event.code==='Escape'){event.preventDefault();if(!busy)dialog.close();}if(event.code!=='Tab')event.stopImmediatePropagation();};
 window.addEventListener('keydown',keyboard,true);
 async function run(operation){if(busy)return;busy=true;exportButton.disabled=importButton.disabled=close.disabled=true;try{await beforeSave();await operation();}catch(error){status.textContent=text('Не удалось сохранить или загрузить: ','Could not save or load: ')+error.message;}finally{busy=false;exportButton.disabled=importButton.disabled=close.disabled=false;}}
 exportButton.onclick=()=>run(async()=>{
  const raw=await backup.export(),url=window.URL.createObjectURL(new Blob([raw],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='keynlock-save.json';a.click();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);
  status.textContent=text('Сохранение скачано.','Save downloaded.');
 });
 importButton.onclick=()=>input.click();
 input.onchange=()=>run(async()=>{
  const file=input.files?.[0];if(!file)return;
  if(file.size>128*1024*1024)throw Error(text('Файл слишком большой','File is too large'));
  const raw=await file.text();if(!['ready','migrated'].includes(backup.inspect(raw).status))throw Error(text('Неподдерживаемый формат','Unsupported format'));
  if(!window.confirm(text('Заменить текущий прогресс данными из файла?','Replace current progress with this save?')))return;
  window.KeynlockLocation?.dispose();
  try{await backup.import(raw);}catch(error){window.alert(text('Не удалось загрузить сохранение: ','Could not load save: ')+error.message);}
  window.location.reload();
 });
 return {game,dispose(){window.removeEventListener('keydown',keyboard,true);button.remove();dialog.remove();document.body.classList.remove('game-settings-open');}};
}
