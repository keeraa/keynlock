// Opt-in, bounded browser QA; includes the painter rather than only the empty 3D scene.
export function createPaintMetrics(){
 if(!new URLSearchParams(location.search).has('perf'))return {begin(){},end(){},reset(){}};
 const el=document.createElement('output');el.id='paint-metrics';el.style.cssText='position:fixed;bottom:165px;right:10px;z-index:100000;background:#15202de8;color:#fff;padding:8px 12px;font:11px monospace;pointer-events:none';document.body.append(el);
 const frames=[],cpu=[];let previous=0,started=0,at=0,count=0,long=0;
 const text=document.createElement('span'),reset=document.createElement('button');reset.id='reset-paint-metrics';reset.textContent='Новый замер';reset.style.cssText='pointer-events:auto;margin-left:10px;font:inherit';el.append(text,reset);reset.onclick=()=>{frames.length=cpu.length=0;previous=0;count=long=0;};
 const percentile=(a,p)=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor((s.length-1)*p)]||0;};
 return {reset(){frames.length=cpu.length=0;previous=0;count=long=0;},begin(now){started=performance.now();if(previous){const delta=now-previous;frames.push(delta);if(delta>50)long++;if(frames.length>600)frames.shift();}previous=now;},end(){cpu.push(performance.now()-started);if(cpu.length>600)cpu.shift();count++;if(performance.now()-at<250)return;at=performance.now();const result={samples:frames.length,p50:percentile(frames,.5),p95:percentile(frames,.95),p99:percentile(frames,.99),max:Math.max(0,...frames),cpuP95:percentile(cpu,.95),long};el.dataset.metrics=JSON.stringify(result);text.textContent=`frame ${result.p50.toFixed(1)} / p95 ${result.p95.toFixed(1)} / p99 ${result.p99.toFixed(1)} ms · CPU p95 ${result.cpuP95.toFixed(1)} · >50ms ${long}`;}};
}
