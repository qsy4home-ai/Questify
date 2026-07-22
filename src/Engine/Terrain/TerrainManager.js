/**
 * TerrainManager.js
 * ------------------------------------------------------------------
 * World orchestration.
 *
 * Tracks the player's position, streams Hex Node chunks in and out as
 * the player crosses chunk boundaries, generates deterministic surface
 * heights + biome data per node column, and hands that data off to
 * whatever consumes it (renderer, physics, Godot scene, etc.) via
 * plain callbacks.
 *
 * This module never touches a graphics/rendering library. It only
 * produces plain JS objects/arrays. Whatever engine is driving the
 * game (Godot, a canvas renderer, a test harness) is responsible for
 * turning this data into visuals.
 * ------------------------------------------------------------------
 */

import {
  MIN_LAYER_INDEX,
  MAX_LAYER_INDEX,
  SEA_LEVEL_LAYER,
  CHUNK_NODES_PER_FACE,
  TEST_WORLD_BORDER_ENABLED,
  TEST_WORLD_CHUNK_RADIUS,
  clampLayerIndex,
  layerRelativeToSeaLevel,
  isChunkInsideTestBorder,
} from "./worldConfig.js";

import {
  worldToNode,
  nodeToWorld,
  axialToWorld,
  axialDistance,
  nodeAxialToChunkAxial,
  chunkAxialToNodeOrigin,
} from "./hexMath.js";

// ============================================================
// 1. CONSTANTS
// ============================================================

/**
 * A chunk face is CHUNK_NODES_PER_FACE nodes wide (13 by default). For a
 * hex-of-hexes made of axial node columns, a face-width of N nodes
 * corresponds to a local axial radius of (N - 1) / 2 around the chunk's
 * center node (radius 6 -> a straight line across the chunk is 13 nodes).
 */
const CHUNK_LOCAL_RADIUS = (CHUNK_NODES_PER_FACE - 1) / 2;

if (!Number.isInteger(CHUNK_LOCAL_RADIUS)) {
  throw new Error(
    `TerrainManager.js: CHUNK_NODES_PER_FACE (${CHUNK_NODES_PER_FACE}) must be an odd number ` +
    `so it has a well-defined center node.`
  );
}

/** Biome bands, expressed as [minLayersRelativeToSeaLevel, maxLayersRelativeToSeaLevel, biomeId]. */
const BIOME_BANDS = Object.freeze([
  { max: -15, id: "deep_ocean" },
  { max: 0, id: "ocean" },
  { max: 3, id: "beach" },
  { max: 35, id: "plains" },
  { max: 80, id: "hills" },
  { max: Infinity, id: "mountains" },
]);

const DEFAULT_STREAM_RADIUS_CHUNKS = 2;
const DEFAULT_HEIGHT_AMPLITUDE_LAYERS = 120; // ~360m of hill/valley variation around sea level
const DEFAULT_NOISE_OCTAVES = 4;
const DEFAULT_NOISE_BASE_FREQUENCY = 1 / 40; // wavelength of ~40 node columns for the largest octave

// ============================================================
// 2. DETERMINISTIC NOISE (no external libraries)
// ============================================================
// Small hash-based value noise. Deterministic for a given seed, so the
// same (q, r) column always produces the same surface height - required
// for chunks to stay consistent whether they're generated now or later.

/**
 * Hashes two integers + a seed into a pseudo-random float in [-1, 1].
 * @param {number} ix
 * @param {number} ir
 * @param {number} seed
 * @returns {number}
 */
function hashToUnitRange(ix, ir, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(ir, 668265263) ^ Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h / 4294967295) * 2 - 1;
}

/** Smoothstep easing, used to blend between hashed lattice points. */
function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * 2D value noise: interpolates hashed values at integer lattice points.
 * @param {number} x - fractional lattice coordinate
 * @param {number} y - fractional lattice coordinate
 * @param {number} seed
 * @returns {number} noise value in roughly [-1, 1]
 */
function valueNoise2D(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;

  const sx = smoothstep(x - x0);
  const sy = smoothstep(y - y0);

  const n00 = hashToUnitRange(x0, y0, seed);
  const n10 = hashToUnitRange(x1, y0, seed);
  const n01 = hashToUnitRange(x0, y1, seed);
  const n11 = hashToUnitRange(x1, y1, seed);

  const ix0 = lerp(n00, n10, sx);
  const ix1 = lerp(n01, n11, sx);
  return lerp(ix0, ix1, sy);
}

/**
 * Fractal (multi-octave) noise, summed from several frequencies of
 * valueNoise2D for a more natural, less repetitive terrain shape.
 * @param {number} q
 * @param {number} r
 * @param {number} seed
 * @param {number} octaves
 * @param {number} baseFrequency
 * @returns {number} noise value normalized to roughly [-1, 1]
 */
function fractalNoise2D(q, r, seed, octaves, baseFrequency) {
  let total = 0;
  let amplitude = 1;
  let frequency = baseFrequency;
  let amplitudeSum = 0;

  for (let octave = 0; octave < octaves; octave++) {
    total += valueNoise2D(q * frequency, r * frequency, seed + octave * 101) * amplitude;
    amplitudeSum += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }

  return amplitudeSum > 0 ? total / amplitudeSum : 0;
}

/**
 * Classifies a surface layer into a biome id, based on how far it sits
 * above/below sea level.
 * @param {number} surfaceLayer
 * @returns {string} biome id
 */
function classifyBiome(surfaceLayer) {
  const relativeLayers = layerRelativeToSeaLevel(surfaceLayer);
  for (const band of BIOME_BANDS) {
    if (relativeLayers <= band.max) return band.id;
  }
  return "mountains";
}

// ============================================================
// 3. TERRAIN MANAGER
// ============================================================

export class TerrainManager {
  /**
   * @param {Object} [options]
   * @param {number} [options.streamRadiusChunks] - how many chunk-rings around the player stay loaded
   * @param {number} [options.seed] - deterministic world seed
   * @param {number} [options.heightAmplitudeLayers] - max surface variation (in layers) around sea level
   * @param {number} [options.noiseOctaves] - number of noise octaves summed per column
   * @param {number} [options.noiseBaseFrequency] - base noise frequency (smaller = broader hills)
   * @param {(chunkData: Object) => void} [options.onChunkLoad] - called with plain chunk data when a chunk streams in
   * @param {(chunkKey: string, chunkData: Object) => void} [options.onChunkUnload] - called when a chunk streams out
   */
  constructor(options = {}) {
    this.streamRadiusChunks = options.streamRadiusChunks ?? DEFAULT_STREAM_RADIUS_CHUNKS;
    this.seed = options.seed ?? 1337;
    this.heightAmplitudeLayers = options.heightAmplitudeLayers ?? DEFAULT_HEIGHT_AMPLITUDE_LAYERS;
    this.noiseOctaves = options.noiseOctaves ?? DEFAULT_NOISE_OCTAVES;
    this.noiseBaseFrequency = options.noiseBaseFrequency ?? DEFAULT_NOISE_BASE_FREQUENCY;

    this.onChunkLoad = typeof options.onChunkLoad === "function" ? options.onChunkLoad : null;
    this.onChunkUnload = typeof options.onChunkUnload === "function" ? options.onChunkUnload : null;

    /** @type {Map<string, Object>} chunkKey -> chunk data */
    this.loadedChunks = new Map();

    /** Last known player node/chunk position, so we only re-stream on boundary crossings. */
    this.currentNode = null; // { q, r, layerIndex }
    this.currentChunk = null; // { q, r }
  }

  // ----------------------------------------
  // Public API
  // ----------------------------------------

  /**
   * Feeds a new player world-space position into the manager. Converts it
   * into grid space, and - if the player has crossed into a new chunk -
   * streams the appropriate chunks in and out.
   *
   * @param {number} x - player world X, in meters
   * @param {number} y - player world Y, in meters
   * @param {number} z - player world Z, in meters
   * @returns {{
   *   node: {q: number, r: number, layerIndex: number},
   *   chunk: {q: number, r: number},
   *   crossedChunkBoundary: boolean,
   *   surfaceLayer: number,
   *   groundClearanceLayers: number
   * }} a summary of where the player landed in grid space
   */
  updatePlayerPosition(x, y, z) {
    const node = worldToNode(x, y, z);
    const chunk = nodeAxialToChunkAxial(node.q, node.r);

    const crossedChunkBoundary =
      !this.currentChunk || this.currentChunk.q !== chunk.q || this.currentChunk.r !== chunk.r;

    this.currentNode = node;
    this.currentChunk = chunk;

    if (crossedChunkBoundary) {
      this._refreshStreamedChunks(chunk.q, chunk.r);
    }

    const surfaceLayer = this.getSurfaceLayerAt(node.q, node.r);

    return {
      node,
      chunk,
      crossedChunkBoundary,
      surfaceLayer,
      groundClearanceLayers: node.layerIndex - surfaceLayer,
    };
  }

  /**
   * Gets the deterministic surface layer index for a given node column,
   * strictly clamped to the world's valid layer range [0, 1599].
   * Works whether or not the column's chunk is currently loaded.
   *
   * @param {number} nodeQ
   * @param {number} nodeR
   * @returns {number} surface layer index, clamped to [MIN_LAYER_INDEX, MAX_LAYER_INDEX]
   */
  getSurfaceLayerAt(nodeQ, nodeR) {
    const loadedColumn = this._findLoadedNode(nodeQ, nodeR);
    if (loadedColumn) return loadedColumn.surfaceLayer;
    return this._computeSurfaceLayer(nodeQ, nodeR);
  }

  /**
   * Gets the biome id for a given node column.
   * @param {number} nodeQ
   * @param {number} nodeR
   * @returns {string} biome id
   */
  getBiomeAt(nodeQ, nodeR) {
    const loadedColumn = this._findLoadedNode(nodeQ, nodeR);
    if (loadedColumn) return loadedColumn.biomeId;
    return classifyBiome(this._computeSurfaceLayer(nodeQ, nodeR));
  }

  /**
   * @param {number} chunkQ
   * @param {number} chunkR
   * @returns {Object|undefined} the loaded chunk data, if that chunk is currently streamed in
   */
  getChunk(chunkQ, chunkR) {
    return this.loadedChunks.get(chunkKey(chunkQ, chunkR));
  }

  /** @returns {number} how many chunks are currently streamed in */
  getLoadedChunkCount() {
    return this.loadedChunks.size;
  }

  /** @returns {string[]} keys of all currently loaded chunks */
  getLoadedChunkKeys() {
    return Array.from(this.loadedChunks.keys());
  }

  /**
   * Unloads every currently streamed chunk and resets player tracking.
   * Does not change world config/seed - a subsequent updatePlayerPosition()
   * call will re-stream chunks around the new position from scratch.
   */
  reset() {
    for (const [key, chunkData] of this.loadedChunks) {
      this.loadedChunks.delete(key);
      if (this.onChunkUnload) this.onChunkUnload(key, chunkData);
    }
    this.currentNode = null;
    this.currentChunk = null;
  }

  // ----------------------------------------
  // Internal: streaming
  // ----------------------------------------

  /**
   * Recomputes which chunks should be loaded around a center chunk, then
   * loads/unloads the difference. Respects the test-world border - chunks
   * outside TEST_WORLD_CHUNK_RADIUS are never streamed in.
   * @private
   */
  _refreshStreamedChunks(centerChunkQ, centerChunkR) {
    const desiredKeys = new Set();

    for (let dq = -this.streamRadiusChunks; dq <= this.streamRadiusChunks; dq++) {
      for (let dr = -this.streamRadiusChunks; dr <= this.streamRadiusChunks; dr++) {
        const chunkQ = centerChunkQ + dq;
        const chunkR = centerChunkR + dr;

        if (axialDistance(0, 0, dq, dr) > this.streamRadiusChunks) continue;
        if (!isChunkInsideTestBorder(chunkQ, chunkR)) continue;

        const key = chunkKey(chunkQ, chunkR);
        desiredKeys.add(key);

        if (!this.loadedChunks.has(key)) {
          this._loadChunk(chunkQ, chunkR);
        }
      }
    }

    for (const key of this.loadedChunks.keys()) {
      if (!desiredKeys.has(key)) {
        this._unloadChunk(key);
      }
    }
  }

  /**
   * Generates and stores a chunk's data, then notifies onChunkLoad.
   * @private
   */
  _loadChunk(chunkQ, chunkR) {
    const originNode = chunkAxialToNodeOrigin(chunkQ, chunkR);
    const worldOrigin = axialToWorld(originNode.q, originNode.r);
    const nodes = [];

    for (let dq = -CHUNK_LOCAL_RADIUS; dq <= CHUNK_LOCAL_RADIUS; dq++) {
      for (let dr = -CHUNK_LOCAL_RADIUS; dr <= CHUNK_LOCAL_RADIUS; dr++) {
        if (axialDistance(0, 0, dq, dr) > CHUNK_LOCAL_RADIUS) continue;

        const nodeQ = originNode.q + dq;
        const nodeR = originNode.r + dr;
        const surfaceLayer = this._computeSurfaceLayer(nodeQ, nodeR);
        const biomeId = classifyBiome(surfaceLayer);
        const worldPos = nodeToWorld(nodeQ, nodeR, surfaceLayer);

        nodes.push({
          q: nodeQ,
          r: nodeR,
          surfaceLayer,
          biomeId,
          worldX: worldPos.x,
          worldY: worldPos.y,
          worldZ: worldPos.z,
        });
      }
    }

    const chunkData = {
      key: chunkKey(chunkQ, chunkR),
      chunkQ,
      chunkR,
      worldOriginX: worldOrigin.x,
      worldOriginZ: worldOrigin.z,
      nodeCount: nodes.length,
      nodes,
    };

    this.loadedChunks.set(chunkData.key, chunkData);
    if (this.onChunkLoad) this.onChunkLoad(chunkData);

    return chunkData;
  }

  /**
   * Removes a chunk from the loaded set and notifies onChunkUnload.
   * @private
   */
  _unloadChunk(key) {
    const chunkData = this.loadedChunks.get(key);
    this.loadedChunks.delete(key);
    if (this.onChunkUnload) this.onChunkUnload(key, chunkData);
  }

  /**
   * Looks up a node column's data within currently loaded chunks, without
   * recomputing it. Returns undefined if that column's chunk isn't loaded.
   * @private
   */
  _findLoadedNode(nodeQ, nodeR) {
    const chunkCoord = nodeAxialToChunkAxial(nodeQ, nodeR);
    const chunk = this.loadedChunks.get(chunkKey(chunkCoord.q, chunkCoord.r));
    if (!chunk) return undefined;
    return chunk.nodes.find((node) => node.q === nodeQ && node.r === nodeR);
  }

  /**
   * Computes a deterministic surface layer for a node column from noise,
   * strictly clamped to the world's valid vertical range.
   * @private
   */
  _computeSurfaceLayer(nodeQ, nodeR) {
    const noiseValue = fractalNoise2D(
      nodeQ,
      nodeR,
      this.seed,
      this.noiseOctaves,
      this.noiseBaseFrequency
    );
    const rawLayer = Math.round(SEA_LEVEL_LAYER + noiseValue * this.heightAmplitudeLayers);
    // Explicit strict clamp per world rules: valid surface layers are [0, 1599].
    return clampLayerIndex(rawLayer);
  }
}

/**
 * Builds the Map key used to store/retrieve a chunk by its axial coordinates.
 * @param {number} chunkQ
 * @param {number} chunkR
 * @returns {string}
 */
function chunkKey(chunkQ, chunkR) {
  return `${chunkQ},${chunkR}`;
}

export default TerrainManager;

// ============================================================
// 4. SELF-TEST (dev-time sanity check, no external test runner needed)
// ============================================================
// Spins up a throwaway TerrainManager and exercises the core contract:
// streaming on boundary crossings, strict layer clamping, deterministic
// noise, and the test-world border. Throws immediately on failure.

function assertTerrainManagerIsValid() {
  const errors = [];

  const unloadEvents = [];
  const manager = new TerrainManager({
    streamRadiusChunks: 1,
    seed: 42,
    onChunkUnload: (key) => unloadEvents.push(key),
  });

  // First update should stream in chunks around the origin.
  const first = manager.updatePlayerPosition(0, 1800, 0);
  if (!first.crossedChunkBoundary) {
    errors.push("Expected first updatePlayerPosition() call to count as a chunk boundary crossing");
  }
  if (manager.getLoadedChunkCount() === 0) {
    errors.push("Expected at least one chunk to be loaded after the first update");
  }

  // Repeating the same position should NOT re-trigger streaming.
  const second = manager.updatePlayerPosition(0, 1800, 0);
  if (second.crossedChunkBoundary) {
    errors.push("Did not expect a chunk boundary crossing when the player hasn't moved chunks");
  }

  // Every surface layer produced must be strictly within [0, 1599].
  for (const key of manager.getLoadedChunkKeys()) {
    const chunk = manager.getChunk(...key.split(",").map(Number));
    for (const node of chunk.nodes) {
      if (node.surfaceLayer < MIN_LAYER_INDEX || node.surfaceLayer > MAX_LAYER_INDEX) {
        errors.push(
          `Node (${node.q}, ${node.r}) surface layer ${node.surfaceLayer} is out of bounds`
        );
      }
    }
  }

  // Determinism: same seed + coordinates must always produce the same surface layer.
  const layerA = manager.getSurfaceLayerAt(5, -3);
  const layerB = manager.getSurfaceLayerAt(5, -3);
  if (layerA !== layerB) {
    errors.push(`Surface layer for (5, -3) is not deterministic: ${layerA} vs ${layerB}`);
  }

  // Moving far away should unload the original chunks.
  manager.updatePlayerPosition(100000, 1800, 100000);
  const stillLoadedOriginal = manager.getChunk(0, 0);
  if (stillLoadedOriginal && unloadEvents.length === 0) {
    errors.push("Expected original chunks to unload after moving far away");
  }

  // Test-world border: a chunk far outside the radius must never load.
  if (TEST_WORLD_BORDER_ENABLED) {
    const outsideManager = new TerrainManager({ streamRadiusChunks: 1, seed: 1 });
    outsideManager.updatePlayerPosition(0, 1800, 0);
    const farChunkQ = TEST_WORLD_CHUNK_RADIUS + 50;
    if (isChunkInsideTestBorder(farChunkQ, 0)) {
      errors.push("Test setup error: expected far chunk to be outside the border");
    }
    if (outsideManager.getChunk(farChunkQ, 0)) {
      errors.push("A chunk far outside TEST_WORLD_CHUNK_RADIUS was loaded; border was not enforced");
    }
  }

  if (errors.length > 0) {
    throw new Error(
      "TerrainManager.js failed internal validation:\n  - " + errors.join("\n  - ")
    );
  }
}

assertTerrainManagerIsValid();