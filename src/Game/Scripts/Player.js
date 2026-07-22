import * as THREE from 'three';

export class Player {
    constructor(scene, name) {
        this.name = name;
        this.scene = scene;
        
        // Character stats
        this.speed = 10; // Meters per second
        
        // Create a basic temporary 3D box mesh for the character
        // (1 meter wide, 2 meters tall, 1 meter deep — standard character dimensions)
        const geometry = new THREE.BoxGeometry(1, 2, 1);
        const material = new THREE.MeshStandardMaterial({ 
            color: 0x00ff88, // Bright green neon box
            roughness: 0.5 
        });
        
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.castShadow = true;
        this.mesh.receiveShadow = true;
        
        // Place the character standing right on top of the hex terrain (Y = 1 is feet on ground)
        this.mesh.position.set(0, 1, 0); 
        
        // Add the player to your 3D world scene
        this.scene.add(this.mesh);
    }

    update(dt, keys) {
        // Simple WASD movement across the X and Z axes
        if (keys['w'] || keys['arrowup'])    this.mesh.position.z -= this.speed * dt;
        if (keys['s'] || keys['arrowdown'])  this.mesh.position.z += this.speed * dt;
        if (keys['a'] || keys['arrowleft'])  this.mesh.position.x -= this.speed * dt;
        if (keys['d'] || keys['arrowright']) this.mesh.position.x += this.speed * dt;
    }
}