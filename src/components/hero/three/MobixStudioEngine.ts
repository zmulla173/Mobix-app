import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { buildPhoneModel, type PhoneAssembly } from './buildPhoneModel.ts';
import { createContactShadowTexture } from './textures.ts';
import {
  CAMERA_PRESETS,
  type CameraPresetId,
  type Phone3DFinishConfig,
} from './types.ts';

export interface MobixStudioEngineCallbacks {
  onContextLost?: () => void;
  onUserInteract?: () => void;
  onReady?: () => void;
}

export interface MobixStudioEngineState {
  config: Phone3DFinishConfig;
  rimHex: string;
  isDarkStage: boolean;
  explode: number;
  autoRotate: boolean;
  reducedMotion: boolean;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(
      ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER)
    ).toLowerCase();
    return (
      rendererStr.includes('swiftshader') ||
      rendererStr.includes('llvmpipe') ||
      rendererStr.includes('software') ||
      rendererStr.includes('microsoft basic render') ||
      rendererStr.includes('subzero')
    );
  } catch {
    return false;
  }
}

/**
 * Self-contained imperative Three.js studio engine for Mobix flagship inspection.
 * - Uses PMREMGenerator + RoomEnvironment for studio reflections on every device
 * - Auto-steps down shadows, softboxes, and DPR on software WebGL renderers
 * - Runs a coalesced on-demand render loop (zero idle CPU burn)
 * - Cleanly disposes all GPU geometries, materials, textures, and listeners
 */
export class MobixStudioEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: MobixStudioEngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly rootGroup: THREE.Group;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly rearKeyLight: THREE.DirectionalLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly plinthRing: THREE.Mesh;
  private readonly plinthAccent: THREE.Mesh;
  private readonly plinthAccentMat: THREE.MeshStandardMaterial;
  private readonly shadowMesh: THREE.Mesh;
  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly isSoftwareGl: boolean;
  private readonly maxAnisotropy: number;
  private readonly resizeObserver: ResizeObserver;

  private assembly: PhoneAssembly | null = null;
  private activePhoneId = '';
  private disposed = false;
  private rafId: number | null = null;
  private lastTime = 0;

  // Target animated properties (zero allocations in tick loop)
  private explodeCurrent = 0;
  private explodeTarget = 0;
  private reducedMotion = false;
  private autoRotateEnabled = true;
  private isDarkStage = false;
  private entryProgress = 0;
  private clockPhase = 0;

  private hasActivePresetGlide = false;
  private readonly desiredCamPos = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private readonly targetRimColor = new THREE.Color('#ffffff');
  private readonly tmpVec = new THREE.Vector3();

  private readonly handleResizeBound: () => void;
  private readonly handleVisibilityBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleControlsStartBound: () => void;
  private readonly handleControlsChangeBound: () => void;

  constructor(
    container: HTMLElement,
    initialState: MobixStudioEngineState,
    callbacks: MobixStudioEngineCallbacks = {}
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });

    const gl = this.renderer.getContext();
    this.isSoftwareGl = detectSoftwareWebGL(gl);
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'pan-y pinch-zoom';
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D flagship smartphone. Drag to rotate or scroll to zoom.'
    );

    container.appendChild(this.renderer.domElement);

    // Scene & reflections via RoomEnvironment + PMREMGenerator
    this.scene = new THREE.Scene();
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 1.05;

    // Camera framed comfortably for the tall flagship silhouette
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    const heroPreset = CAMERA_PRESETS.hero;
    this.camera.position.set(...heroPreset.position);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.068;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.35;
    this.controls.maxDistance = 9.0;
    this.controls.minPolarAngle = 0.18;
    this.controls.maxPolarAngle = Math.PI - 0.18;
    this.controls.target.set(...heroPreset.target);
    this.controls.autoRotate = initialState.autoRotate && !initialState.reducedMotion;
    this.controls.autoRotateSpeed = 0.9;
    this.controls.update();

    // Lighting rig: balanced front + rear 360° studio lighting + finish rim + softboxes
    this.hemiLight = new THREE.HemisphereLight('#f2f7ff', '#313d4d', 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff6ea', 2.15);
    this.keyLight.position.set(4.5, 6.2, 5.4);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 20;
      this.keyLight.shadow.camera.left = -3.2;
      this.keyLight.shadow.camera.right = 3.2;
      this.keyLight.shadow.camera.top = 3.2;
      this.keyLight.shadow.camera.bottom = -3.2;
      this.keyLight.shadow.bias = -0.0005;
    }
    this.scene.add(this.keyLight);

    // Dedicated rear studio key/fill light so backplates & camera modules shine brightly
    this.rearKeyLight = new THREE.DirectionalLight('#f4f7ff', 1.9);
    this.rearKeyLight.position.set(-4.0, 4.6, -5.8);
    this.scene.add(this.rearKeyLight);

    this.rimLight = new THREE.DirectionalLight(initialState.rimHex, 1.25);
    this.rimLight.position.set(5.0, 2.2, -4.0);
    this.scene.add(this.rimLight);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topBox = new THREE.RectAreaLight('#ffffff', 2.6, 5.4, 2.8);
      topBox.position.set(0, 4.8, 1.8);
      topBox.lookAt(0, 0, 0);
      this.scene.add(topBox);

      const sideStrip = new THREE.RectAreaLight('#e2eeff', 2.0, 1.5, 4.8);
      sideStrip.position.set(-4.2, 0.4, 2.6);
      sideStrip.lookAt(0, 0, 0);
      this.scene.add(sideStrip);

      // Rear softbox illuminates metallic camera rings cleanly when orbiting behind the handset
      const rearBox = new THREE.RectAreaLight('#fff7eb', 2.3, 4.6, 3.6);
      rearBox.position.set(1.6, 1.4, -4.6);
      rearBox.lookAt(0, 0, 0);
      this.scene.add(rearBox);
    }

    // Root container for handset so arrival sway & float never fight OrbitControls
    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    // Grounded elliptical studio contact shadow directly under handset
    this.shadowTex = createContactShadowTexture();
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      opacity: initialState.isDarkStage ? 0.85 : 0.48,
      depthWrite: false,
    });
    const shadowGeo = new THREE.PlaneGeometry(3.3, 1.75);
    shadowGeo.rotateX(-Math.PI * 0.5);
    this.shadowMesh = new THREE.Mesh(shadowGeo, this.shadowMat);
    this.shadowMesh.position.y = -1.96;
    this.scene.add(this.shadowMesh);

    // Thin matte machined showroom plinth ring with finish-colored accent groove
    const plinthRingGeo = new THREE.TorusGeometry(1.16, 0.022, 12, 72);
    plinthRingGeo.rotateX(Math.PI * 0.5);
    const plinthRingMat = new THREE.MeshStandardMaterial({
      color: '#202630',
      metalness: 0.72,
      roughness: 0.42,
    });
    this.plinthRing = new THREE.Mesh(plinthRingGeo, plinthRingMat);
    this.plinthRing.position.y = -1.95;
    this.scene.add(this.plinthRing);

    const plinthAccentGeo = new THREE.TorusGeometry(1.11, 0.008, 10, 72);
    plinthAccentGeo.rotateX(Math.PI * 0.5);
    this.plinthAccentMat = new THREE.MeshStandardMaterial({
      color: initialState.config.accentColor,
      emissive: initialState.config.accentColor,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.25,
    });
    this.plinthAccent = new THREE.Mesh(plinthAccentGeo, this.plinthAccentMat);
    this.plinthAccent.position.y = -1.946;
    this.scene.add(this.plinthAccent);

    // Bind listeners
    this.handleResizeBound = () => this.resize();
    this.handleVisibilityBound = () => {
      if (!document.hidden && !this.disposed) this.requestRender();
    };
    this.handleContextLostBound = (event: Event) => {
      event.preventDefault();
      this.callbacks.onContextLost?.();
    };
    this.handleControlsStartBound = () => {
      // User always wins immediately over preset glide and auto-rotate
      this.hasActivePresetGlide = false;
      if (this.autoRotateEnabled) {
        this.autoRotateEnabled = false;
        this.controls.autoRotate = false;
        this.callbacks.onUserInteract?.();
      }
      this.requestRender();
    };
    this.handleControlsChangeBound = () => {
      this.requestRender();
    };

    this.controls.addEventListener('start', this.handleControlsStartBound);
    this.controls.addEventListener('change', this.handleControlsChangeBound);
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLostBound,
      false
    );
    document.addEventListener('visibilitychange', this.handleVisibilityBound);

    this.resizeObserver = new ResizeObserver(this.handleResizeBound);
    this.resizeObserver.observe(container);

    // Load initial flagship
    this.updateState(initialState);
    this.entryProgress = initialState.reducedMotion ? 1 : 0;
    this.requestRender();
    this.callbacks.onReady?.();
  }

  public updateState(state: MobixStudioEngineState): void {
    if (this.disposed) return;

    this.reducedMotion = state.reducedMotion;
    this.explodeTarget = THREE.MathUtils.clamp(state.explode, 0, 1);
    this.autoRotateEnabled = state.autoRotate;
    this.isDarkStage = state.isDarkStage;
    this.controls.autoRotate = state.autoRotate && !state.reducedMotion;
    this.targetRimColor.set(state.rimHex);
    this.plinthAccentMat.color.set(state.config.accentColor);
    this.plinthAccentMat.emissive.set(state.config.accentColor);
    this.shadowMat.opacity = state.isDarkStage ? 0.88 : 0.45;
    this.hemiLight.intensity = state.isDarkStage ? 0.82 : 1.05;
    this.rearKeyLight.intensity = state.isDarkStage ? 2.0 : 1.85;
    this.scene.environmentIntensity = state.isDarkStage ? 1.12 : 1.0;

    if (state.config.id !== this.activePhoneId) {
      this.activePhoneId = state.config.id;
      if (this.assembly) {
        this.rootGroup.remove(this.assembly.group);
        this.assembly.dispose();
        this.assembly = null;
      }
      this.assembly = buildPhoneModel(
        state.config,
        this.maxAnisotropy,
        this.isSoftwareGl
      );
      this.rootGroup.add(this.assembly.group);
      this.entryProgress = state.reducedMotion ? 1 : 0;
      this.applyExplodeOffsets(this.explodeCurrent);
    }

    this.requestRender();
  }

  public setCameraPreset(presetId: CameraPresetId): void {
    if (this.disposed) return;
    const preset = CAMERA_PRESETS[presetId];
    this.desiredCamPos.set(...preset.position);
    this.desiredTarget.set(...preset.target);

    if (this.reducedMotion) {
      this.camera.position.copy(this.desiredCamPos);
      this.controls.target.copy(this.desiredTarget);
      this.hasActivePresetGlide = false;
      this.controls.update();
    } else {
      this.hasActivePresetGlide = true;
    }
    this.requestRender();
  }

  public resetView(): void {
    this.explodeTarget = 0;
    this.setCameraPreset('hero');
  }

  private resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    // Slight responsive pullback on narrow mobile viewports so full handset fits comfortably
    const aspectScale = w < 520 ? 1.16 : w < 900 ? 1.04 : 1.0;
    this.camera.fov = 34 * aspectScale;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.requestRender();
  }

  private applyExplodeOffsets(value: number): void {
    if (!this.assembly) return;
    const { display, internals, chassis, backplate, optics } = this.assembly.layers;
    display.position.z = value * 1.12;
    internals.position.z = value * 0.16;
    chassis.position.z = -value * 0.18;
    backplate.position.z = -value * 0.92;
    optics.position.z = -value * 1.48;
  }

  private requestRender(): void {
    if (this.disposed || this.rafId !== null) return;
    this.lastTime = performance.now();
    this.rafId = window.requestAnimationFrame((now) => this.tick(now));
  }

  private tick(now: number): void {
    this.rafId = null;
    if (this.disposed || document.hidden) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    let keepGoing = false;

    // 1. Smooth rim light finish transition
    this.rimLight.color.lerp(this.targetRimColor, this.reducedMotion ? 1 : Math.min(1, dt * 4.5));
    if (
      Math.abs(this.rimLight.color.r - this.targetRimColor.r) > 0.004 ||
      Math.abs(this.rimLight.color.g - this.targetRimColor.g) > 0.004 ||
      Math.abs(this.rimLight.color.b - this.targetRimColor.b) > 0.004
    ) {
      keepGoing = true;
    }

    // 2. Flip-glance arrival turn-in (briefly reveals vivid rear camera island -> 3/4 hero pose)
    if (this.entryProgress < 1) {
      this.entryProgress = this.reducedMotion
        ? 1
        : Math.min(1, this.entryProgress + dt * 0.85);
      const eased = 1 - Math.pow(1 - this.entryProgress, 3);
      this.rootGroup.rotation.y = (1 - eased) * Math.PI * 1.18;
      this.rootGroup.position.x = (1 - eased) * -0.9;
      const s = 0.88 + eased * 0.12;
      this.rootGroup.scale.set(s, s, s);
      keepGoing = true;
    } else {
      this.rootGroup.rotation.y = 0;
      this.rootGroup.position.x = 0;
      this.rootGroup.scale.set(1, 1, 1);
    }

    // 3. Calm micro-float when auto-rotate is enabled and not reduced motion
    if (this.autoRotateEnabled && !this.reducedMotion) {
      this.clockPhase += dt;
      this.rootGroup.position.y = Math.sin(this.clockPhase * 1.15) * 0.055;
      const shadowScale = 1 - Math.sin(this.clockPhase * 1.15) * 0.04;
      this.shadowMesh.scale.set(shadowScale, shadowScale, 1);
      keepGoing = true;
    } else {
      this.rootGroup.position.y = THREE.MathUtils.damp(
        this.rootGroup.position.y,
        0,
        7,
        dt
      );
      if (Math.abs(this.rootGroup.position.y) > 0.002) keepGoing = true;
    }

    // 4. Exploded-view Z-layer damping
    this.explodeCurrent = this.reducedMotion
      ? this.explodeTarget
      : THREE.MathUtils.damp(this.explodeCurrent, this.explodeTarget, 8.5, dt);
    this.applyExplodeOffsets(this.explodeCurrent);
    if (Math.abs(this.explodeCurrent - this.explodeTarget) > 0.002) {
      keepGoing = true;
    }

    // 5. Camera preset smooth glide
    if (this.hasActivePresetGlide) {
      this.camera.position.x = THREE.MathUtils.damp(
        this.camera.position.x,
        this.desiredCamPos.x,
        6.5,
        dt
      );
      this.camera.position.y = THREE.MathUtils.damp(
        this.camera.position.y,
        this.desiredCamPos.y,
        6.5,
        dt
      );
      this.camera.position.z = THREE.MathUtils.damp(
        this.camera.position.z,
        this.desiredCamPos.z,
        6.5,
        dt
      );
      this.controls.target.x = THREE.MathUtils.damp(
        this.controls.target.x,
        this.desiredTarget.x,
        6.5,
        dt
      );
      this.controls.target.y = THREE.MathUtils.damp(
        this.controls.target.y,
        this.desiredTarget.y,
        6.5,
        dt
      );
      this.controls.target.z = THREE.MathUtils.damp(
        this.controls.target.z,
        this.desiredTarget.z,
        6.5,
        dt
      );

      if (
        this.camera.position.distanceTo(this.desiredCamPos) < 0.015 &&
        this.controls.target.distanceTo(this.desiredTarget) < 0.015
      ) {
        this.camera.position.copy(this.desiredCamPos);
        this.controls.target.copy(this.desiredTarget);
        this.hasActivePresetGlide = false;
      } else {
        keepGoing = true;
      }
    }

    // OrbitControls update (tracks velocity for damping decay)
    this.tmpVec.copy(this.camera.position);
    this.controls.update();
    if (this.controls.autoRotate && !this.reducedMotion) {
      keepGoing = true;
    } else if (this.tmpVec.distanceToSquared(this.camera.position) > 1e-7) {
      keepGoing = true;
    }

    this.renderer.render(this.scene, this.camera);

    // Yield on software GL renderers so UI clicks stay responsive
    if (keepGoing) {
      if (this.isSoftwareGl) {
        window.setTimeout(() => {
          if (!this.disposed) this.requestRender();
        }, 42);
      } else {
        this.requestRender();
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    this.controls.removeEventListener('start', this.handleControlsStartBound);
    this.controls.removeEventListener('change', this.handleControlsChangeBound);
    this.controls.dispose();
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLostBound
    );
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);

    if (this.assembly) {
      this.rootGroup.remove(this.assembly.group);
      this.assembly.dispose();
      this.assembly = null;
    }
    this.plinthRing.geometry.dispose();
    (this.plinthRing.material as THREE.Material).dispose();
    this.plinthAccent.geometry.dispose();
    this.plinthAccentMat.dispose();
    this.shadowMesh.geometry.dispose();
    this.shadowMat.dispose();
    this.shadowTex.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
