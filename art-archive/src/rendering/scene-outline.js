import * as THREE from '../../vendor/three.js';
import { KEY_ART } from './key-art.js';
import * as shared from '../../vendor/shared-rendering/archive/scene-outline.js';
export { DUST_OCCLUSION_GLSL, SCENE_OUTLINE_GLSL } from '../../vendor/shared-rendering/archive/scene-outline.js';
export const createSceneOutlineUniforms = () => shared.createSceneOutlineUniforms(THREE, KEY_ART.outline);
export const applySceneOutlineSettings = (uniforms, settings, pixelRatio = 1) =>
  shared.applySceneOutlineSettings(uniforms, settings, pixelRatio, KEY_ART.outline);
