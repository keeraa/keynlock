import * as THREE from '../../vendor/three.js';
import { KEY_ART } from './key-art.js';
import * as shared from '../../vendor/shared-rendering/archive/painted-shader.js';
export const createToonShader = () => shared.createToonShader(THREE, KEY_ART.outline);
export const createOutlineShader = () => shared.createOutlineShader(THREE, KEY_ART.outline);
export const createCopyShader = () => shared.createCopyShader(THREE, KEY_ART.outline);
export const createDistanceBlurShader = () => shared.createDistanceBlurShader(THREE, KEY_ART.outline);
