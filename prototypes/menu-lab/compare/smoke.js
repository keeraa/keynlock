import {createSmokeKeys} from './keys.js';
import {createSmokeEngine} from './smoke-engine.js';
// A top-down, shallow-gap smoke approximation. The painting is a solid obstacle;
// its impact emits momentum and pigment at the perimeter into the pressure solver.
export async function createSmoke(canvas){
 const fluid=await createSmokeEngine(canvas);const keys=createSmokeKeys();fluid.setObstacles(keys.scene,keys.camera);document.querySelector('#scene').dataset.keys=JSON.stringify(keys.names);
 const card=document.createElement('div');card.id='smoke-painting';card.setAttribute('role','button');card.tabIndex=0;card.setAttribute('aria-label','Перетащить и бросить картину');
 card.innerHTML='<img src="../../assets/backgrounds/bg-house-01.jpg" alt="Картина с интерьером мастерской" draggable="false"><span>ЭТЮД № 04</span>';
 document.querySelector('#scene').append(card);
 let pending=null,animation=null,drag=null,disposed=false,steps=0,checks=[];const verify=new URLSearchParams(location.search).has('verify');
 function drop(x=.30,y=.43){
  const w=Math.min(230,innerWidth*.23),h=w*.78;
  x=Math.max(w/innerWidth*.6,Math.min(1-w/innerWidth*.6,x));y=Math.max(.20,Math.min(.70,y));
  card.style.width=w+'px';card.style.height=h+'px';card.style.left=x*innerWidth+'px';card.style.top=y*innerHeight+'px';card.classList.remove('dragging');
  animation?.cancel();animation=card.animate([{transform:'translate(-50%,-50%) scale(1.32) rotate(-9deg)',boxShadow:'25px 40px 48px #43344b38',opacity:.7},{offset:.78,transform:'translate(-50%,-50%) scale(1) rotate(0deg)',boxShadow:'0 4px 9px #43344b20',opacity:1},{transform:'translate(-50%,-50%) scale(1) rotate(0deg)',boxShadow:'0 3px 8px #43344b25',opacity:1}],{duration:460,easing:'cubic-bezier(.3,0,.8,1)',fill:'forwards'});
  steps=0;checks=[];delete document.querySelector('#scene').dataset.smokeCheck;pending={time:.36,x,y,w:w/innerWidth,h:h/innerHeight};
 }
 const onDown=e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY};card.setPointerCapture(e.pointerId);animation?.cancel();card.classList.add('dragging');pending=null;};
 const onMove=e=>{if(!drag)return;drag={x:e.clientX,y:e.clientY};card.style.left=e.clientX+'px';card.style.top=e.clientY+'px';};
 const onUp=e=>{if(!drag)return;drag=null;drop(e.clientX/innerWidth,e.clientY/innerHeight);};
 card.addEventListener('pointerdown',onDown);card.addEventListener('pointermove',onMove);card.addEventListener('pointerup',onUp);card.addEventListener('pointercancel',()=>{drag=null;drop();});card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();drop();}});
 return {...fluid,drop,frame(){if(pending&&!disposed){pending.time-=1/60;if(pending.time<=0){fluid.drop(pending.x,pending.y,pending.w,pending.h);pending=null;}}fluid.frame([]);steps++;if(verify&&[90,240,420,660].includes(steps)){checks.push(fluid.smokeStats());document.querySelector('#scene').dataset.smokeCheck=JSON.stringify({samples:checks,passed:checks.length===4&&checks.every(c=>c.nonFinite===0&&c.keyCells>30&&c.keyMass<.001&&c.fixedLoss===0)&&checks[3].fixedMass>checks[0].fixedMass});}},clear(){pending=null;fluid.clear();},resize(){fluid.resize();keys.resize();fluid.setObstacles(keys.scene,keys.camera);},dispose(){disposed=true;keys.dispose();animation?.cancel();card.remove();fluid.dispose();}};
}
