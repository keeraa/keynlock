/* One saved search per location and difficulty; the journal and free map
   have independent searches so free play cannot advance the story. */
(() => {
  'use strict';
  function create({store,random=Math.random}){
    const key='keynlockZoneSearches';
    const searches=store.getJSON(key,{})||{};
    const idFor=(mode,tier,guided)=>`${guided?'story':'map'}:${mode}-${tier}`;
    const persist=()=>store.setJSON(key,searches);
    function status(mode,tier,guided=false){
      const state=searches[idFor(mode,tier,guided)];
      return state?{cycle:state.cycle,opened:[...state.opened],found:state.opened.includes(state.paintingLock),paintingId:state.paintingId||null,complete:state.opened.length===3}:{cycle:0,opened:[],found:false,paintingId:null,complete:false};
    }
    function begin(mode,tier,guided=false){
      const id=idFor(mode,tier,guided);
      let state=searches[id];
      if(!state||state.opened.length===3){
        state=searches[id]={cycle:(state?.cycle||0)+1,opened:[],paintingLock:Math.floor(random()*3),paintingId:null};
        persist();
      }
      return {zoneId:id,zoneCycle:state.cycle,zoneLock:[0,1,2].find(i=>!state.opened.includes(i)),zoneMode:mode,zoneTier:tier};
    }
    function clear(run){
      const state=searches[run?.zoneId];
      if(!state||state.cycle!==run.zoneCycle||run.zoneLock!==[0,1,2].find(i=>!state.opened.includes(i)))return null;
      state.opened.push(run.zoneLock);persist();
      return {painting:run.zoneLock===state.paintingLock,found:state.opened.includes(state.paintingLock),complete:state.opened.length===3,count:state.opened.length};
    }
    function rememberPainting(run,id){
      const state=searches[run?.zoneId];
      if(state?.cycle===run.zoneCycle){state.paintingId=id;persist();}
    }
    return Object.freeze({status,begin,clear,rememberPainting});
  }
  window.KeynlockZoneSearch=Object.freeze({create});
  window.KeynlockZones=create({store:window.KeynlockSaveStore});
})();
