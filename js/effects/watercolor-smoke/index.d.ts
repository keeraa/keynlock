import type * as Three from 'three';
export type Appearance = 'paper' | 'smoke' | 'wash';
export interface Options {
  appearance?: Appearance;
  palette?: string[] | readonly string[];
  paperTexture?: Three.Texture;
  substeps?: number;
  evaporation?: number;
  adsorption?: number;
  emissionDuration?: number;
  pigmentLoad?: number;
  dropCount?: number;
  fadeRate?: number;
  gravity?: number;
  edgeSoftness?: number;
  impulse?: number;
  swirl?: number;
  density?: number;
  vorticity?: number;
  velocityDecay?: number;
  pigmentDecay?: number;
  velocityDiffusion?: number;
  pigmentDiffusion?: number;
  pressureIterations?: number;
}
export interface EffectArgs {
  THREE: typeof Three;
  renderer: Three.WebGLRenderer;
  width: number;
  height: number;
  resolution?: number;
  options?: Options;
}
export interface Source {
  x: number;
  y: number;
  width: number;
  height: number;
  seed?: number;
  impact?: number;
}
export interface Spot {
  x: number;
  y: number;
  radius?: number;
  seed?: number;
}
export interface FieldReport {
  seed: number;
  age: number;
  mass: number;
  sides: number[];
  nonFinite: number;
  keyCells: number;
  keyMass: number;
  meanEdgeDistance: number;
  model?: 'paper';
  mobileMass?: number;
  fixedMass?: number;
  water?: number;
  visibleCoverage?: number;
  fixedLoss?: number;
  keySpeed?: number;
  detailMass?: number;
  meanDetailRadius?: number;
  meanSpeed?: number;
  meanRadius?: number;
}
export interface WatercolorEffect {
  readonly version: string;
  readonly model?: 'paper';
  readonly seed: number;
  readonly config: Readonly<Options>;
  step(dt?: number): number;
  render(target?: Three.WebGLRenderTarget | null): void;
  emitRect(source: Source): number;
  emitSpot?: (spot: Spot) => number;
  setObstacles(scene: Three.Scene | null, camera: Three.Camera | null): void;
  resize(width: number, height: number): void;
  clear(): void;
  dispose(): void;
  /** Synchronous GPU readback. Diagnostics only. */
  inspect(): FieldReport;
  /** Borrowed ping-pong textures: request after stepping, never dispose. */
  readonly pigmentTexture: Three.Texture;
  readonly mobilePigmentTexture?: Three.Texture;
  readonly velocityTexture: Three.Texture | null;
  /** @deprecated Legacy aliases; no outline is rendered. */
  readonly contourMode: Appearance;
  readonly contourTexture: Three.Texture;
}
export interface PaperWatercolor extends WatercolorEffect {
  readonly model: 'paper';
  emitSpot(spot: Spot): number;
  readonly mobilePigmentTexture: Three.Texture;
  readonly velocityTexture: null;
}
export function createWatercolorEffect(args: EffectArgs): Promise<WatercolorEffect>;
export const createWatercolorSmoke: typeof createWatercolorEffect;
export function createPaperWatercolor(args: EffectArgs): Promise<PaperWatercolor>;
export interface SourceDrop {
  readonly active: boolean;
  play(): void;
  cancel(): void;
  step(dt: number): void;
}
export function createSourceDrop(callbacks: {
  onPose(lift: number, angle: number, scale: number): void;
  onImpact(): void;
  onEnd?(): void;
}): SourceDrop;
export const VERSION: string;
export const WATERCOLOR_PALETTE: readonly string[];
export const WATERCOLOR_SMOKE_V1: Readonly<Options & { pigments: readonly (readonly number[])[] }>;
export const WATERCOLOR_WASH: Readonly<Options>;
export const PAPER_RECONSTRUCTION_GLSL: string;
