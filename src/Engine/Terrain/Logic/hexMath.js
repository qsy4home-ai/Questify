export class HexMath {
    constructor() {
        self.radius = 1.0; // 1 meter flat horizontal face radius
        self.height = 3.0; // 3 meters block height
        
        // Exact spacing dimensions for radius = 1
        self.colSpacing = Math.sqrt(3); 
        self.rowSpacing = 1.5;          
    }

    // Converts grid grid coordinates (q = column, r = row) to world math coordinates (x, z)
    gridToWorld(q, r) {
        // Every odd row gets shifted by half a column width to interlock
        const x = self.colSpacing * (q + (r & 1) * 0.5);
        // In 3D space, the horizontal flat grid uses X and Z. Y is height.
        const z = self.rowSpacing * r; 
        
        return { x: x, z: z };
    }
}