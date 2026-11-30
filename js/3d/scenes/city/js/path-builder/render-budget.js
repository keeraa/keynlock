// The same city can occupy very different Retina backing buffers. Keep
// the colour, depth and normal passes within one shared pixel budget.
const PIXEL_BUDGET=5_200_000;
const SCALES=[1,.85,.72,.62];
const RESIZE_COOLDOWN_MS=420;
const RECOVERY_MS=2200;

export function fitRenderRatio(width,height,deviceRatio,quality=1){
  return Math.min(deviceRatio||1,1.5,Math.sqrt(PIXEL_BUDGET/(width*height)))*quality;
}

export function createRenderBudget(){
  let level=0,previous=null,lastChange=-Infinity,slow=0,stableSince=null;
  function resetFrameClock(){
    previous=null;
    slow=0;
    stableSince=null;
  }
  function update(now){
    const interval=previous===null?0:now-previous;
    previous=now;
    if(interval<=0||interval>180){
      slow=0;
      stableSince=null;
      return SCALES[level];
    }
    if(interval>23){
      slow=Math.min(8,slow+2);
      stableSince=null;
    }else{
      slow=Math.max(0,slow-1);
      stableSince=interval<=18.5?(stableSince??now):null;
    }
    if(now-lastChange>=RESIZE_COOLDOWN_MS){
      if(slow>=8&&level<SCALES.length-1){
        level++;
        lastChange=now;
        slow=0;
      }else if(level>0&&stableSince!==null&&now-stableSince>=RECOVERY_MS){
        level--;
        lastChange=now;
        stableSince=now;
      }
    }
    return SCALES[level];
  }
  return {update,resetFrameClock};
}
