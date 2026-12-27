import * as THREE from 'three';
import {
  createBackplateTextures,
  createInternalsTexture,
  createLensTexture,
  createOledScreenTexture,
} from './textures.ts';
import type { Phone3DFinishConfig } from './types.ts';

export interface PhoneAssembly {
  group: THREE.Group;
  layers: {
    display: THREE.Group;
    internals: THREE.Group;
    chassis: THREE.Group;
    backplate: THREE.Group;
    optics: THREE.Group;
  };
  dispose: () => void;
}

function createRoundedRectShape(
  width: number,
  height: number,
  radius: number
): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.9, hh * 0.9);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createRoundedRectPath(
  width: number,
  height: number,
  radius: number
): THREE.Path {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw * 0.9, hh * 0.9);
  const path = new THREE.Path();
  path.moveTo(-hw + r, -hh);
  path.lineTo(hw - r, -hh);
  path.quadraticCurveTo(hw, -hh, hw, -hh + r);
  path.lineTo(hw, hh - r);
  path.quadraticCurveTo(hw, hh, hw - r, hh);
  path.lineTo(-hw + r, hh);
  path.quadraticCurveTo(-hw, hh, -hw, hh - r);
  path.lineTo(-hw, -hh + r);
  path.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return path;
}

function createNormalizedRoundedPlane(
  width: number,
  height: number,
  radius: number,
  segments = 16
): THREE.ShapeGeometry {
  const shape = createRoundedRectShape(width, height, radius);
  const geo = new THREE.ShapeGeometry(shape, segments);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x + width * 0.5) / width, (y + height * 0.5) / height);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper to create a stepped metallic camera lens module with sapphire glass cap.
 */
function buildCameraLens(
  radius: number,
  depth: number,
  ringMat: THREE.Material,
  darkMat: THREE.Material,
  lensGlassMat: THREE.Material,
  lensInnerMat: THREE.Material,
  track: (geo: THREE.BufferGeometry) => THREE.BufferGeometry,
  knurled = false
): THREE.Group {
  const g = new THREE.Group();

  // Outer machined barrel ring
  const outerGeo = track(
    new THREE.CylinderGeometry(radius, radius * 1.06, depth, knurled ? 48 : 32)
  );
  outerGeo.rotateX(Math.PI * 0.5);
  const outer = new THREE.Mesh(outerGeo, ringMat);
  outer.position.z = -depth * 0.5;
  g.add(outer);

  // Gleaming chamfered torus bezel lip around the front of the lens
  const bezelRingGeo = track(
    new THREE.TorusGeometry(radius * 0.92, Math.max(0.011, radius * 0.085), 14, knurled ? 48 : 32)
  );
  const bezelRing = new THREE.Mesh(bezelRingGeo, ringMat);
  bezelRing.position.z = -depth * 0.98;
  g.add(bezelRing);

  // Dark anodized inner chamfer lip
  const baffleGeo = track(
    new THREE.CylinderGeometry(radius * 0.82, radius * 0.86, depth * 0.9, 28)
  );
  baffleGeo.rotateX(Math.PI * 0.5);
  const baffle = new THREE.Mesh(baffleGeo, darkMat);
  baffle.position.z = -depth * 0.52;
  g.add(baffle);

  // High-contrast coated optical element disc with catchlights
  const irisGeo = track(new THREE.CircleGeometry(radius * 0.77, 28));
  irisGeo.rotateY(Math.PI);
  const iris = new THREE.Mesh(irisGeo, lensInnerMat);
  iris.position.z = -depth * 1.01;
  g.add(iris);

  // Subtle curved sapphire glass dome cap catching studio light
  const domeGeo = track(
    new THREE.SphereGeometry(radius * 0.78, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.28)
  );
  domeGeo.rotateX(-Math.PI * 0.5);
  domeGeo.scale(1, 1, 0.34);
  const dome = new THREE.Mesh(domeGeo, lensGlassMat);
  dome.position.z = -depth * 0.86;
  g.add(dome);

  return g;
}

/**
 * Builds a precision multi-part smartphone assembly for any of the 6 Mobix
 * flagship finishes with full Exploded View layer separation.
 */
export function buildPhoneModel(
  config: Phone3DFinishConfig,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): PhoneAssembly {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // Shared PBR material palette
  const frameMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.frameColor),
      metalness: config.frameMetalness,
      roughness: config.frameRoughness,
      anisotropy: isSoftwareGl ? 0 : config.frameAnisotropy,
      clearcoat: 0.25,
      clearcoatRoughness: 0.22,
    })
  );

  const buttonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.frameColor).offsetHSL(0, 0, 0.05),
      metalness: 0.96,
      roughness: Math.max(0.14, config.frameRoughness - 0.04),
    })
  );

  const bezelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#0a0b0e',
      metalness: 0.2,
      roughness: 0.32,
    })
  );

  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#111419',
      metalness: 0.78,
      roughness: 0.42,
    })
  );

  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c88044',
      metalness: 0.92,
      roughness: 0.28,
    })
  );

  const backTex = createBackplateTextures(config, maxAnisotropy);
  trackTex(backTex.map);
  trackTex(backTex.bumpMap);

  const backMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: backTex.map,
      bumpMap: backTex.bumpMap,
      bumpScale: config.backPattern === 'mineral' ? 0.012 : 0.004,
      metalness: config.backMetalness,
      roughness: config.backRoughness,
      clearcoat: config.backClearcoat,
      clearcoatRoughness: config.backClearcoatRoughness,
    })
  );

  const islandMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.islandColor),
      metalness: config.islandMetalness,
      roughness: config.islandRoughness,
      clearcoat: config.backPattern === 'ceramic' ? 0.65 : 0.32,
      clearcoatRoughness: 0.24,
    })
  );

  const lensRingMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.lensRingColor),
      metalness: 0.96,
      roughness: 0.16,
      anisotropy: isSoftwareGl ? 0 : 0.7,
    })
  );

  const lensTex = trackTex(createLensTexture(config.lensCoatingColor, maxAnisotropy));
  const lensInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: lensTex,
      emissiveMap: lensTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.34,
      metalness: 0.42,
      roughness: 0.14,
    })
  );

  const lensGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#e6f2ff',
      metalness: 0.0,
      roughness: 0.04,
      transparent: true,
      opacity: isSoftwareGl ? 0.28 : 0.24,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      ...(isSoftwareGl ? {} : { ior: 1.65 }),
    })
  );

  const flashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fff6da',
      emissive: '#ffe9a8',
      emissiveIntensity: 0.58,
      roughness: 0.18,
      metalness: 0.05,
    })
  );

  const screenTex = trackTex(createOledScreenTexture(config, maxAnisotropy));
  const screenMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.34,
      metalness: 0.05,
      roughness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.06,
    })
  );

  const internalsTex = trackTex(createInternalsTexture(maxAnisotropy));
  const internalsMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: internalsTex,
      metalness: 0.32,
      roughness: 0.52,
    })
  );

  const group = new THREE.Group();
  const display = new THREE.Group();
  const internals = new THREE.Group();
  const chassis = new THREE.Group();
  const backplate = new THREE.Group();
  const optics = new THREE.Group();

  group.add(display, internals, chassis, backplate, optics);

  const { width: w, height: h, depth: d, cornerRadius: cr } = config;
  const halfD = d * 0.5;
  const isFold = config.archetype === 'fold-dual';

  const enableShadows = (root: THREE.Object3D) => {
    if (isSoftwareGl) return;
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  };

  if (isFold) {
    // Book-style dual-panel hinged foldable (~156° crisp open display presentation)
    const wingW = w * 0.49;
    const wingR = cr;
    const hingeRadius = d * 0.58;

    const wingFrameShape = createRoundedRectShape(wingW, h, wingR);
    wingFrameShape.holes.push(createRoundedRectPath(wingW - 0.11, h - 0.11, Math.max(0.04, wingR - 0.05)));
    const wingFrameGeo = trackGeo(
      new THREE.ExtrudeGeometry(wingFrameShape, {
        depth: d - 0.02,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 3,
        curveSegments: 14,
      })
    );
    wingFrameGeo.center();

    // Central machined titanium spine hinge
    const spineGeo = trackGeo(
      new THREE.CylinderGeometry(hingeRadius, hingeRadius, h - 0.06, 28)
    );
    const spine = new THREE.Mesh(spineGeo, buttonMat);
    chassis.add(spine);

    // Upper & lower spine end caps
    const capGeo = trackGeo(
      new THREE.CylinderGeometry(hingeRadius * 0.96, hingeRadius * 0.96, 0.06, 24)
    );
    const capTop = new THREE.Mesh(capGeo, darkMetalMat);
    capTop.position.y = h * 0.5 - 0.02;
    const capBot = new THREE.Mesh(capGeo, darkMetalMat);
    capBot.position.y = -h * 0.5 + 0.02;
    chassis.add(capTop, capBot);

    const hingeAngle = 0.21; // gentle open V-fold revealing inner dual OLED & outer wing depth

    // Left & Right chassis wings
    const leftChassisPivot = new THREE.Group();
    leftChassisPivot.rotation.y = hingeAngle;
    const leftFrame = new THREE.Mesh(wingFrameGeo, frameMat);
    leftFrame.position.x = -(wingW * 0.5 + 0.02);
    leftChassisPivot.add(leftFrame);

    const rightChassisPivot = new THREE.Group();
    rightChassisPivot.rotation.y = -hingeAngle;
    const rightFrame = new THREE.Mesh(wingFrameGeo, frameMat);
    rightFrame.position.x = wingW * 0.5 + 0.02;
    rightChassisPivot.add(rightFrame);

    // Side buttons on right wing outer edge
    const pwrGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.28, 0.05));
    const pwr = new THREE.Mesh(pwrGeo, buttonMat);
    pwr.position.set(wingW + 0.036, 0.36, 0);
    const volGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.5, 0.05));
    const vol = new THREE.Mesh(volGeo, buttonMat);
    vol.position.set(wingW + 0.036, 0.9, 0);
    rightChassisPivot.add(pwr, vol);

    // USB-C port on bottom right wing
    const portGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.02, 0.055));
    const port = new THREE.Mesh(portGeo, darkMetalMat);
    port.position.set(wingW * 0.5 + 0.02, -h * 0.5 - 0.004, 0);
    rightChassisPivot.add(port);

    chassis.add(leftChassisPivot, rightChassisPivot);

    // Inner Dual OLED Display panels (split UV cleanly across left/right halves)
    const buildWingScreen = (side: 'left' | 'right') => {
      const geo = trackGeo(
        createNormalizedRoundedPlane(wingW - 0.07, h - 0.07, Math.max(0.04, wingR - 0.03), 12)
      );
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i += 1) {
        const u = uv.getX(i);
        uv.setX(i, side === 'left' ? u * 0.5 : 0.5 + u * 0.5);
      }
      uv.needsUpdate = true;

      const pivot = new THREE.Group();
      pivot.rotation.y = side === 'left' ? hingeAngle : -hingeAngle;

      const bezelGeo = trackGeo(
        createNormalizedRoundedPlane(wingW - 0.015, h - 0.015, wingR, 12)
      );
      const bezel = new THREE.Mesh(bezelGeo, bezelMat);
      bezel.position.set(side === 'left' ? -(wingW * 0.5 + 0.02) : wingW * 0.5 + 0.02, 0, halfD + 0.004);
      pivot.add(bezel);

      const screen = new THREE.Mesh(geo, screenMat);
      screen.position.set(side === 'left' ? -(wingW * 0.5 + 0.02) : wingW * 0.5 + 0.02, 0, halfD + 0.01);
      pivot.add(screen);
      return pivot;
    };
    display.add(buildWingScreen('left'), buildWingScreen('right'));

    // Internal dual batteries
    const intGeo = trackGeo(
      new THREE.BoxGeometry(wingW - 0.14, h - 0.18, d * 0.5)
    );
    const leftIntPivot = new THREE.Group();
    leftIntPivot.rotation.y = hingeAngle;
    const leftInt = new THREE.Mesh(intGeo, internalsMat);
    leftInt.position.x = -(wingW * 0.5 + 0.02);
    leftIntPivot.add(leftInt);

    const rightIntPivot = new THREE.Group();
    rightIntPivot.rotation.y = -hingeAngle;
    const rightInt = new THREE.Mesh(intGeo, internalsMat);
    rightInt.position.x = wingW * 0.5 + 0.02;
    rightIntPivot.add(rightInt);
    internals.add(leftIntPivot, rightIntPivot);

    // Outer Backplates
    const backGeo = trackGeo(
      createNormalizedRoundedPlane(wingW - 0.01, h - 0.01, wingR, 12)
    );
    backGeo.rotateY(Math.PI);
    const leftBackPivot = new THREE.Group();
    leftBackPivot.rotation.y = hingeAngle;
    const leftBack = new THREE.Mesh(backGeo, backMat);
    leftBack.position.set(-(wingW * 0.5 + 0.02), 0, -halfD - 0.006);
    leftBackPivot.add(leftBack);

    const rightBackPivot = new THREE.Group();
    rightBackPivot.rotation.y = -hingeAngle;
    const rightBack = new THREE.Mesh(backGeo, backMat);
    rightBack.position.set(wingW * 0.5 + 0.02, 0, -halfD - 0.006);
    rightBackPivot.add(rightBack);
    backplate.add(leftBackPivot, rightBackPivot);

    // Vertical pill triple-camera module on left rear wing
    const optPivot = new THREE.Group();
    optPivot.rotation.y = hingeAngle;
    const pillShape = createRoundedRectShape(0.32, 0.96, 0.15);
    const pillGeo = trackGeo(
      new THREE.ExtrudeGeometry(pillShape, {
        depth: 0.055,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 3,
      })
    );
    pillGeo.center();
    const pill = new THREE.Mesh(pillGeo, islandMat);
    pill.position.set(-(wingW - 0.24), h * 0.28, -halfD - 0.032);
    optPivot.add(pill);

    [0.29, 0.0, -0.29].forEach((offsetY) => {
      const lens = buildCameraLens(
        0.112,
        0.068,
        lensRingMat,
        darkMetalMat,
        lensGlassMat,
        lensInnerMat,
        trackGeo
      );
      lens.position.set(-(wingW - 0.24), h * 0.28 + offsetY, -halfD - 0.068);
      optPivot.add(lens);
    });
    const flash = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.03, 18)), flashMat);
    flash.rotation.x = Math.PI * 0.5;
    flash.position.set(-(wingW - 0.49), h * 0.34, -halfD - 0.024);
    optPivot.add(flash);
    optics.add(optPivot);
  } else {
    // 1. Hollow Beveled Perimeter Titanium / Aluminum Chassis
    const outerShape = createRoundedRectShape(w, h, cr);
    const wall = 0.068;
    outerShape.holes.push(
      createRoundedRectPath(w - wall * 2, h - wall * 2, Math.max(0.04, cr - wall * 0.8))
    );
    const chassisGeo = trackGeo(
      new THREE.ExtrudeGeometry(outerShape, {
        depth: d - 0.036,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.018,
        bevelSegments: 4,
        curveSegments: 20,
      })
    );
    chassisGeo.center();
    chassis.add(new THREE.Mesh(chassisGeo, frameMat));

    // Antenna separation bands along perimeter rails
    const bandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#20242a',
        roughness: 0.65,
        metalness: 0.1,
      })
    );
    const hBandGeo = trackGeo(new THREE.BoxGeometry(w + 0.04, 0.016, d * 0.72));
    [h * 0.36, -h * 0.36].forEach((yPos) => {
      const band = new THREE.Mesh(hBandGeo, bandMat);
      band.position.y = yPos;
      chassis.add(band);
    });

    // Right side hardware buttons (Power + Capture button for Titanium)
    const pwrBtnGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.34, 0.056));
    const pwrBtn = new THREE.Mesh(pwrBtnGeo, buttonMat);
    pwrBtn.position.set(w * 0.5 + 0.022, 0.42, 0);
    chassis.add(pwrBtn);

    if (config.archetype === 'slab-triple') {
      const capBtnGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.3, 0.052));
      const capBtn = new THREE.Mesh(capBtnGeo, darkMetalMat);
      capBtn.position.set(w * 0.5 + 0.019, -0.58, 0);
      chassis.add(capBtn);
    }

    // Left side buttons (Volume Up / Down + Action / Alert Slider)
    const volBtnGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.25, 0.056));
    const volUp = new THREE.Mesh(volBtnGeo, buttonMat);
    volUp.position.set(-w * 0.5 - 0.022, 0.58, 0);
    const volDown = new THREE.Mesh(volBtnGeo, buttonMat);
    volDown.position.set(-w * 0.5 - 0.022, 0.26, 0);
    const actionGeo = trackGeo(new THREE.BoxGeometry(0.034, 0.13, 0.058));
    const actionBtn = new THREE.Mesh(
      actionGeo,
      config.archetype === 'atelier-dual' ? darkMetalMat : buttonMat
    );
    actionBtn.position.set(-w * 0.5 - 0.022, 0.92, 0);
    chassis.add(volUp, volDown, actionBtn);

    // Bottom USB-C port cavity & metallic tongue + speaker grilles
    const portOuter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.024, 0.068)),
      darkMetalMat
    );
    portOuter.position.set(0, -h * 0.5 - 0.01, 0);
    const portTongue = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.016, 0.016)),
      copperMat
    );
    portTongue.position.set(0, -h * 0.5 - 0.014, 0);
    chassis.add(portOuter, portTongue);

    const grilleDotGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 10));
    [-0.44, -0.37, -0.3, 0.26, 0.33, 0.4, 0.47, 0.54].forEach((xOff) => {
      const dot = new THREE.Mesh(grilleDotGeo, darkMetalMat);
      dot.position.set(xOff, -h * 0.5 - 0.011, 0);
      chassis.add(dot);
    });

    // 2. Front OLED Display Layer (Bezel + Screen + Protective Glass Lip)
    const bezelGeo = trackGeo(createNormalizedRoundedPlane(w - 0.01, h - 0.01, cr, 18));
    const bezel = new THREE.Mesh(bezelGeo, bezelMat);
    bezel.position.z = halfD + 0.002;
    display.add(bezel);

    const screenGeo = trackGeo(
      createNormalizedRoundedPlane(w - 0.09, h - 0.09, Math.max(0.04, cr - 0.04), 18)
    );
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.z = halfD + 0.007;
    display.add(screen);

    // Subtle earpiece speaker slit near top edge
    const earSlit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.24, 0.016, 0.008)),
      darkMetalMat
    );
    earSlit.position.set(0, h * 0.5 - 0.045, halfD + 0.008);
    display.add(earSlit);

    // 3. Internal PCB, Battery & Copper Mag-Coil Layer (revealed on Exploded View)
    const intShape = createRoundedRectShape(w - wall * 2.15, h - wall * 2.15, Math.max(0.04, cr - wall));
    const intCoreGeo = trackGeo(
      new THREE.ExtrudeGeometry(intShape, {
        depth: d * 0.56,
        bevelEnabled: false,
        curveSegments: 14,
      })
    );
    intCoreGeo.center();
    internals.add(new THREE.Mesh(intCoreGeo, darkMetalMat));

    const intFrontFaceGeo = trackGeo(
      createNormalizedRoundedPlane(w - wall * 2.25, h - wall * 2.25, Math.max(0.04, cr - wall), 14)
    );
    const intFrontFace = new THREE.Mesh(intFrontFaceGeo, internalsMat);
    intFrontFace.position.z = d * 0.28 + 0.004;
    const intBackFaceGeo = intFrontFaceGeo.clone();
    trackGeo(intBackFaceGeo);
    intBackFaceGeo.rotateY(Math.PI);
    const intBackFace = new THREE.Mesh(intBackFaceGeo, internalsMat);
    intBackFace.position.z = -d * 0.28 - 0.004;
    internals.add(intFrontFace, intBackFace);

    // Raised copper wireless charging coil ring
    const coilGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.018, 12, 48));
    const coil = new THREE.Mesh(coilGeo, copperMat);
    coil.position.set(0, -0.22, -d * 0.28 - 0.018);
    internals.add(coil);

    // Copper vapor-chamber heat spreader stripe
    const vcGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.42, 0.018));
    const vc = new THREE.Mesh(vcGeo, copperMat);
    vc.position.set(-0.18, 0.72, -d * 0.28 - 0.014);
    internals.add(vc);

    // 4. Sculpted Rear Backplate Layer
    const backGeo = trackGeo(createNormalizedRoundedPlane(w - 0.01, h - 0.01, cr, 18));
    backGeo.rotateY(Math.PI);
    const backMesh = new THREE.Mesh(backGeo, backMat);
    backMesh.position.z = -halfD - 0.004;
    backplate.add(backMesh);

    // 5. Archetype-Specific Stepped Camera Optics Module
    if (config.archetype === 'slab-triple') {
      // iPhone 16 Pro Max — Rounded square stepped plateau + triangle sapphire array
      const plateauShape = createRoundedRectShape(0.68, 0.72, 0.16);
      const plateauGeo = trackGeo(
        new THREE.ExtrudeGeometry(plateauShape, {
          depth: 0.055,
          bevelEnabled: true,
          bevelSize: 0.018,
          bevelThickness: 0.014,
          bevelSegments: 4,
        })
      );
      plateauGeo.center();
      const plateau = new THREE.Mesh(plateauGeo, islandMat);
      plateau.position.set(0.31, h * 0.5 - 0.5, -halfD - 0.032);
      optics.add(plateau);

      const lenses: Array<[number, number]> = [
        [0.46, h * 0.5 - 0.34],
        [0.46, h * 0.5 - 0.66],
        [0.16, h * 0.5 - 0.5],
      ];
      lenses.forEach(([lx, ly]) => {
        const lens = buildCameraLens(0.142, 0.072, lensRingMat, darkMetalMat, lensGlassMat, lensInnerMat, trackGeo);
        lens.position.set(lx, ly, -halfD - 0.072);
        optics.add(lens);
      });

      const flash = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.054, 0.054, 0.026, 18)), flashMat);
      flash.rotation.x = Math.PI * 0.5;
      flash.position.set(0.16, h * 0.5 - 0.28, -halfD - 0.076);
      const lidar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.026, 18)), darkMetalMat);
      lidar.rotation.x = Math.PI * 0.5;
      lidar.position.set(0.16, h * 0.5 - 0.72, -halfD - 0.076);
      optics.add(flash, lidar);
    } else if (config.archetype === 'monolith-quad') {
      // Galaxy S25 Ultra — Floating individual metallic rings on clean squared monolith
      const mainLenses: Array<[number, number, number]> = [
        [0.46, h * 0.5 - 0.36, 0.155],
        [0.46, h * 0.5 - 0.74, 0.155],
        [0.46, h * 0.5 - 1.12, 0.155],
        [0.14, h * 0.5 - 0.36, 0.098],
        [0.14, h * 0.5 - 0.74, 0.098],
      ];
      mainLenses.forEach(([lx, ly, r]) => {
        const lens = buildCameraLens(r, 0.088, lensRingMat, darkMetalMat, lensGlassMat, lensInnerMat, trackGeo);
        lens.position.set(lx, ly, -halfD - 0.01);
        optics.add(lens);
      });
      const flash = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.046, 0.046, 0.026, 16)), flashMat);
      flash.rotation.x = Math.PI * 0.5;
      flash.position.set(0.14, h * 0.5 - 0.55, -halfD - 0.018);
      optics.add(flash);
    } else if (config.archetype === 'optical-circle-pro') {
      // Xiaomi 15 Ultra — Dominant knurled bronze stepped barrel + 1-inch aperture
      const baseRingGeo = trackGeo(new THREE.CylinderGeometry(0.61, 0.65, 0.09, 56));
      baseRingGeo.rotateX(Math.PI * 0.5);
      const baseRing = new THREE.Mesh(baseRingGeo, lensRingMat);
      baseRing.position.set(0, h * 0.5 - 0.78, -halfD - 0.048);
      optics.add(baseRing);

      const dialFaceGeo = trackGeo(new THREE.CylinderGeometry(0.56, 0.56, 0.096, 48));
      dialFaceGeo.rotateX(Math.PI * 0.5);
      const dialFace = new THREE.Mesh(dialFaceGeo, islandMat);
      dialFace.position.set(0, h * 0.5 - 0.78, -halfD - 0.054);
      optics.add(dialFace);

      // Primary 1-inch huge bottom-left + flanking optics inside barrel
      const lensSpecs: Array<[number, number, number]> = [
        [0.19, h * 0.5 - 0.94, 0.2],
        [-0.2, h * 0.5 - 0.94, 0.16],
        [0.19, h * 0.5 - 0.59, 0.15],
        [-0.2, h * 0.5 - 0.59, 0.15],
      ];
      lensSpecs.forEach(([lx, ly, r]) => {
        const lens = buildCameraLens(r, 0.068, lensRingMat, darkMetalMat, lensGlassMat, lensInnerMat, trackGeo, true);
        lens.position.set(lx, ly, -halfD - 0.098);
        optics.add(lens);
      });
      const flash = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.026, 16)), flashMat);
      flash.rotation.x = Math.PI * 0.5;
      flash.position.set(0.54, h * 0.5 - 0.25, -halfD - 0.02);
      optics.add(flash);
    } else if (config.archetype === 'optical-circle-ceramic') {
      // OPPO Find X8 Pro — Symmetrical CNC gold/steel circular island on glossy ceramic
      const outerGeo = trackGeo(new THREE.CylinderGeometry(0.57, 0.6, 0.088, 48));
      outerGeo.rotateX(Math.PI * 0.5);
      const outer = new THREE.Mesh(outerGeo, lensRingMat);
      outer.position.set(0, h * 0.5 - 0.74, -halfD - 0.044);
      optics.add(outer);

      const innerGeo = trackGeo(new THREE.CylinderGeometry(0.52, 0.52, 0.096, 48));
      innerGeo.rotateX(Math.PI * 0.5);
      const inner = new THREE.Mesh(innerGeo, islandMat);
      inner.position.set(0, h * 0.5 - 0.74, -halfD - 0.05);
      optics.add(inner);

      const grid: Array<[number, number]> = [
        [0.19, h * 0.5 - 0.57],
        [-0.19, h * 0.5 - 0.57],
        [0.19, h * 0.5 - 0.91],
        [-0.19, h * 0.5 - 0.91],
      ];
      grid.forEach(([lx, ly]) => {
        const lens = buildCameraLens(0.148, 0.058, lensRingMat, darkMetalMat, lensGlassMat, lensInnerMat, trackGeo);
        lens.position.set(lx, ly, -halfD - 0.088);
        optics.add(lens);
      });
      const flash = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.026, 16)), flashMat);
      flash.rotation.x = Math.PI * 0.5;
      flash.position.set(0.5, h * 0.5 - 0.25, -halfD - 0.02);
      optics.add(flash);
    } else {
      // OnePlus 13 Atelier — Offset left circular chrome-trimmed module on crimson anodized back
      const ringGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.53, 0.086, 48));
      ringGeo.rotateX(Math.PI * 0.5);
      const ring = new THREE.Mesh(ringGeo, lensRingMat);
      ring.position.set(0.19, h * 0.5 - 0.68, -halfD - 0.043);
      optics.add(ring);

      const faceGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 0.094, 44));
      faceGeo.rotateX(Math.PI * 0.5);
      const face = new THREE.Mesh(faceGeo, islandMat);
      face.position.set(0.19, h * 0.5 - 0.68, -halfD - 0.048);
      optics.add(face);

      const grid: Array<[number, number]> = [
        [0.34, h * 0.5 - 0.53],
        [0.04, h * 0.5 - 0.53],
        [0.34, h * 0.5 - 0.83],
        [0.04, h * 0.5 - 0.83],
      ];
      grid.forEach(([lx, ly]) => {
        const lens = buildCameraLens(0.126, 0.056, lensRingMat, darkMetalMat, lensGlassMat, lensInnerMat, trackGeo);
        lens.position.set(lx, ly, -halfD - 0.086);
        optics.add(lens);
      });

      const flash = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.026, 16)), flashMat);
      flash.rotation.x = Math.PI * 0.5;
      flash.position.set(-0.44, h * 0.5 - 0.34, -halfD - 0.02);
      optics.add(flash);
    }
  }

  enableShadows(group);

  return {
    group,
    layers: {
      display,
      internals,
      chassis,
      backplate,
      optics,
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
