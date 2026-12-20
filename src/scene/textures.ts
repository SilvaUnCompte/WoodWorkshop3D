import { CanvasTexture, MirroredRepeatWrapping, RepeatWrapping, SRGBColorSpace } from 'three';
import { createNoise4D } from 'simplex-noise';
import type { TextureId } from '../model/defaults';

/** Wood looks of the boards, on top of the room textures. */
export type BoardTextureId = 'pine' | 'oak' | 'plywood' | 'osb';
export type SurfaceTextureId = Exclude<TextureId, 'plain'> | BoardTextureId;

type Rgb = [number, number, number];

const PIXELS = 512;
const MAX_ANISOTROPY = 8;

/** Fixed seed: the same textures on every load. */
function mulberry32(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const noise4D = createNoise4D(mulberry32(42));
const TAU = Math.PI * 2;

/**
 * Seamless noise in [-1, 1] over the unit square: each axis is walked around a circle of the 4D noise,
 * so the texture repeats without seams. `fu`, `fv`: features across the square on each axis.
 */
function tileNoise(u: number, v: number, fu: number, fv: number, offset = 0): number {
  const ru = fu / TAU;
  const rv = fv / TAU;
  return noise4D(
    Math.cos(u * TAU) * ru + offset,
    Math.sin(u * TAU) * ru,
    Math.cos(v * TAU) * rv,
    Math.sin(v * TAU) * rv + offset,
  );
}

/** Deterministic value in [0, 1) for a cell (brick, plank, tile). */
const cellRandom = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const shade = (c: Rgb, factor: number): Rgb => [c[0] * factor, c[1] * factor, c[2] * factor];
const grey = (level: number): Rgb => [level * 255, level * 255, level * 255];
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

interface Knot {
  u: number;
  v: number;
  /** Radius, in share of the texture height. */
  radius: number;
}

interface WoodSpecies {
  /** Light early wood and dark late wood of each growth ring. */
  early: Rgb;
  late: Rgb;
  /** Growth rings across the texture height, from the pith. */
  rings: number;
  /** Distance from the board face to the pith (texture heights): small values give wide arches. */
  depth: number;
  /** How far the pith wanders across the board along its length: the arches of flat sawn wood. */
  wander: number;
  /** Darkness of the open pores of oak, 0 for none. */
  pores: number;
  /** Irregularity of the rings. */
  warp: number;
  /** Darkness of the late wood, 0 to 1. */
  contrast: number;
  knots: Knot[];
}

/**
 * Flat sawn board cut from a log: the growth rings are the distance to the pith, which wanders
 * periodically along `u` (so the texture repeats along the grain) and is warped by noise.
 * Across the grain (`v`) the texture is meant to be mirrored, not repeated.
 */
function woodColor(species: WoodSpecies, u: number, v: number, seed: number, aspect: number): Rgb {
  const phase = seed * 2.39;
  const pith =
    0.5 + species.wander * (Math.sin(TAU * u + phase) + 0.45 * Math.sin(2 * TAU * u + phase * 1.7));
  const depth = species.depth * (1 + 0.35 * Math.sin(TAU * u + phase * 0.6));
  let radius = Math.hypot(v - pith, depth);
  radius += species.warp * (tileNoise(u, v, 2, 3, seed) + 0.3 * tileNoise(u, v, 9, 25, seed + 2));
  let knotShade = 0;
  for (const knot of species.knots) {
    const du = (((u - knot.u + 1.5) % 1) - 0.5) * aspect;
    const distance = Math.hypot(du, v - knot.v);
    // The rings swell around the knot, then the knot itself shows its own dark rings.
    radius += 0.6 * knot.radius * Math.exp(-((distance / (knot.radius * 3)) ** 2));
    const core = smoothstep(knot.radius, knot.radius * 0.55, distance);
    knotShade = Math.max(knotShade, core * (0.75 + 0.25 * Math.sin(distance * 900)));
  }
  const ring = (radius * species.rings) % 1;
  // Early wood grows slowly darker, then the late wood ends the ring with a sharp edge.
  const late = ring < 0.9 ? smoothstep(0.55, 0.9, ring) ** 2 : 1 - smoothstep(0.9, 1, ring);
  let color = mix(species.early, species.late, late * species.contrast);
  color = shade(color, 1 + 0.07 * tileNoise(u, v, 2, 2, seed + 5) + 0.05 * tileNoise(u, v, 5, 260, seed + 7));
  if (species.pores) {
    const pore = tileNoise(u, v, 70, 700, seed + 9);
    color = shade(color, 1 - species.pores * smoothstep(0.45, 0.85, pore) * (0.4 + late));
  }
  return mix(color, shade(species.late, 0.55), knotShade);
}

const SPECIES: Record<'pine' | 'oak' | 'plywood', WoodSpecies> = {
  pine: {
    early: [238, 210, 165],
    late: [190, 130, 70],
    rings: 15,
    depth: 0.06,
    wander: 0.14,
    pores: 0,
    warp: 0.006,
    contrast: 0.85,
    knots: [
      { u: 0.3, v: 0.62, radius: 0.07 },
      { u: 0.78, v: 0.28, radius: 0.05 },
    ],
  },
  oak: {
    early: [204, 166, 118],
    late: [146, 104, 62],
    rings: 30,
    depth: 0.06,
    wander: 0.12,
    pores: 0.3,
    warp: 0.005,
    contrast: 0.7,
    knots: [],
  },
  plywood: {
    early: [238, 216, 176],
    late: [212, 176, 126],
    rings: 8,
    depth: 0.02,
    wander: 0.25,
    pores: 0,
    warp: 0.012,
    contrast: 0.6,
    knots: [],
  },
};
/** Wood texture size (mm): long along the grain, mirrored across it. */
const WOOD = { width: 2000, height: 400, pixels: [1024, 512] as const };

const woodCanvas = (species: WoodSpecies) =>
  pixelCanvas((u, v) => woodColor(species, u, v, 1, WOOD.width / WOOD.height), ...WOOD.pixels);

/** Canvas filled pixel by pixel; (u, v) in [0, 1), v going down. */
function pixelCanvas(
  color: (u: number, v: number) => Rgb,
  width = PIXELS,
  height = PIXELS,
): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = color(x / width, y / height);
      const i = (y * width + x) * 4;
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Whether (u, v) lies on a joint line of a grid of `cells` cells, `width` being the line width in cells. */
const onJoint = (position: number, cells: number, width: number) => {
  const local = (position * cells) % 1;
  return local < width / 2 || local > 1 - width / 2;
};

/** Running bond: `rows` rows of `perRow` pieces, every other row shifted by half a piece. */
function bond(u: number, v: number, rows: number, perRow: number, shift = 0.5) {
  const row = Math.floor(v * rows);
  const shifted = (u + ((row * shift) % 1) / perRow) % 1;
  return { row, column: Math.floor(shifted * perRow), u: shifted };
}

/**
 * Planks cut from a wood texture: each takes another stretch of it, a little lighter or darker,
 * separated by dark joints. `place(i)` gives where plank `i` goes on the canvas, in pixels.
 */
function planksCanvas(
  source: HTMLCanvasElement,
  size: [width: number, height: number],
  planks: { x: number; y: number; length: number; width: number; vertical: boolean }[],
  plankMm: [length: number, width: number],
): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: size[0], height: size[1] });
  const context = canvas.getContext('2d')!;
  const random = mulberry32(11);
  // Source pixels per millimetre along and across the grain.
  const along = source.width / WOOD.width;
  const across = source.height / WOOD.height;
  const sw = plankMm[0] * along;
  const sh = plankMm[1] * across;
  for (const plank of planks) {
    const sx = random() * (source.width - sw);
    const sy = random() * (source.height - sh);
    // Drawn again one canvas away when it crosses the edge, so the texture still repeats.
    for (const offset of [0, -size[0], size[0]]) {
      for (const offsetY of [0, -size[1], size[1]]) {
        context.save();
        context.translate(plank.x + offset, plank.y + offsetY);
        if (plank.vertical) context.rotate(Math.PI / 2);
        context.drawImage(
          source,
          sx,
          sy,
          sw,
          sh,
          0,
          plank.vertical ? -plank.width : 0,
          plank.length,
          plank.width,
        );
        context.fillStyle = random() < 0.5 ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 240, 220, 0.1)';
        context.globalAlpha = random();
        context.fillRect(0, plank.vertical ? -plank.width : 0, plank.length, plank.width);
        context.globalAlpha = 1;
        context.strokeStyle = 'rgba(60, 38, 20, 0.85)';
        context.lineWidth = 2;
        context.strokeRect(0, plank.vertical ? -plank.width : 0, plank.length, plank.width);
        context.restore();
      }
    }
  }
  return canvas;
}

/** 1200 mm square of oak planks, 150 × 600 mm, staggered. */
function parquetCanvas(): HTMLCanvasElement {
  const pixels = 1024;
  const rows = 8;
  const [length, width] = [pixels / 2, pixels / rows];
  const planks = Array.from({ length: rows }, (_, row) => {
    const shift = ((row * 0.37) % 1) * length;
    return [0, 1].map((i) => ({ x: shift + i * length, y: row * width, length, width, vertical: false }));
  }).flat();
  return planksCanvas(woodCanvas(SPECIES.oak), [pixels, pixels], planks, [600, 150]);
}

/** 600 mm wide, 2000 mm high stretch of upright pine boards, 100 mm wide. */
function panellingCanvas(): HTMLCanvasElement {
  const [width, height] = [384, 1280];
  const board = width / 6;
  const planks = Array.from({ length: 6 }, (_, i) => ({
    x: (i + 1) * board,
    y: 0,
    length: height,
    width: board,
    vertical: true,
  }));
  return planksCanvas(woodCanvas(SPECIES.pine), [width, height], planks, [2000, 100]);
}

function tiles(u: number, v: number): Rgb {
  if (onJoint(u, 2, 0.02) || onJoint(v, 2, 0.02)) return grey(0.62);
  const tone = 0.93 + 0.05 * cellRandom(Math.floor(u * 2), Math.floor(v * 2));
  return grey(tone + 0.015 * tileNoise(u, v, 12, 12));
}

function concrete(u: number, v: number): Rgb {
  const n = 0.5 * tileNoise(u, v, 4, 4) + 0.3 * tileNoise(u, v, 16, 16, 5) + 0.2 * tileNoise(u, v, 64, 64, 9);
  return grey(0.66 + 0.08 * n);
}

const carpet = (u: number, v: number): Rgb =>
  grey(0.78 + 0.05 * tileNoise(u, v, 6, 6) + 0.08 * tileNoise(u, v, 180, 180, 3));

const plaster = (u: number, v: number): Rgb =>
  grey(0.93 + 0.03 * tileNoise(u, v, 5, 5) + 0.015 * tileNoise(u, v, 40, 40, 7));

function brick(u: number, v: number): Rgb {
  const rows = 12;
  const piece = bond(u, v, rows, 4);
  if (onJoint(v, rows, 0.13) || onJoint(piece.u, 4, 0.045))
    return grey(0.78 + 0.03 * tileNoise(u, v, 30, 30));
  const tone = 0.8 + 0.3 * cellRandom(piece.row, piece.column);
  return shade([170, 82, 60], tone + 0.08 * tileNoise(u, v, 24, 24, 2));
}

function stripes(u: number): Rgb {
  const stripe = Math.floor(u * 8);
  if (onJoint(u, 8, 0.03)) return grey(0.8);
  return grey(stripe % 2 ? 0.96 : 0.88);
}

/** Strands of OSB: flat chips in random directions, drawn wrapping around the edges. */
function osbCanvas(): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: PIXELS, height: PIXELS });
  const context = canvas.getContext('2d')!;
  const random = mulberry32(7);
  context.fillStyle = '#b48a55';
  context.fillRect(0, 0, PIXELS, PIXELS);
  for (let i = 0; i < 900; i++) {
    const [x, y] = [random() * PIXELS, random() * PIXELS];
    const [length, width] = [40 + random() * 70, 8 + random() * 14];
    const angle = random() * Math.PI;
    const level = 0.75 + random() * 0.45;
    context.fillStyle = `rgb(${210 * level}, ${170 * level}, ${110 * level})`;
    for (const dx of [-PIXELS, 0, PIXELS]) {
      for (const dy of [-PIXELS, 0, PIXELS]) {
        context.save();
        context.translate(x + dx, y + dy);
        context.rotate(angle);
        context.fillRect(-length / 2, -width / 2, length, width);
        context.restore();
      }
    }
  }
  return canvas;
}

interface TextureSpec {
  /** Size (mm) of the rectangle the texture covers. */
  width: number;
  height: number;
  draw: () => HTMLCanvasElement;
  /** Wood is mirrored across the grain instead of repeated (see `woodColor`). */
  mirrored?: boolean;
}

const square = (size: number, draw: () => HTMLCanvasElement): TextureSpec => ({
  width: size,
  height: size,
  draw,
});
const wood = (species: WoodSpecies): TextureSpec => ({
  ...WOOD,
  draw: () => woodCanvas(species),
  mirrored: true,
});

const SPECS: Record<SurfaceTextureId, TextureSpec> = {
  pine: wood(SPECIES.pine),
  oak: wood(SPECIES.oak),
  plywood: wood(SPECIES.plywood),
  osb: square(600, osbCanvas),
  parquet: square(1200, parquetCanvas),
  tiles: square(600, () => pixelCanvas(tiles)),
  concrete: square(1500, () => pixelCanvas(concrete)),
  carpet: square(500, () => pixelCanvas(carpet)),
  plaster: square(1500, () => pixelCanvas(plaster)),
  brick: square(900, () => pixelCanvas(brick)),
  stripes: square(800, () => pixelCanvas(stripes)),
  panelling: { width: 600, height: 2000, draw: panellingCanvas },
};

export interface SurfaceTexture {
  texture: CanvasTexture;
  /** Size (mm) of the rectangle the texture covers: UVs are world millimetres divided by it. */
  width: number;
  height: number;
}

const cache = new Map<SurfaceTextureId, SurfaceTexture>();

/** Repeating texture, drawn once and shared. Undefined for a plain surface. */
export function surfaceTexture(id: string): SurfaceTexture | undefined {
  if (!(id in SPECS)) return undefined;
  const key = id as SurfaceTextureId;
  let entry = cache.get(key);
  if (!entry) {
    const spec = SPECS[key];
    const texture = new CanvasTexture(spec.draw());
    texture.wrapS = RepeatWrapping;
    texture.wrapT = spec.mirrored ? MirroredRepeatWrapping : RepeatWrapping;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = MAX_ANISOTROPY;
    entry = { texture, width: spec.width, height: spec.height };
    cache.set(key, entry);
  }
  return entry;
}

const previews = new Map<string, string | undefined>();

/** Image of a texture for the UI (CSS url), or undefined for a plain surface. */
export function texturePreview(id: string): string | undefined {
  if (!previews.has(id)) {
    const canvas = surfaceTexture(id)?.texture.image as HTMLCanvasElement | undefined;
    previews.set(id, canvas?.toDataURL('image/jpeg', 0.8));
  }
  return previews.get(id);
}
