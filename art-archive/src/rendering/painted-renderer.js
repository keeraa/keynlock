import * as THREE from '../../vendor/three.js';
import { KEY_ART } from './key-art.js';
import { createPaintedRenderer as createSharedRenderer } from '../../vendor/shared-rendering/archive/painted-renderer.js';
export function createPaintedRenderer(renderer, scene, camera, initialSettings) {
  return createSharedRenderer({ THREE, renderer, scene, camera, initialSettings, outline: KEY_ART.outline });
}
