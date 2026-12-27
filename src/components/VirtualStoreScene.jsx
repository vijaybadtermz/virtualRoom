import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  NODES,
  RACKS,
  PRODUCTS,
  STORE_META,
  getProductWorldTransform,
  yawBetweenPoints,
} from '../storeData';
import {
  createAisleSignTexture,
  createProductLabelTexture,
  createRackCodeTexture,
  createFloorTileTexture,
} from '../utils/textures';

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Lightweight interactive Three.js supermarket renderer.
 * Supports:
 *  - Virtual dark architectural room OR translucent AR overlay over live camera feed
 *  - Animated glowing floor arrows following the BFS route
 *  - Smooth Street-View-style node transitions & drag-to-look controls
 *  - Real-time 3D-to-2D bounding-box projection for the target product shelf slot
 */
export default function VirtualStoreScene({
  phase, // 'welcome' | 'scan' | 'nav' | 'arrived'
  arOverlay,
  currentNodeId,
  path,
  pathIndex,
  targetProduct,
  recenterToken,
  inventoryCheckActive,
  onHeadingChange,
  onTargetBoxUpdate,
  onInventoryBoxesUpdate,
}) {
  const containerRef = useRef(null);

  // Latest props in refs so the animation loop never restarts WebGL
  const stateRef = useRef({
    phase,
    arOverlay,
    currentNodeId,
    path,
    pathIndex,
    targetProduct,
    inventoryCheckActive,
  });

  useEffect(() => {
    stateRef.current = {
      phase,
      arOverlay,
      currentNodeId,
      path,
      pathIndex,
      targetProduct,
      inventoryCheckActive,
    };
  }, [phase, arOverlay, currentNodeId, path, pathIndex, targetProduct, inventoryCheckActive]);

  const callbacksRef = useRef({
    onHeadingChange,
    onTargetBoxUpdate,
    onInventoryBoxesUpdate,
  });

  useEffect(() => {
    callbacksRef.current = {
      onHeadingChange,
      onTargetBoxUpdate,
      onInventoryBoxesUpdate,
    };
  }, [onHeadingChange, onTargetBoxUpdate, onInventoryBoxesUpdate]);

  // Camera rig state shared between prop effects & pointer handlers
  const rigRef = useRef({
    pos: new THREE.Vector3(0, STORE_META.eyeHeight, 6.2),
    targetPos: new THREE.Vector3(0, STORE_META.eyeHeight, 6.2),
    yaw: 0,
    targetYaw: 0,
    pitch: -0.04,
    targetPitch: -0.04,
    isDragging: false,
    lastX: 0,
    lastY: 0,
    lastHeadingEmit: 0,
  });

  // Scene dynamic groups stored in a ref
  const sceneObjectsRef = useRef({
    routeGroup: null,
    arrowMeshes: [],
    nodeDiscs: {},
    targetBeacon: null,
    rackVisuals: [],
    floorMesh: null,
    wallGroup: null,
    ceilingGroup: null,
    productHighlightMesh: null,
    productUnitBoxes: {}, // productId -> THREE.Vector3[] world centers of simulated units
    scene: null,
  });

  // Update camera target whenever node, phase, targetProduct, or recenterToken changes
  useEffect(() => {
    const rig = rigRef.current;
    const node = NODES[currentNodeId] || NODES.entrance;

    if (phase === 'welcome' || phase === 'scan') {
      // Gentle cinematic overview looking down Main Aisle toward racks
      rig.targetPos.set(0.4, 2.35, 7.2);
      rig.targetYaw = 0.08;
      rig.targetPitch = -0.18;
      return;
    }

    if (phase === 'arrived' && targetProduct) {
      const transform = getProductWorldTransform(targetProduct);
      if (transform) {
        const rack = transform.rack;
        // Stand slightly back from the product shelf slot facing it cleanly
        let standX = transform.x;
        let standZ = transform.z;
        const standDist = 2.35;

        if (rack.facing === '+x') standX = rack.x + rack.depth / 2 + standDist;
        else if (rack.facing === '-x') standX = rack.x - rack.depth / 2 - standDist;
        else if (rack.facing === '+z') standZ = rack.z + rack.depth / 2 + standDist;
        else if (rack.facing === '-z') standZ = rack.z - rack.depth / 2 - standDist;

        const eyeY = Math.min(Math.max(transform.y + 0.08, 1.12), 1.62);
        rig.targetPos.set(standX, eyeY, standZ);
        rig.targetYaw = yawBetweenPoints(standX, standZ, transform.x, transform.z);
        const horiz = Math.hypot(transform.x - standX, transform.z - standZ);
        rig.targetPitch = Math.atan2(transform.y - eyeY, horiz);
        return;
      }
    }

    // Normal Street-View navigation node positioning
    rig.targetPos.set(node.x, STORE_META.eyeHeight, node.z);
    if (path && pathIndex < path.length - 1) {
      const nextNode = NODES[path[pathIndex + 1]];
      if (nextNode) {
        rig.targetYaw = yawBetweenPoints(node.x, node.z, nextNode.x, nextNode.z);
      } else {
        rig.targetYaw = node.defaultYaw;
      }
    } else if (targetProduct) {
      const transform = getProductWorldTransform(targetProduct);
      if (transform) {
        rig.targetYaw = yawBetweenPoints(node.x, node.z, transform.x, transform.z);
      } else {
        rig.targetYaw = node.defaultYaw;
      }
    } else {
      rig.targetYaw = node.defaultYaw;
    }
    rig.targetPitch = -0.05;
  }, [phase, currentNodeId, path, pathIndex, targetProduct, recenterToken]);

  // Update visual transparency when toggling AR overlay mode
  useEffect(() => {
    const objs = sceneObjectsRef.current;
    if (!objs.scene) return;

    if (objs.floorMesh) {
      objs.floorMesh.material.opacity = arOverlay ? 0.18 : 1.0;
      objs.floorMesh.material.transparent = arOverlay;
    }
    if (objs.wallGroup) {
      objs.wallGroup.visible = !arOverlay;
    }
    if (objs.ceilingGroup) {
      objs.ceilingGroup.visible = !arOverlay;
    }
    objs.rackVisuals.forEach(({ panelMat, edgeMat, shelfMat, interactive }) => {
      if (arOverlay) {
        panelMat.opacity = interactive ? 0.16 : 0.08;
        shelfMat.opacity = interactive ? 0.34 : 0.15;
        edgeMat.opacity = interactive ? 0.92 : 0.38;
      } else {
        panelMat.opacity = interactive ? 0.86 : 0.42;
        shelfMat.opacity = interactive ? 0.95 : 0.52;
        edgeMat.opacity = interactive ? 0.65 : 0.25;
      }
    });
    objs.scene.fog = arOverlay ? null : new THREE.Fog('#071019', 10, 26);
  }, [arOverlay]);

  // Rebuild glowing floor route arrows whenever path or target changes
  useEffect(() => {
    const objs = sceneObjectsRef.current;
    const routeGroup = objs.routeGroup;
    if (!routeGroup) return;

    // Clear old arrows
    while (routeGroup.children.length > 0) {
      const child = routeGroup.children[0];
      routeGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    objs.arrowMeshes = [];

    if (!path || path.length < 2) {
      if (objs.targetBeacon) objs.targetBeacon.visible = false;
      return;
    }

    // Build chevron arrow geometry lying flat on floor pointing toward -Z
    const chevronShape = new THREE.Shape();
    chevronShape.moveTo(0, 0.32);
    chevronShape.lineTo(0.32, -0.06);
    chevronShape.lineTo(0.17, -0.16);
    chevronShape.lineTo(0, 0.06);
    chevronShape.lineTo(-0.17, -0.16);
    chevronShape.lineTo(-0.32, -0.06);
    chevronShape.closePath();

    const arrowGeo = new THREE.ShapeGeometry(chevronShape);
    arrowGeo.rotateX(-Math.PI / 2);

    let globalIdx = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = NODES[path[i]];
      const b = NODES[path[i + 1]];
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      const yaw = yawBetweenPoints(a.x, a.z, b.x, b.z);
      const isPast = i < pathIndex;

      // Translucent floor ribbon connecting nodes
      const ribbonGeo = new THREE.PlaneGeometry(0.46, Math.max(segLen - 0.5, 0.2));
      ribbonGeo.rotateX(-Math.PI / 2);
      const ribbonMat = new THREE.MeshBasicMaterial({
        color: isPast ? 0x1e4050 : 0x06b6d4,
        transparent: true,
        opacity: isPast ? 0.16 : 0.22,
        depthWrite: false,
      });
      const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbon.position.set((a.x + b.x) / 2, 0.015, (a.z + b.z) / 2);
      ribbon.rotation.y = yaw;
      routeGroup.add(ribbon);

      // Glowing directional chevrons spaced every ~0.85m
      const steps = Math.max(2, Math.floor(segLen / 0.88));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const ax = a.x + dx * t;
        const az = a.z + dz * t;
        const mat = new THREE.MeshBasicMaterial({
          color: isPast ? 0x475569 : 0x22d3ee,
          transparent: true,
          opacity: isPast ? 0.18 : 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const arrow = new THREE.Mesh(arrowGeo.clone(), mat);
        arrow.position.set(ax, 0.032, az);
        arrow.rotation.y = yaw;
        arrow.userData = { seqIndex: globalIdx++, isPast };
        routeGroup.add(arrow);
        objs.arrowMeshes.push(arrow);
      }
    }

    // Highlight node discs along path
    const pathSet = new Set(path);
    const destId = path[path.length - 1];
    Object.entries(objs.nodeDiscs).forEach(([id, disc]) => {
      if (id === destId) {
        disc.material.color.setHex(0x10b981);
        disc.material.opacity = 0.85;
      } else if (id === currentNodeId) {
        disc.material.color.setHex(0xffffff);
        disc.material.opacity = 0.65;
      } else if (pathSet.has(id)) {
        disc.material.color.setHex(0x22d3ee);
        disc.material.opacity = 0.52;
      } else {
        disc.material.color.setHex(0x334155);
        disc.material.opacity = 0.28;
      }
    });

    // Place pulsing beacon above target node
    if (objs.targetBeacon) {
      const destNode = NODES[destId];
      if (destNode) {
        objs.targetBeacon.visible = true;
        objs.targetBeacon.position.set(destNode.x, 0.06, destNode.z);
      }
    }

    arrowGeo.dispose();
  }, [path, pathIndex, currentNodeId]);

  // Move subtle 3D glow pedestal onto the active target product
  useEffect(() => {
    const objs = sceneObjectsRef.current;
    if (!objs.productHighlightMesh) return;

    if (!targetProduct) {
      objs.productHighlightMesh.visible = false;
      return;
    }

    const t = getProductWorldTransform(targetProduct);
    if (!t) {
      objs.productHighlightMesh.visible = false;
      return;
    }

    objs.productHighlightMesh.visible = true;
    objs.productHighlightMesh.position.set(t.x, t.y, t.z);
    objs.productHighlightMesh.rotation.y = t.rotY;
    objs.productHighlightMesh.scale.set(
      targetProduct.boxSize.w + 0.10,
      targetProduct.boxSize.h + 0.10,
      targetProduct.boxSize.d + 0.10
    );
  }, [targetProduct]);

  // Main Three.js setup (runs once)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = stateRef.current.arOverlay ? null : new THREE.Fog('#071019', 10, 26);

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 60);
    camera.rotation.order = 'YXZ';

    // Lightweight lighting rig
    const ambient = new THREE.AmbientLight(0xdbeafe, 0.85);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.65);
    scene.add(hemi);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(4, 10, 6);
    scene.add(dirLight);

    const disposables = [];
    const registerTex = (t) => {
      disposables.push(t);
      return t;
    };

    // Floor plane with procedural grid tile
    const floorTex = registerTex(createFloorTileTexture());
    const floorGeo = new THREE.PlaneGeometry(16.4, 18.0);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshLambertMaterial({
      map: floorTex,
      transparent: stateRef.current.arOverlay,
      opacity: stateRef.current.arOverlay ? 0.18 : 1.0,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(-1.0, 0, 0.0);
    scene.add(floorMesh);

    // Subtle crisp spatial grid lines over floor
    const grid = new THREE.GridHelper(18, 18, 0x0891b2, 0x164e63);
    grid.position.set(-1.0, 0.006, 0.0);
    grid.material.transparent = true;
    grid.material.opacity = 0.25;
    scene.add(grid);

    // Virtual perimeter walls (hidden in AR mode so live camera shows real room)
    const wallGroup = new THREE.Group();
    const wallMat = new THREE.MeshLambertMaterial({
      color: 0x0b1623,
      side: THREE.DoubleSide,
    });
    const trimMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.22,
    });

    const addWall = (w, h, x, y, z, rotY = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
      m.position.set(x, y, z);
      m.rotation.y = rotY;
      wallGroup.add(m);

      // Clean LED baseboard strip
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.04), trimMat);
      strip.position.set(x, 0.06, z);
      strip.rotation.y = rotY;
      wallGroup.add(strip);
    };

    addWall(16.4, 4.2, -1.0, 2.1, -8.2, 0); // North back wall
    addWall(18.0, 4.2, -8.6, 2.1, 0.0, Math.PI / 2); // West wall
    addWall(18.0, 4.2, 6.6, 2.1, 0.0, -Math.PI / 2); // East wall
    addWall(16.4, 4.2, -1.0, 2.1, 8.6, Math.PI); // South entrance wall
    wallGroup.visible = !stateRef.current.arOverlay;
    scene.add(wallGroup);

    // Ceiling light rails (for architectural depth in virtual mode)
    const ceilingGroup = new THREE.Group();
    const railMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72 });
    [-4.2, 0.0, 4.2].forEach((rx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 13.5), railMat);
      rail.position.set(rx, 4.05, -0.5);
      ceilingGroup.add(rail);
    });
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    [-5.5, -1.5, 2.5, 6.5].forEach((bz) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.08, 0.12), beamMat);
      beam.position.set(-1.0, 4.14, bz);
      ceilingGroup.add(beam);
    });
    ceilingGroup.visible = !stateRef.current.arOverlay;
    scene.add(ceilingGroup);

    // Build all racks + shelves + wireframe edges + aisle signs
    const rackVisuals = [];
    RACKS.forEach((rack) => {
      const group = new THREE.Group();
      group.position.set(rack.x, 0, rack.z);

      const isZLength = rack.facing === '+x' || rack.facing === '-x';
      const boxW = isZLength ? rack.depth : rack.length;
      const boxD = isZLength ? rack.length : rack.depth;

      // Translucent rack volume
      const bodyGeo = new THREE.BoxGeometry(boxW, rack.height, boxD);
      const panelMat = new THREE.MeshLambertMaterial({
        color: rack.interactive ? 0x13263a : 0x0f1c2b,
        transparent: true,
        opacity: rack.interactive ? 0.86 : 0.42,
      });
      const bodyMesh = new THREE.Mesh(bodyGeo, panelMat);
      bodyMesh.position.y = rack.height / 2;
      group.add(bodyMesh);

      // Glowing wireframe outline
      const edgeGeo = new THREE.EdgesGeometry(bodyGeo);
      const edgeMat = new THREE.LineBasicMaterial({
        color: rack.accentColor,
        transparent: true,
        opacity: rack.interactive ? 0.65 : 0.25,
      });
      const edges = new THREE.LineSegments(edgeGeo, edgeMat);
      edges.position.y = rack.height / 2;
      group.add(edges);

      // Shelf decks
      const shelfMat = new THREE.MeshLambertMaterial({
        color: rack.interactive ? 0x26445c : 0x1c2d3f,
        transparent: true,
        opacity: rack.interactive ? 0.95 : 0.52,
      });
      rack.shelfHeights.forEach((sy) => {
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(boxW + 0.03, 0.045, boxD + 0.03),
          shelfMat
        );
        deck.position.y = sy;
        group.add(deck);
      });

      // Decorative filler product silhouettes on non-target shelves
      const fillerColors = [0x334155, 0x3b4d63, 0x2c4257, 0x475569];
      rack.shelfHeights.forEach((sy, lvl) => {
        if (!rack.interactive && lvl % 2 === 1) return;
        const count = rack.interactive ? 5 : 4;
        for (let f = 0; f < count; f++) {
          const offset = -rack.length * 0.38 + (f / (count - 1)) * (rack.length * 0.76);
          const fMat = new THREE.MeshLambertMaterial({
            color: fillerColors[(f + lvl) % fillerColors.length],
            transparent: true,
            opacity: rack.interactive ? 0.38 : 0.22,
          });
          const fMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.16), fMat);
          if (rack.facing === '+x') {
            fMesh.position.set(rack.depth / 2 - 0.16, sy + 0.135, offset);
            fMesh.rotation.y = Math.PI / 2;
          } else if (rack.facing === '-x') {
            fMesh.position.set(-rack.depth / 2 + 0.16, sy + 0.135, offset);
            fMesh.rotation.y = -Math.PI / 2;
          } else {
            fMesh.position.set(offset, sy + 0.135, rack.depth / 2 - 0.16);
          }
          group.add(fMesh);
        }
      });

      // Rack code placard mounted on top edge
      const codeTex = registerTex(createRackCodeTexture(rack.code, rack.accentColor));
      const codePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.68, 0.40),
        new THREE.MeshBasicMaterial({ map: codeTex, transparent: true, side: THREE.DoubleSide })
      );
      codePlane.position.y = rack.height + 0.26;
      if (rack.facing === '+x') codePlane.rotation.y = Math.PI / 2;
      else if (rack.facing === '-x') codePlane.rotation.y = -Math.PI / 2;
      group.add(codePlane);

      // Hanging overhead aisle sign for interactive racks
      if (rack.interactive) {
        const signTex = registerTex(
          createAisleSignTexture(rack.aisleLabel, rack.category, rack.accentColor)
        );
        const signPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(2.1, 0.66),
          new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.DoubleSide })
        );
        signPlane.position.y = rack.height + 0.78;
        if (rack.facing === '+x') signPlane.rotation.y = Math.PI / 2;
        group.add(signPlane);
      }

      scene.add(group);
      rackVisuals.push({ panelMat, edgeMat, shelfMat, interactive: rack.interactive });
    });

    // Build real labeled 3D product boxes for every catalog item + simulated stock cluster
    const productUnitBoxes = {};
    PRODUCTS.forEach((product) => {
      const t = getProductWorldTransform(product);
      if (!t) return;

      const labelTex = registerTex(createProductLabelTexture(product));
      const sideMat = new THREE.MeshLambertMaterial({ color: product.bandColor });
      const bodyMat = new THREE.MeshLambertMaterial({ color: product.color });
      const faceMat = new THREE.MeshLambertMaterial({ map: labelTex });
      const materials = [sideMat, sideMat, bodyMat, bodyMat, faceMat, bodyMat];

      const prodGeo = new THREE.BoxGeometry(
        product.boxSize.w,
        product.boxSize.h,
        product.boxSize.d
      );
      const prodMesh = new THREE.Mesh(prodGeo, materials);
      prodMesh.position.set(t.x, t.y, t.z);
      prodMesh.rotation.y = t.rotY;
      scene.add(prodMesh);

      // Add 2 flanking stock units behind/beside to sell the shelf stack & inventory check dots
      const unitCenters = [new THREE.Vector3(t.x, t.y, t.z)];
      const lateralDir = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.rotY);
      const depthDir = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.rotY);

      const offsets = [
        [-product.boxSize.w * 0.98, 0],
        [product.boxSize.w * 0.98, 0],
        [-product.boxSize.w * 0.45, product.boxSize.d * 0.9],
        [product.boxSize.w * 0.45, product.boxSize.d * 0.9],
      ];

      offsets.forEach(([lat, dep]) => {
        const clone = new THREE.Mesh(prodGeo, materials);
        const pos = new THREE.Vector3(t.x, t.y, t.z)
          .addScaledVector(lateralDir, lat)
          .addScaledVector(depthDir, dep);
        clone.position.copy(pos);
        clone.rotation.y = t.rotY;
        scene.add(clone);
        unitCenters.push(pos);
      });

      productUnitBoxes[product.id] = unitCenters;
    });

    // Subtle glowing wireframe around the selected target product in 3D space
    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const hlMat = new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.95,
    });
    const productHighlightMesh = new THREE.LineSegments(hlGeo, hlMat);
    productHighlightMesh.visible = false;
    scene.add(productHighlightMesh);

    // Waypoint discs on floor
    const nodeDiscs = {};
    const discGeo = new THREE.RingGeometry(0.24, 0.34, 24);
    discGeo.rotateX(-Math.PI / 2);
    Object.values(NODES).forEach((node) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x334155,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, mat);
      disc.position.set(node.x, 0.02, node.z);
      scene.add(disc);
      nodeDiscs[node.id] = disc;
    });

    // Pulsing target node beacon
    const beaconGeo = new THREE.RingGeometry(0.45, 0.56, 32);
    beaconGeo.rotateX(-Math.PI / 2);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const targetBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    targetBeacon.visible = false;
    scene.add(targetBeacon);

    const routeGroup = new THREE.Group();
    scene.add(routeGroup);

    sceneObjectsRef.current = {
      routeGroup,
      arrowMeshes: [],
      nodeDiscs,
      targetBeacon,
      rackVisuals,
      floorMesh,
      wallGroup,
      ceilingGroup,
      productHighlightMesh,
      productUnitBoxes,
      scene,
    };

    // Apply initial highlight if targetProduct already selected
    if (stateRef.current.targetProduct) {
      const t = getProductWorldTransform(stateRef.current.targetProduct);
      if (t) {
        productHighlightMesh.visible = true;
        productHighlightMesh.position.set(t.x, t.y, t.z);
        productHighlightMesh.rotation.y = t.rotY;
        productHighlightMesh.scale.set(
          stateRef.current.targetProduct.boxSize.w + 0.1,
          stateRef.current.targetProduct.boxSize.h + 0.1,
          stateRef.current.targetProduct.boxSize.d + 0.1
        );
      }
    }

    // Pointer / Touch Drag-to-Look handlers
    const dom = renderer.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';

    const onPointerDown = (e) => {
      if (stateRef.current.phase === 'welcome' || stateRef.current.phase === 'scan') return;
      rigRef.current.isDragging = true;
      rigRef.current.lastX = e.clientX;
      rigRef.current.lastY = e.clientY;
      dom.style.cursor = 'grabbing';
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
    };

    const onPointerMove = (e) => {
      if (!rigRef.current.isDragging) return;
      const dx = e.clientX - rigRef.current.lastX;
      const dy = e.clientY - rigRef.current.lastY;
      rigRef.current.lastX = e.clientX;
      rigRef.current.lastY = e.clientY;

      const sensitivity = 0.0052;
      rigRef.current.targetYaw += dx * sensitivity;
      rigRef.current.targetPitch = THREE.MathUtils.clamp(
        rigRef.current.targetPitch + dy * sensitivity,
        -0.58,
        0.58
      );
    };

    const onPointerUp = () => {
      rigRef.current.isDragging = false;
      dom.style.cursor = 'grab';
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);

    // Resize observer
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Reusable math temporaries for 3D->2D bounding box projection
    const tempVec = new THREE.Vector3();
    const cornerOffsets = [
      [-1, -1, -1],
      [1, -1, -1],
      [-1, 1, -1],
      [1, 1, -1],
      [-1, -1, 1],
      [1, -1, 1],
      [-1, 1, 1],
      [1, 1, 1],
    ];

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const rig = rigRef.current;
      const st = stateRef.current;

      // Subtle breathing drift on welcome / scan screens
      if (st.phase === 'welcome' || st.phase === 'scan') {
        rig.targetYaw = Math.sin(elapsed * 0.22) * 0.24;
        rig.targetPitch = -0.14 + Math.cos(elapsed * 0.16) * 0.03;
      }

      // Smooth Street-View camera lerp
      const ease = 0.085;
      rig.pos.lerp(rig.targetPos, ease);
      const dYaw = normalizeAngle(rig.targetYaw - rig.yaw);
      rig.yaw += dYaw * 0.11;
      rig.pitch += (rig.targetPitch - rig.pitch) * 0.11;

      camera.position.copy(rig.pos);
      camera.rotation.y = rig.yaw;
      camera.rotation.x = rig.pitch;

      // Animate glowing floor arrows wave pulse
      const arrows = sceneObjectsRef.current.arrowMeshes;
      for (let i = 0; i < arrows.length; i++) {
        const a = arrows[i];
        if (a.userData.isPast) continue;
        const wave = Math.sin(elapsed * 4.5 - a.userData.seqIndex * 0.85);
        a.material.opacity = 0.35 + (wave * 0.5 + 0.5) * 0.62;
      }

      // Animate pulsing target beacon
      const beacon = sceneObjectsRef.current.targetBeacon;
      if (beacon && beacon.visible) {
        const pulse = (elapsed * 0.9) % 1;
        const s = 0.85 + pulse * 0.75;
        beacon.scale.set(s, s, 1);
        beacon.material.opacity = (1 - pulse) * 0.85;
      }

      // Pulse target product wireframe slightly
      if (productHighlightMesh.visible) {
        hlMat.opacity = 0.55 + (Math.sin(elapsed * 5.0) * 0.5 + 0.5) * 0.45;
      }

      renderer.render(scene, camera);

      // Emit throttled heading for minimap cone (~15Hz)
      if (callbacksRef.current.onHeadingChange && elapsed - rig.lastHeadingEmit > 0.065) {
        rig.lastHeadingEmit = elapsed;
        callbacksRef.current.onHeadingChange(rig.yaw);
      }

      // Real-time 3D-to-2D projection of the target product slot bounding box
      if (callbacksRef.current.onTargetBoxUpdate && st.phase === 'arrived' && st.targetProduct) {
        const t = getProductWorldTransform(st.targetProduct);
        if (t) {
          const vw = container.clientWidth || window.innerWidth;
          const vh = container.clientHeight || window.innerHeight;
          const hw = st.targetProduct.boxSize.w * 0.62;
          const hh = st.targetProduct.boxSize.h * 0.68;
          const hd = st.targetProduct.boxSize.d * 0.68;

          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          let inFrontCount = 0;

          for (let c = 0; c < cornerOffsets.length; c++) {
            const [ox, oy, oz] = cornerOffsets[c];
            tempVec.set(ox * hw, oy * hh, oz * hd);
            tempVec.applyAxisAngle(THREE.Object3D.DEFAULT_UP, t.rotY);
            tempVec.x += t.x;
            tempVec.y += t.y;
            tempVec.z += t.z;
            tempVec.project(camera);

            if (tempVec.z < 1) inFrontCount++;
            const sx = (tempVec.x * 0.5 + 0.5) * vw;
            const sy = (-tempVec.y * 0.5 + 0.5) * vh;
            if (sx < minX) minX = sx;
            if (sx > maxX) maxX = sx;
            if (sy < minY) minY = sy;
            if (sy > maxY) maxY = sy;
          }

          const visible = inFrontCount >= 5 && maxX > 0 && minX < vw && maxY > 0 && minY < vh;
          callbacksRef.current.onTargetBoxUpdate({
            visible,
            left: Math.max(12, minX - 10),
            top: Math.max(64, minY - 10),
            width: Math.min(vw - 24, Math.max(84, maxX - minX + 20)),
            height: Math.min(vh - 140, Math.max(66, maxY - minY + 20)),
          });

          // Project individual unit centroids when inventory check mode is active
          if (callbacksRef.current.onInventoryBoxesUpdate && st.inventoryCheckActive) {
            const centers = sceneObjectsRef.current.productUnitBoxes[st.targetProduct.id] || [];
            const dots = centers
              .map((vec, idx) => {
                tempVec.copy(vec).project(camera);
                if (tempVec.z >= 1) return null;
                return {
                  id: idx,
                  x: (tempVec.x * 0.5 + 0.5) * vw,
                  y: (-tempVec.y * 0.5 + 0.5) * vh,
                };
              })
              .filter(Boolean);
            callbacksRef.current.onInventoryBoxesUpdate(dots);
          }
        }
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      disposables.forEach((d) => d.dispose && d.dispose());
      renderer.dispose();
    };
  }, []);

  return <div ref={containerRef} className="three-canvas-host" aria-label="3D virtual supermarket scene" />;
}
