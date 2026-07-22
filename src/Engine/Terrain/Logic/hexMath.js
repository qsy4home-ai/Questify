/**
 * hexMath.js
 * ------------------------------------------------------------------
 * Face-to-face grid alignment.
 *
 * Converts hex node grid coordinates (q, r) <-> world meters (X, Z),
 * and vertical layer index <-> world meters (Y).
 *
 * Orientation: "pointy-top" hexagons using axial coordinates (q, r).
 * With NODE_FACE_RADIUS = R = 1m, this produces exactly the spacing
 * rules from worldConfig.js:
 *   - Column spacing: sqrt(3) * R ≈ 1.732m
 *   - Row spacing:    1.5 * R = 1.5m
 *   - Row stagger:    odd rows shift right by (sqrt(3)/2) * R ≈ 0.866m
 *
 * This module is pure math. It does not touch rendering/graphics
 * libraries and does not know about chunk streaming or the player -
 * that's TerrainManager.js's job. It only knows how to translate
 * between grid space and world space.
 * ------------------------------------------------------------------
 */

import {
  NODE_FACE_RADIUS,
  NODE_HEIGHT,
  CHUNK_NODES_PER_FACE,
  clampLayerIndex,
} from "./worldConfig.js";

// ============================================================
// 1. CONSTANTS
// ============================================================

const SQRT_3 = Math.sqrt(3);

/** World-space distance between the centers of two horizontally adjacent columns. */
export const COLUMN_SPACING = SQRT_3 * NODE_FACE_RADIUS; // ≈ 1.732m

/** World-space distance between the centers of two adjacent rows. */
export const ROW_SPACING = 1.5 * NODE_FACE_RADIUS; // 1.5m

/** World-space horizontal shift applied to every odd row to keep faces flush. */
export const ROW_STAGGER_OFFSET = (SQRT_3 / 2) * NODE_FACE_RADIUS; // ≈ 0.866m

/**
 * The 6 axial neighbor directions for a pointy-top hex grid, in
 * (dq, dr) form, ordered clockwise starting from "east".
 */
export const AXIAL_DIRECTIONS = Object.freeze([
  { dq: 1, dr: 0 }, // E
  { dq: 1, dr: -1 }, // NE
  { dq: 0, dr: -1 }, // NW
  { dq: -1, dr: 0 }, // W
  { dq: -1, dr: 1 }, // SW
  { dq: 0, dr: 1 }, // SE
]);

// ============================================================
// 2. GRID -> WORLD
// ============================================================

/**
 * Converts a hex node's axial grid coordinates into world-space X/Z meters.
 * This is the face-to-face formula: it guarantees adjacent hex node faces
 * sit flush against each other with no gaps and no overlap.
 *
 * @param {number} q - axial column step
 * @param {number} r - axial row step
 * @returns {{x: number, z: number}} world-space horizontal position, in meters
 */
export function axialToWorld(q, r) {
  const x = COLUMN_SPACING * (q + r / 2);
  const z = ROW_SPACING * r;
  return { x, z };
}

/**
 * Converts a vertical layer index into a world-space Y coordinate, in meters,
 * measured from the world floor (layer 0 = 0m).
 *
 * @param {number} layerIndex
 * @returns {number} world-space Y, in meters
 */
export function layerToWorldY(layerIndex) {
  return clampLayerIndex(layerIndex) * NODE_HEIGHT;
}

/**
 * Converts full 3D node grid coordinates (q, r, layer) into a world-space
 * position in meters. This is the main function most callers want.
 *
 * @param {number} q - axial column step
 * @param {number} r - axial row step
 * @param {number} layerIndex - vertical layer index
 * @returns {{x: number, y: number, z: number}} world-space position, in meters
 */
export function nodeToWorld(q, r, layerIndex) {
  const { x, z } = axialToWorld(q, r);
  const y = layerToWorldY(layerIndex);
  return { x, y, z };
}

// ============================================================
// 3. WORLD -> GRID
// ============================================================

/**
 * Converts a world-space X/Z position (meters) into fractional axial
 * coordinates. Not rounded to a real node yet - use worldToAxial() for that.
 *
 * @param {number} x - world-space X, in meters
 * @param {number} z - world-space Z, in meters
 * @returns {{q: number, r: number}} fractional axial coordinates
 */
function worldToFractionalAxial(x, z) {
  const r = z / ROW_SPACING;
  const q = x / COLUMN_SPACING - r / 2;
  return { q, r };
}

/**
 * Rounds fractional axial coordinates to the nearest real hex cell.
 * Uses cube-coordinate rounding, which is the standard, distortion-free
 * way to round hex coordinates (naively rounding q and r independently
 * can snap to the wrong cell near edges).
 *
 * @param {number} q - fractional axial column
 * @param {number} r - fractional axial row
 * @returns {{q: number, r: number}} nearest integer axial coordinates
 */
export function roundToNearestAxial(q, r) {
  // Convert to cube coordinates (x, y, z) where x + y + z = 0.
  let cubeX = q;
  let cubeZ = r;
  let cubeY = -cubeX - cubeZ;

  let roundX = Math.round(cubeX);
  let roundY = Math.round(cubeY);
  let roundZ = Math.round(cubeZ);

  const diffX = Math.abs(roundX - cubeX);
  const diffY = Math.abs(roundY - cubeY);
  const diffZ = Math.abs(roundZ - cubeZ);

  // Whichever coordinate drifted the most from its rounded value gets
  // reconstructed from the other two, to preserve x + y + z = 0.
  if (diffX > diffY && diffX > diffZ) {
    roundX = -roundY - roundZ;
  } else if (diffY > diffZ) {
    roundY = -roundX - roundZ;
  } else {
    roundZ = -roundX - roundY;
  }

  return { q: roundX, r: roundZ };
}

/**
 * Converts a world-space X/Z position (meters) into the axial coordinates
 * of the hex node column that contains that point.
 *
 * @param {number} x - world-space X, in meters
 * @param {number} z - world-space Z, in meters
 * @returns {{q: number, r: number}} axial coordinates of the containing node column
 */
export function worldToAxial(x, z) {
  const { q, r } = worldToFractionalAxial(x, z);
  return roundToNearestAxial(q, r);
}

/**
 * Converts a world-space Y position (meters) into the nearest valid
 * vertical layer index, clamped to the world's height limits.
 *
 * @param {number} y - world-space Y, in meters
 * @returns {number} layer index
 */
export function worldYToLayer(y) {
  return clampLayerIndex(Math.round(y / NODE_HEIGHT));
}

/**
 * Converts a full world-space position (meters) into 3D node grid
 * coordinates (q, r, layer).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {{q: number, r: number, layerIndex: number}}
 */
export function worldToNode(x, y, z) {
  const { q, r } = worldToAxial(x, z);
  const layerIndex = worldYToLayer(y);
  return { q, r, layerIndex };
}

// ============================================================
// 4. AXIAL GRID UTILITIES
// ============================================================

/**
 * Gets the axial coordinates of the neighboring node in a given direction.
 * @param {number} q
 * @param {number} r
 * @param {number} directionIndex - 0-5, see AXIAL_DIRECTIONS
 * @returns {{q: number, r: number}}
 */
export function axialNeighbor(q, r, directionIndex) {
  const dir = AXIAL_DIRECTIONS[((directionIndex % 6) + 6) % 6];
  return { q: q + dir.dq, r: r + dir.dr };
}

/**
 * Hex (axial) distance between two node columns, in node steps.
 * @param {number} q1
 * @param {number} r1
 * @param {number} q2
 * @param {number} r2
 * @returns {number} distance in node steps
 */
export function axialDistance(q1, r1, q2, r2) {
  const dq = q1 - q2;
  const dr = r1 - r2;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

// ============================================================
// 5. CHUNK-LEVEL HELPERS
// ============================================================
// A chunk is itself a hex shape, CHUNK_NODES_PER_FACE nodes wide per face.
// These helpers translate between node-level axial coordinates and
// chunk-level axial coordinates, for TerrainManager.js's streaming logic.

/**
 * Converts node-level axial coordinates into the axial coordinates of the
 * chunk that contains them.
 *
 * @param {number} nodeQ
 * @param {number} nodeR
 * @returns {{q: number, r: number}} chunk axial coordinates
 */
export function nodeAxialToChunkAxial(nodeQ, nodeR) {
  return roundToNearestAxial(
    nodeQ / CHUNK_NODES_PER_FACE,
    nodeR / CHUNK_NODES_PER_FACE
  );
}

/**
 * Converts chunk-level axial coordinates into the node-level axial
 * coordinates of that chunk's origin (center) node.
 *
 * @param {number} chunkQ
 * @param {number} chunkR
 * @returns {{q: number, r: number}} node axial coordinates of the chunk's origin
 */
export function chunkAxialToNodeOrigin(chunkQ, chunkR) {
  return {
    q: chunkQ * CHUNK_NODES_PER_FACE,
    r: chunkR * CHUNK_NODES_PER_FACE,
  };
}

/**
 * Converts chunk-level axial coordinates directly into a world-space
 * position (meters) for that chunk's origin/center node.
 *
 * @param {number} chunkQ
 * @param {number} chunkR
 * @returns {{x: number, z: number}} world-space position, in meters
 */
export function chunkAxialToWorld(chunkQ, chunkR) {
  const { q, r } = chunkAxialToNodeOrigin(chunkQ, chunkR);
  return axialToWorld(q, r);
}

// ============================================================
// 6. SELF-TEST (dev-time sanity check, no external test runner needed)
// ============================================================
// Verifies the spacing/stagger numbers match the spec and that grid <-> world
// round-trips cleanly for integer coordinates. Runs once on import; throws
// immediately if the math ever drifts from spec.

function assertHexMathIsValid() {
  const errors = [];
  const approxEqual = (a, b, epsilon = 1e-9) => Math.abs(a - b) < epsilon;

  if (!approxEqual(COLUMN_SPACING, 1.7320508075688772)) {
    errors.push(`COLUMN_SPACING expected ≈1.732m, got ${COLUMN_SPACING}m`);
  }
  if (!approxEqual(ROW_SPACING, 1.5)) {
    errors.push(`ROW_SPACING expected 1.5m, got ${ROW_SPACING}m`);
  }
  if (!approxEqual(ROW_STAGGER_OFFSET, 0.8660254037844386)) {
    errors.push(`ROW_STAGGER_OFFSET expected ≈0.866m, got ${ROW_STAGGER_OFFSET}m`);
  }

  // Odd-row stagger check: row 1 should be shifted right by ROW_STAGGER_OFFSET
  // relative to row 0, at the same column.
  const rowEven = axialToWorld(0, 0);
  const rowOdd = axialToWorld(0, 1);
  if (!approxEqual(rowOdd.x - rowEven.x, ROW_STAGGER_OFFSET)) {
    errors.push(
      `Row stagger mismatch: expected ${ROW_STAGGER_OFFSET}m, got ${rowOdd.x - rowEven.x}m`
    );
  }

  // Round-trip check across a small grid of integer coordinates.
  for (let q = -3; q <= 3; q++) {
    for (let r = -3; r <= 3; r++) {
      const { x, z } = axialToWorld(q, r);
      const back = worldToAxial(x, z);
      if (back.q !== q || back.r !== r) {
        errors.push(
          `Round-trip failed for (q=${q}, r=${r}): got (q=${back.q}, r=${back.r})`
        );
      }
    }
  }

  // Vertical round-trip check.
  for (const layerIndex of [0, 1, 599, 600, 601, 1599]) {
    const y = layerToWorldY(layerIndex);
    const back = worldYToLayer(y);
    if (back !== layerIndex) {
      errors.push(`Vertical round-trip failed for layer ${layerIndex}: got ${back}`);
    }
  }

  if (errors.length > 0) {
    throw new Error("hexMath.js failed internal validation:\n  - " + errors.join("\n  - "));
  }
}

assertHexMathIsValid();