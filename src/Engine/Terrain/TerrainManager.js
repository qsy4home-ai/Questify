
import * as THREE from 'three';

export class TerrainManager {
    constructor(scene, worldRadius = 12) {
        this.scene = scene;
        this.worldRadius = worldRadius;
        this.hexSide = 1;
        this.hexHeight = 3;

        // Run your texture generators
        this.grassTopTex = this.createGrassTopTexture();
        this.dirtTex = this.createDirtTexture();
        this.grassSideTex = this.createGrassSideTexture();

        this.materials = [
            new THREE.MeshStandardMaterial({ map: this.grassSideTex, roughness: 1 }),
            new THREE.MeshStandardMaterial({ map: this.grassTopTex, roughness: 1 }),
            new THREE.MeshStandardMaterial({ map: this.dirtTex, roughness: 1 }),
        ];

        this.hexGeometry = new THREE.CylinderGeometry(this.hexSide, this.hexSide, this.hexHeight, 6, 1, false);
        
        this.generateWorld();
    }

    // --- YOUR PIXEL TEXTURE GENERATORS ---
    makeCanvas(size = 16) {
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        return canvas;
    }

    noisyFill(ctx, size, baseColor, variance) {
        const [br, bg, bb] = baseColor;
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const n = (Math.random() - 0.5) * 2 * variance;
                const r = Math.min(255, Math.max(0, br + n));
                const g = Math.min(255, Math.max(0, bg + n));
                const b = Math.min(255, Math.max(0, bb + n));
                ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
                ctx.fillRect(x, y, 1, 1);
            }
        }
    }

    toTexture(canvas, repeatX = 1, repeatY = 1) {
        const tex = new THREE.CanvasTexture(canvas);
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.needsUpdate = true;
        return tex;
    }

    createGrassTopTexture() {
        const canvas = this.makeCanvas(16);
        this.noisyFill(canvas.getContext('2d'), 16, [86, 168, 60], 22);
        return this.toTexture(canvas);
    }

    createDirtTexture() {
        const canvas = this.makeCanvas(16);
        this.noisyFill(canvas.getContext('2d'), 16, [121, 85, 58], 18);
        return this.toTexture(canvas);
    }

    createGrassSideTexture() {
        const canvas = this.makeCanvas(16);
        const ctx = canvas.getContext('2d');
        this.noisyFill(ctx, 16, [121, 85, 58], 18);
        const grassBandHeight = 4;
        for (let x = 0; x < 16; x++) {
            const jag = grassBandHeight + Math.round((Math.random() - 0.5) * 2);
            for (let y = 0; y < jag; y++) {
                const n = (Math.random() - 0.5) * 2 * 22;
                ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, 86 + n)) | 0},${Math.min(255, Math.max(0, 168 + n)) | 0},${Math.min(255, Math.max(0, 60 + n)) | 0})`;
                ctx.fillRect(x, y, 1, 1);
            }
        }
        return this.toTexture(canvas, 1, this.hexHeight);
    }

    axialToWorld(q, r) {
        const x = this.hexSide * 1.5 * q;
        const z = this.hexSide * Math.sqrt(3) * (r + q / 2);
        return { x, z };
    }

    // --- YOUR INSTANCED GENERATOR ---
    generateWorld() {
        const positionsQR = [];
        let count = 0;

        for (let q = -this.worldRadius; q <= this.worldRadius; q++) {
            for (let r = -this.worldRadius; r <= this.worldRadius; r++) {
                const s = -q - r;
                if (Math.abs(q) <= this.worldRadius && Math.abs(r) <= this.worldRadius && Math.abs(s) <= this.worldRadius) {
                    positionsQR.push([q, r]);
                    count++;
                }
            }
        }

        const instancedHexes = new THREE.InstancedMesh(this.hexGeometry, this.materials, count);
        instancedHexes.castShadow = true;
        instancedHexes.receiveShadow = true;

        const dummy = new THREE.Object3D();
        positionsQR.forEach(([q, r], i) => {
            const { x, z } = this.axialToWorld(q, r);
            dummy.position.set(x, -this.hexHeight / 2, z); // Top face sits at Y = 0
            dummy.updateMatrix();
            instancedHexes.setMatrixAt(i, dummy.matrix);
        });
        instancedHexes.instanceMatrix.needsUpdate = true;

        this.scene.add(instancedHexes);
    }
}