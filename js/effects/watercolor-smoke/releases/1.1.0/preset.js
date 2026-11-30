export const VERSION='1.1.0';
/** Frozen visual preset: accepted smoke with sustained motion and mesh obstacles. */
export const WATERCOLOR_SMOKE_V1=Object.freeze({
 edgeSoftness:1.5,impulse:30,swirl:5,density:.42,vorticity:2.5,
 emissionDuration:1.6,velocityDecay:.06,pigmentDecay:.38,
 velocityDiffusion:.02,pigmentDiffusion:.025,pressureIterations:12,
 pigments:Object.freeze([[.48,.12,.06],[.04,.28,.38],[.10,.06,.42]].map(c=>Object.freeze(c)))
});

/** Longer watercolor life, peripheral erosion and granular pigment. */
export const WATERCOLOR_SMOKE_V1_1=Object.freeze({...WATERCOLOR_SMOKE_V1,
 edgeSoftness:.55,impulse:27,swirl:3.5,density:.46,
 emissionDuration:2.1,pigmentDecay:.045,edgeDecay:.12,erosion:.0004,
 pigmentDiffusion:.008,grainStrength:.42,pressureIterations:12
});
