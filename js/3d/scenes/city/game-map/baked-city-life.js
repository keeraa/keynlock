import {loadBakedSurfaces} from './baked-houses.js';
import {bakedCityLifeTemplates} from './baked-city-life-templates.js';

const folder=new URL('../assets/game-map-life-lod/',import.meta.url);

export function loadBakedCityLife(T){
  return loadBakedSurfaces(T,folder,'life.glb',bakedCityLifeTemplates);
}

export function overviewThreshold(span,farBelow,nearAbove){
  let overview=true;
  return pixels=>{
    const size=pixels*span;
    if(size>=nearAbove)overview=false;
    else if(size<=farBelow)overview=true;
    return overview;
  };
}
