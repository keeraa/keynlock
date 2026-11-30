export const VERSION='1.0.0';
/** Frozen visual preset: accepted smoke with sustained motion and mesh obstacles. */
export const WATERCOLOR_SMOKE_V1=Object.freeze({
 edgeSoftness:1.5,impulse:30,swirl:5,density:.42,vorticity:2.5,
 emissionDuration:1.6,velocityDecay:.06,pigmentDecay:.38,
 velocityDiffusion:.02,pigmentDiffusion:.025,pressureIterations:12,
 pigments:Object.freeze([[.48,.12,.06],[.04,.28,.38],[.10,.06,.42]].map(c=>Object.freeze(c)))
});
