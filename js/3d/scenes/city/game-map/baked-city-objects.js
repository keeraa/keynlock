import {loadBakedSurfaces} from './baked-houses.js';
import {bakedCityObjectTemplates} from './baked-city-object-templates.js';

const folder=new URL('../assets/game-map-object-lod/',import.meta.url);

export function loadBakedCityObjects(T){
  return loadBakedSurfaces(T,folder,'objects.glb',bakedCityObjectTemplates);
}
