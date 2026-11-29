import { createFootsteps } from '../../../../core/audio/footsteps.js';

// The Art Archive's normalized excerpts of Galbenshire's Footsteps_Wood.wav.
const woodUrls = Object.values(import.meta.glob('./footsteps/wood-step-*.wav', {
  eager: true, import: 'default', query: '?url',
}));

export function createLairFootsteps(browserWindow) {
  return createFootsteps(browserWindow, {
    woodUrls, outputLevel: .66, walkVolume: .4, runVolume: .48, randomize: true,
  });
}
