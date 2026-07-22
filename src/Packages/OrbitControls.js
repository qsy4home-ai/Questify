import * as THREE from './three.module.js';

// Bind local variables from the THREE namespace to match what the script expects
const EventDispatcher = THREE.EventDispatcher;
const MOUSE = THREE.MOUSE;
const Quaternion = THREE.Quaternion;
const TOUCH = THREE.TOUCH;
const Vector2 = THREE.Vector2;
const Vector3 = THREE.Vector3;
const Vector4 = THREE.Vector4;
const Matrix4 = THREE.Matrix4;
const Plane = THREE.Plane;
const Ray = THREE.Ray;
const MathUtils = THREE.MathUtils;
const Spherical = THREE.Spherical;

class OrbitControls extends EventDispatcher {
	constructor( object, domElement ) {
		super();
		if ( domElement === undefined ) {
			console.warn( 'THREE.OrbitControls: The second parameter "domElement" is now mandatory.' );
			domElement = document;
		}

		this.object = object;
		this.domElement = domElement;

		// API
		this.enabled = true;
		this.target = new Vector3();

		// center is deprecated, use target instead
		Object.defineProperty( this, 'center', {
			get: function () {
				return this.target;
			},
			set: function ( value ) {
				this.target.copy( value );
			}
		} );

		this.minDistance = 0;
		this.maxDistance = Infinity;
		this.minZoom = 0;
		this.maxZoom = Infinity;
		this.minPolarAngle = 0;
		this.maxPolarAngle = Math.PI;
		this.minAzimuthAngle = - Infinity;
		this.maxAzimuthAngle = Infinity;
		this.enableDamping = false;
		this.dampingFactor = 0.05;
		this.enableZoom = true;
		this.zoomSpeed = 1.0;
		this.enableRotate = true;
		this.rotateSpeed = 1.0;
		this.enablePan = true;
		this.panSpeed = 1.0;
		this.screenSpacePanning = true;
		this.keyPanSpeed = 7.0;

		// Keys
		this.keys = { LEFT: 'ArrowLeft', UP: 'ArrowUp', RIGHT: 'ArrowRight', DOWN: 'ArrowDown' };

		// Mouse buttons
		this.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };

		// Touch gestures
		this.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };

		// Private variables
		const scope = this;
		const CHANGE_EVENT = { type: 'change' };
		const START_EVENT = { type: 'start' };
		const END_EVENT = { type: 'end' };

		const EPS = 0.000001;
		const TWO_PI = 2 * Math.PI;

		let state = - 1;

		// Current state variables
		const spherical = new Spherical();
		const sphericalDelta = new Spherical();
		let scale = 1.0;
		const panOffset = new Vector3();
		const zoomChanged = false;

		// Interaction tracking
		const rotateStart = new Vector2();
		const rotateEnd = new Vector2();
		const rotateDelta = new Vector2();
		const panStart = new Vector2();
		const panEnd = new Vector2();
		const panDelta = new Vector2();
		const dollyStart = new Vector2();
		const dollyEnd = new Vector2();
		const dollyDelta = new Vector2();

		const pointers = [];
		const pointerPositions = {};

		const _ray = new Ray();
		const _plane = new Plane();
		const TILT_LIMIT = Math.cos( 70 * MathUtils.DEG2RAD );

		// Inside functions, explicit internal operations follow
        this.update = function () {
            const offset = new Vector3();
            const quat = new Quaternion().setFromUnitVectors( object.up, new Vector3( 0, 1, 0 ) );
            const quatInverse = quat.clone().invert();
            
            return function update() {
                const position = scope.object.position;
                offset.copy( position ).sub( scope.target );
                offset.applyQuaternion( quat );
                spherical.setFromVector3( offset );
                
                if ( scope.enableDamping ) {
                    spherical.theta += sphericalDelta.theta * scope.dampingFactor;
                    spherical.phi += sphericalDelta.phi * scope.dampingFactor;
                } else {
                    spherical.theta += sphericalDelta.theta;
                    spherical.phi += sphericalDelta.phi;
                }
                
                let min = scope.minAzimuthAngle;
                let max = scope.maxAzimuthAngle;
                if ( isFinite( min ) && isFinite( max ) ) {
                    if ( min < - Math.PI ) min += TWO_PI; else if ( min > Math.PI ) min -= TWO_PI;
                    if ( max < - Math.PI ) max += TWO_PI; else if ( max > Math.PI ) max -= TWO_PI;
                    if ( min <= max ) {
                        spherical.theta = Math.max( min, Math.min( max, spherical.theta ) );
                    } else {
                        spherical.theta = ( spherical.theta > ( min + max ) / 2 ) ? Math.max( min, spherical.theta ) : Math.min( max, spherical.theta );
                    }
                }
                
                spherical.phi = Math.max( scope.minPolarAngle, Math.min( scope.maxPolarAngle, spherical.phi ) );
                spherical.makeSafe();
                spherical.radius *= scale;
                spherical.radius = Math.max( scope.minDistance, Math.min( scope.maxDistance, spherical.radius ) );
                
                scope.target.add( panOffset );
                offset.setFromSpherical( spherical );
                offset.applyQuaternion( quatInverse );
                position.copy( scope.target ).add( offset );
                scope.object.lookAt( scope.target );
                
                if ( scope.enableDamping ) {
                    sphericalDelta.theta *= ( 1 - scope.dampingFactor );
                    sphericalDelta.phi *= ( 1 - scope.dampingFactor );
                    panOffset.multiplyScalar( 1 - scope.dampingFactor );
                } else {
                    sphericalDelta.set( 0, 0, 0 );
                    panOffset.set( 0, 0, 0 );
                }
                scale = 1;
                return true;
            };
        }();

        // Standard DOM Pointer event attachments
        function onPointerDown( event ) {
            if ( scope.enabled === false ) return;
            if ( pointers.length === 0 ) {
                domElement.ownerDocument.addEventListener( 'pointermove', onPointerMove );
                domElement.ownerDocument.addEventListener( 'pointerup', onPointerUp );
            }
            if ( pointers.indexOf( event.pointerId ) === - 1 ) {
                pointers.push( event.pointerId );
                pointerPositions[ event.pointerId ] = new Vector2( event.clientX, event.clientY );
            }
            if ( event.pointerType === 'touch' ) {
                onTouchStart( event );
            } else {
                onMouseDown( event );
            }
        }

        function onPointerMove( event ) {
            if ( scope.enabled === false ) return;
            if ( pointerPositions[ event.pointerId ] === undefined ) return;
            pointerPositions[ event.pointerId ].set( event.clientX, event.clientY );
            if ( event.pointerType === 'touch' ) {
                onTouchMove( event );
            } else {
                onMouseMove( event );
            }
        }

        function onPointerUp( event ) {
            const index = pointers.indexOf( event.pointerId );
            if ( index !== - 1 ) {
                pointers.splice( index, 1 );
                delete pointerPositions[ event.pointerId ];
            }
            if ( pointers.length === 0 ) {
                domElement.ownerDocument.removeEventListener( 'pointermove', onPointerMove );
                domElement.ownerDocument.removeEventListener( 'pointerup', onPointerUp );
            }
            if ( event.pointerType === 'touch' ) {
                onTouchEnd( event );
            } else {
                onMouseUp( event );
            }
        }

        function onMouseDown( event ) {
            if ( event.button === scope.mouseButtons.LEFT ) {
                if ( event.shiftKey === true || event.ctrlKey === true || event.metaKey === true ) {
                    state = MOUSE.PAN;
                    panStart.copy( pointerPositions[ pointers[ 0 ] ] );
                } else {
                    state = MOUSE.ROTATE;
                    rotateStart.copy( pointerPositions[ pointers[ 0 ] ] );
                }
            } else if ( event.button === scope.mouseButtons.MIDDLE ) {
                state = MOUSE.DOLLY;
                dollyStart.copy( pointerPositions[ pointers[ 0 ] ] );
            } else if ( event.button === scope.mouseButtons.RIGHT ) {
                state = MOUSE.PAN;
                panStart.copy( pointerPositions[ pointers[ 0 ] ] );
            }
            if ( state !== - 1 ) scope.dispatchEvent( START_EVENT );
        }

        function onMouseMove( event ) {
            if ( state === MOUSE.ROTATE ) {
                rotateEnd.copy( pointerPositions[ pointers[ 0 ] ] );
                rotateDelta.subVectors( rotateEnd, rotateStart ).multiplyScalar( scope.rotateSpeed );
                const element = scope.domElement;
                sphericalDelta.theta -= TWO_PI * rotateDelta.x / element.clientHeight;
                sphericalDelta.phi -= TWO_PI * rotateDelta.y / element.clientHeight;
                rotateStart.copy( rotateEnd );
                scope.update();
                scope.dispatchEvent( CHANGE_EVENT );
            } else if ( state === MOUSE.PAN ) {
                panEnd.copy( pointerPositions[ pointers[ 0 ] ] );
                panDelta.subVectors( panEnd, panStart ).multiplyScalar( scope.panSpeed );
                pan( panDelta.x, panDelta.y );
                panStart.copy( panEnd );
                scope.update();
                scope.dispatchEvent( CHANGE_EVENT );
            } else if ( state === MOUSE.DOLLY ) {
                dollyEnd.copy( pointerPositions[ pointers[ 0 ] ] );
                dollyDelta.subVectors( dollyEnd, dollyStart );
                if ( dollyDelta.y > 0 ) {
                    scope.dollyIn( getZoomScale() );
                } else if ( dollyDelta.y < 0 ) {
                    scope.dollyOut( getZoomScale() );
                }
                dollyStart.copy( dollyEnd );
                scope.update();
                scope.dispatchEvent( CHANGE_EVENT );
            }
        }

        function onMouseUp() {
            state = - 1;
            scope.dispatchEvent( END_EVENT );
        }

        function pan( deltaX, deltaY ) {
            const offset = new Vector3();
            const element = scope.domElement;
            const position = scope.object.position;
            offset.copy( position ).sub( scope.target );
            let targetDistance = offset.length();
            targetDistance *= Math.tan( ( scope.object.fov / 2 ) * Math.PI / 180 );
            
            // Pan Left/Right
            const v = new Vector3();
            const te = scope.object.matrix.elements;
            v.set( te[ 0 ], te[ 1 ], te[ 2 ] );
            v.multiplyScalar( - 2 * deltaX * targetDistance / element.clientHeight );
            panOffset.add( v );
            
            // Pan Up/Down
            v.set( te[ 4 ], te[ 5 ], te[ 6 ] );
            v.multiplyScalar( 2 * deltaY * targetDistance / element.clientHeight );
            panOffset.add( v );
        }

        function getZoomScale() {
            return Math.pow( 0.95, scope.zoomSpeed );
        }

        this.dollyIn = function ( dollyScale ) {
            scale *= dollyScale;
        };

        this.dollyOut = function ( dollyScale ) {
            scale /= dollyScale;
        };

		domElement.addEventListener( 'pointerdown', onPointerDown );
		domElement.style.touchAction = 'none';
	}
}

export { OrbitControls };