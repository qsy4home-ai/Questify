export const WORLD_CONFIG = {
    // Single Node Dimensions
    NODE_RADIUS: 1.0,        // Radius to vertex = 1m (makes face width 1m)
    NODE_HEIGHT: 1.0,        // Face height = 1m
    
    // Hex Node (Chunk) Dimensions
    CHUNK_FACE_NODES: 13,    // 13 nodes wide on each of the 6 chunk faces
    
    // Vertical Limits (Total 1600 nodes height)
    MAX_HEIGHT_UP: 1000,     // Nodes from sea level to sky
    MAX_DEPTH_DOWN: 600,     // Nodes from sea level to bottom of caves
    SEA_LEVEL: 600,          // Absolute index layer where overworld begins
};

export class HexMath {
    constructor() {
        // Precise horizontal spacing between node centers
        this.colSpacing = Math.sqrt(3) * WORLD_CONFIG.NODE_RADIUS;
        // Precise vertical spacing between node rows
        this.rowSpacing = 1.5 * WORLD_CONFIG.NODE_RADIUS;
    }

    // Returns flat X, Z world math coordinates for any grid position (q=col, r=row)
    gridToWorld(q, r) {
        const x = this.colSpacing * (q + (r & 1) * 0.5);
        const z = this.rowSpacing * r;
        return { x, z };
    }
}