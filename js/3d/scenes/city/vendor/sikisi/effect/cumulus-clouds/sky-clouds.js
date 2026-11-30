// SIKISI · cumulus-clouds — wind-driven volumetric cumulus over any scene.
// Generalised from KEYNLOCK art-archive (src/environment/clouds.js): the layer height is an option
// instead of the archive dome. The field itself is Village Engine's @village/cumulus (this folder).
import { shapeCumulus } from './cumulus-shape.js';
import { createVillageCloudField } from './village-cloud-field.js';
import { normaliseNatureVariant } from './village-nature-variant-settings.js';
export { createSky as createPaintedSky } from './painted-sky.js';

export const CLOUD_DEFAULTS = Object.freeze({ enabled: true, quality: 'medium', count: 24, height: 28, scale: 1, coverage: .8, wind: .35, direction: 20, speed: 1, sunColor: '#fffaf2', shadeColor: '#a4b9cb' });

export function cloudSettings(input = {}) {
  for (const key of ['sunColor', 'shadeColor']) if (input[key] !== undefined && !/^#[0-9a-f]{6}$/i.test(input[key])) input = { ...input, [key]: CLOUD_DEFAULTS[key] };
  return { ...normaliseNatureVariant('cumulus', { ...CLOUD_DEFAULTS, ...input }), enabled: typeof input.enabled === 'boolean' ? input.enabled : CLOUD_DEFAULTS.enabled };
}

/**
 * Sky layer of cumulus volumes. Opaque scenery must stay below `baseHeight`; the camera usually too.
 * @param {{THREE:any, scene:any, camera:any, baseHeight?:number, center?:{x:number,z:number}, sun?:any, settings?:object, seed?:number}} o
 */
export function createSkyClouds({ THREE, scene, camera, baseHeight = 0, center = { x: 0, z: 0 }, sun = new THREE.Vector3(-28, 65, 24), settings = {}, seed = 37 }) {
  let current = cloudSettings(settings), field = null, disposed = false, visible = true;
  function apply() {
    if (!current.enabled) { field?.dispose(); field = null; return; }
    if (!field) { field = createVillageCloudField(THREE, { scene, camera, settings: current, center, seed }); field.group.position.y = baseHeight; field.setLighting({ sunDirection: sun.clone().normalize() }); }
    else field.configure(current);
    let index = 0; const volumes = [];
    field.group.traverse(o => { if (!o.isMesh) return; if (!o.userData.sikisiCumulus) { shapeCumulus(o, seed + index * 31); o.userData.sikisiCumulus = true; } volumes.push(o); index++; });
    // Stable render order from the top down: transparent volumes must not swap when their centres cross in depth.
    volumes.sort((a, b) => (b.position.y - b.scale.y / 2) - (a.position.y - a.scale.y / 2) || b.id - a.id);
    volumes.forEach((m, i) => { m.renderOrder = -1000 + i; m.userData.hudGroup = 'Облака'; });
    field.group.visible = visible;
  }
  apply();
  return {
    get group() { return field?.group || null; },
    setVisible(v) { visible = !!v; if (field) field.group.visible = visible; },
    configure(next) { if (disposed) return; current = cloudSettings({ ...current, ...next }); apply(); },
    update(dt) { if (!disposed && field) field.update(dt); },
    snapshot() { return { settings: { ...current }, ...(field?.snapshot() ?? { count: 0 }) }; },
    dispose() { if (disposed) return; disposed = true; field?.dispose(); field = null; },
  };
}
