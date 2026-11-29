// @ts-check
import * as THREE from 'three';
import {createPaintedVisualSystem} from '../../../core/rendering/materials/alchemy-visuals.js';
export {blendPaintTileSeams} from '../../../core/rendering/materials/alchemy-visuals.js';
import { ALCHEMY_LOOK } from './look/alchemy-look.js';

// Same original painted-metal WebP assets and image processing as KEYNLOCK's lock lab.
export const VISUAL_DEFAULTS = ALCHEMY_LOOK.filters;

const FINISH_URLS = Object.freeze({
  steel: new URL('../../../shared/materials/metals/painted-steel.webp', import.meta.url).href,
  graphite: new URL('../../../shared/materials/metals/painted-graphite.webp', import.meta.url).href,
  enamel: new URL('../../../shared/materials/metals/painted-enamel.webp', import.meta.url).href,
  brass: new URL('../../../shared/materials/metals/painted-brass.webp', import.meta.url).href,
  copper: new URL('../../../shared/materials/metals/painted-copper.webp', import.meta.url).href,
});
// Distinct painted pigment ranges. The old conversion drove every swatch
// towards white and nearly erased the difference between frame finishes.
const FINISH_PALETTES = {
  steel: { dark: [65, 86, 98], mid: [128, 153, 162], light: [204, 216, 211] },
  graphite: { dark: [24, 32, 37], mid: [55, 68, 76], light: [111, 127, 131] },
  enamel: { dark: [8, 77, 86], mid: [22, 133, 139], light: [91, 197, 178] },
  brass: { dark: [116, 77, 35], mid: [181, 138, 69], light: [240, 202, 113] },
  copper: { dark: [113, 48, 40], mid: [193, 96, 65], light: [243, 162, 112] }
};

export function createVisualSystem(scene,renderer,metals,documentRef,textureLoader=new THREE.TextureLoader(),extraContours=[],{meshOutlines=true,embedded=false}={}) {
 return createPaintedVisualSystem({THREE,scene,renderer,metals,documentRef,textureLoader,extraContours,finishUrls:FINISH_URLS,finishPalettes:FINISH_PALETTES,defaults:VISUAL_DEFAULTS,meshOutlines,embedded});
}
