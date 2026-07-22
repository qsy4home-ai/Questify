/**
 * worldConfig.js
 * ------------------------------------------------------------------
 * Central rulebook for Questify's world.
 *
 * This file owns every "magic number" related to world scale:
 *   - Hex node dimensions (the shape of a single vertical hex prism)
 *   - Vertical layer limits (how tall/deep the world is)
 *   - Chunk sizing (how many node columns make up one streamed chunk)
 *   - Test-world borders (a finite, walled-off world for local testing)
 *
 * No other module should hard-code these values. Import them from here
 * so that changing scale later means editing exactly one file.
 *
 * This module does NOT do any grid math (see hexMath.js) and does NOT
 * touch rendering/graphics libraries (see TerrainManager.js). It only
 * defines constants, derives a few convenience values from them, and
 * validates that everything is internally consistent.
 * ------------------------------------------------------------------
 */

// ============================================================
// 1. HEX NODE DIMENSIONS
// ============================================================
// A "node" is a single vertical hexagonal prism (one grid cell,
// one vertical layer). These are the raw shape values that
// hexMath.js will use to convert grid steps into world meters.

/**
 * Horizontal face radius (R), in meters.
 * This is the distance from the center of the hex to the midpoint
 * of one of its 6 flat side faces (the "apothem" in flat-top hex terms).
 * With R = 1m, all 6 horizontal faces of a node are 1m wide.
 */
export const NODE_FACE_RADIUS = 1;

/**
 * Vertical height of a single node, in meters.
 * This is the "floor to ceiling" height of one vertical layer.
 */
export const NODE_HEIGHT = 3;

// ============================================================
// 2. VERTICAL WORLD LIMITS
// ============================================================
// The world is a vertical stack of node layers, indexed from 0
// (absolute bottom) upward. Layer index is the primary unit used
// by TerrainManager.js when clamping surface heights.

/** Total number of vertical node layers in the world. */
export const TOTAL_VERTICAL_NODES = 1600;

/** Lowest valid layer index (absolute world floor). */
export const MIN_LAYER_INDEX = 0;

/** Highest valid layer index (absolute world ceiling). */
export const MAX_LAYER_INDEX = TOTAL_VERTICAL_NODES - 1; // 1599

/**
 * Total vertical distance spanned by the world, in meters.
 * 1600 layers * 3m per layer = 4800m of total world depth/height.
 */
export const TOTAL_VERTICAL_DISTANCE = TOTAL_VERTICAL_NODES * NODE_HEIGHT; // 4800

/**
 * Sea level layer index. Layer 0 is the absolute bottom of the world,
 * so sea level sits 600 layers up from the floor -> 1800m from bottom.
 */
export const SEA_LEVEL_LAYER = 600;

/** Sea level height in meters, measured from the world floor (layer 0). */
export const SEA_LEVEL_HEIGHT = SEA_LEVEL_LAYER * NODE_HEIGHT; // 1800

/** Maximum depth below sea level, in layers (down to the world floor). */
export const MAX_DEPTH_LAYERS = SEA_LEVEL_LAYER; // 600

/** Maximum depth below sea level, in meters. */
export const MAX_DEPTH_DISTANCE = MAX_DEPTH_LAYERS * NODE_HEIGHT; // 1800

/** Maximum height above sea level, in layers (up to the world ceiling). */
export const MAX_HEIGHT_LAYERS = MAX_LAYER_INDEX - SEA_LEVEL_LAYER + 1; // 1000

/** Maximum height above sea level, in meters. */
export const MAX_HEIGHT_DISTANCE = MAX_HEIGHT_LAYERS * NODE_HEIGHT; // 3000

// ============================================================
// 3. CHUNK RULES
// ============================================================
// A chunk is the streaming unit TerrainManager.js loads/unloads
// around the player. Chunks are measured in node columns, not meters,
// so hexMath.js is responsible for turning this into a real-world size.

/** Number of node columns that make up one edge/face of a Hex Node chunk. */
export const CHUNK_NODES_PER_FACE = 13;

// ============================================================
// 4. TEST WORLD BORDERS
// ============================================================
// Questify's full world is intended to stream infinitely (or near-infinitely)
// outward. For local testing, we cap the world to a finite bordered area so
// TerrainManager.js can refuse to generate/stream chunks past the edge and
// the player can be stopped/clamped at a hard wall.
//
// Radius is measured in CHUNKS (not nodes, not meters) from the origin
// chunk (0, 0), using axial coordinates. A radius of 5 means chunks
// (0,0) through 5 chunks out in every direction are valid; anything
// beyond that is outside the test world.

/** Whether the finite test-world border is active at all. */
export const TEST_WORLD_BORDER_ENABLED = true;

/** Axial chunk radius of the playable test world, centered on chunk (0, 0). */
export const TEST_WORLD_CHUNK_RADIUS = 5;

/** Convenience: node-column radius equivalent of the chunk border. */
export const TEST_WORLD_NODE_RADIUS = TEST_WORLD_CHUNK_RADIUS * CHUNK_NODES_PER_FACE; // 65

// ============================================================
// 5. VALIDATION
// ============================================================
// Fail loudly at import time if the numbers above ever get edited into
// an inconsistent state. This keeps every other module honest, since
// they all assume these invariants hold true.

function assertWorldConfigIsValid() {
  const errors = [];

  if (NODE_FACE_RADIUS <= 0) errors.push("NODE_FACE_RADIUS must be > 0");
  if (NODE_HEIGHT <= 0) errors.push("NODE_HEIGHT must be > 0");
  if (TOTAL_VERTICAL_NODES <= 0) errors.push("TOTAL_VERTICAL_NODES must be > 0");
  if (CHUNK_NODES_PER_FACE <= 0) errors.push("CHUNK_NODES_PER_FACE must be > 0");

  if (SEA_LEVEL_LAYER < MIN_LAYER_INDEX || SEA_LEVEL_LAYER > MAX_LAYER_INDEX) {
    errors.push(
      `SEA_LEVEL_LAYER (${SEA_LEVEL_LAYER}) must be within ` +
      `[${MIN_LAYER_INDEX}, ${MAX_LAYER_INDEX}]`
    );
  }

  if (TOTAL_VERTICAL_DISTANCE !== 4800) {
    errors.push(
      `TOTAL_VERTICAL_DISTANCE expected to be 4800m, got ${TOTAL_VERTICAL_DISTANCE}m`
    );
  }

  if (SEA_LEVEL_HEIGHT !== 1800) {
    errors.push(`SEA_LEVEL_HEIGHT expected to be 1800m, got ${SEA_LEVEL_HEIGHT}m`);
  }

  if (MAX_DEPTH_DISTANCE !== 1800) {
    errors.push(`MAX_DEPTH_DISTANCE expected to be 1800m, got ${MAX_DEPTH_DISTANCE}m`);
  }

  if (MAX_HEIGHT_DISTANCE !== 3000) {
    errors.push(`MAX_HEIGHT_DISTANCE expected to be 3000m, got ${MAX_HEIGHT_DISTANCE}m`);
  }

  if (MAX_DEPTH_LAYERS + MAX_HEIGHT_LAYERS !== TOTAL_VERTICAL_NODES) {
    errors.push(
      `MAX_DEPTH_LAYERS (${MAX_DEPTH_LAYERS}) + MAX_HEIGHT_LAYERS (${MAX_HEIGHT_LAYERS}) ` +
      `must equal TOTAL_VERTICAL_NODES (${TOTAL_VERTICAL_NODES})`
    );
  }

  if (TEST_WORLD_CHUNK_RADIUS <= 0) {
    errors.push("TEST_WORLD_CHUNK_RADIUS must be > 0 when the test border is enabled");
  }

  if (errors.length > 0) {
    throw new Error(
      "worldConfig.js failed internal validation:\n  - " + errors.join("\n  - ")
    );
  }
}

assertWorldConfigIsValid();

// ============================================================
// 6. HELPERS
// ============================================================
// Small, dependency-free helpers that only need the constants above.
// Grid <-> world conversions and chunk streaming logic live in
// hexMath.js and TerrainManager.js respectively, not here.

/**
 * Clamps a layer index into the valid world range [0, MAX_LAYER_INDEX].
 * @param {number} layerIndex
 * @returns {number} clamped layer index
 */
export function clampLayerIndex(layerIndex) {
  if (Number.isNaN(layerIndex)) return MIN_LAYER_INDEX;
  return Math.min(MAX_LAYER_INDEX, Math.max(MIN_LAYER_INDEX, Math.trunc(layerIndex)));
}

/**
 * @param {number} layerIndex
 * @returns {boolean} true if the layer index falls within the valid world range
 */
export function isLayerIndexValid(layerIndex) {
  return (
    Number.isInteger(layerIndex) &&
    layerIndex >= MIN_LAYER_INDEX &&
    layerIndex <= MAX_LAYER_INDEX
  );
}

/**
 * Converts a layer index into a world-space height in meters,
 * measured from the world floor (layer 0 = 0m).
 * @param {number} layerIndex
 * @returns {number} height in meters
 */
export function layerIndexToMeters(layerIndex) {
  return layerIndex * NODE_HEIGHT;
}

/**
 * Converts a world-space height (meters from the world floor) into
 * the nearest valid layer index, clamped to the world range.
 * @param {number} meters
 * @returns {number} layer index
 */
export function metersToLayerIndex(meters) {
  return clampLayerIndex(Math.round(meters / NODE_HEIGHT));
}

/**
 * @param {number} layerIndex
 * @returns {number} signed depth/height relative to sea level, in layers.
 *   Negative = below sea level (underground), positive = above (surface/sky).
 */
export function layerRelativeToSeaLevel(layerIndex) {
  return layerIndex - SEA_LEVEL_LAYER;
}

/**
 * Checks whether a given axial chunk coordinate falls inside the
 * finite test-world border. Uses standard axial hex distance from
 * the origin chunk (0, 0).
 * @param {number} chunkQ
 * @param {number} chunkR
 * @returns {boolean} true if inside the border (or if the border is disabled)
 */
export function isChunkInsideTestBorder(chunkQ, chunkR) {
  if (!TEST_WORLD_BORDER_ENABLED) return true;

  const chunkS = -chunkQ - chunkR;
  const axialDistance = Math.max(
    Math.abs(chunkQ),
    Math.abs(chunkR),
    Math.abs(chunkS)
  );

  return axialDistance <= TEST_WORLD_CHUNK_RADIUS;
}

// ============================================================
// 7. FROZEN CONFIG OBJECT
// ============================================================
// A single frozen object bundling everything above, for modules that
// prefer `import WORLD_CONFIG from "./worldConfig.js"` over named
// imports (e.g. passing the whole config into a debug/UI panel).

const WORLD_CONFIG = Object.freeze({
  // Node dimensions
  NODE_FACE_RADIUS,
  NODE_HEIGHT,

  // Vertical limits
  TOTAL_VERTICAL_NODES,
  MIN_LAYER_INDEX,
  MAX_LAYER_INDEX,
  TOTAL_VERTICAL_DISTANCE,
  SEA_LEVEL_LAYER,
  SEA_LEVEL_HEIGHT,
  MAX_DEPTH_LAYERS,
  MAX_DEPTH_DISTANCE,
  MAX_HEIGHT_LAYERS,
  MAX_HEIGHT_DISTANCE,

  // Chunk rules
  CHUNK_NODES_PER_FACE,

  // Test world border
  TEST_WORLD_BORDER_ENABLED,
  TEST_WORLD_CHUNK_RADIUS,
  TEST_WORLD_NODE_RADIUS,

  // Helpers
  clampLayerIndex,
  isLayerIndexValid,
  layerIndexToMeters,
  metersToLayerIndex,
  layerRelativeToSeaLevel,
  isChunkInsideTestBorder,
});

export default WORLD_CONFIG;