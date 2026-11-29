import {createGameSession} from '../3d/core/game/session.js';
import {mountProgressPanel} from '../3d/core/game/progress-panel.js';
import {createSceneLifecycle} from '../3d/core/game/lifecycle.js';

const game=createGameSession({storage:window.KeynlockSaveStore});
window.KeynlockGame=game;
const captureCampaign=()=>{
 const completed=window.KeynlockCampaign?.progress?.completed??[];
 for(const id of completed)game.complete('campaign',id);
};
captureCampaign();
window.addEventListener('keynlock-mission-cleared',()=>queueMicrotask(captureCampaign));
const toolbar=document.createElement('div');toolbar.style.cssText='position:fixed;right:1rem;bottom:1rem;z-index:100001;display:flex;gap:.5rem';document.body.append(toolbar);
const panel=mountProgressPanel({window,document,parent:toolbar,storage:window.KeynlockSaveStore});
const destination=document.querySelector('meta[name="keynlock-lair-url"]')?.content;
if(destination){const url=new URL(destination,window.location.href);if(url.origin===window.location.origin){const button=document.createElement('a');button.textContent='Логово';button.href=url.href;toolbar.append(button);}}
const lifecycle=createSceneLifecycle({enter:()=>document.body.classList.remove('game-settings-open'),pause:()=>document.body.classList.add('game-settings-open'),save:captureCampaign,dispose:()=>{panel.dispose();toolbar.remove();}});lifecycle.enter();
window.KeynlockLocation=lifecycle;
window.addEventListener('pagehide',()=>lifecycle.dispose(),{once:true});
