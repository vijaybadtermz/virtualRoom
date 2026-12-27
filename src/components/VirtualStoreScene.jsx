import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  computeMapBounds,
  getNodeById,
  getStartNode,
  getProductWorldTransform,
  yawBetweenPoints,
  DEFAULT_BOX_SIZE,
} from '../storeData';
import {
  createAisleSignTexture,
  createProductLabelTexture,
  createFloorTileTexture,
} from '../utils/textures';

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Dynamic Three.js Spatial Room & House Renderer.
 * Rebuilds lightweight procedural 3D room zones, varied furniture models
 * (rack, fridge, table, counter, cupboard, desk, sofa, bed), waypoint discs,
 * glowing BFS floor arrows, and product slots whenever `mapData` changes.
 */
export default function VirtualStoreScene({
  mapData,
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

  const stateRef = useRef({
    mapData,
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
      mapData,
      phase,
      arOverlay,
      currentNodeId,
      path,
      pathIndex,
      targetProduct,
      inventoryCheckActive,
    };
  }, [mapData, phase, arOverlay, currentNodeId, path, pathIndex, targetProduct, inventoryCheckActive]);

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

  const rigRef = useRef({
    pos: new THREE.Vector3(0, 1.5, 5),
    targetPos: new THREE.Vector3(0, 1.5, 5),
    yaw: 0,
    targetYaw: 0,
    pitch: -0.05,
    targetPitch: -0.05,
    isDragging: false,
    lastX: 0,
    lastY: 0,
    lastHeadingEmit: 0,
  });

  const sceneRef = useRef({
    scene: null,
    worldGroup: null,
    routeGroup: null,
    arrowMeshes: [],
    nodeDiscs: {},
    targetBeacon: null,
    furnitureVisuals: [],
    floorMesh: null,
    productHighlightMesh: null,
    productUnitBoxes: {},
    worldDisposables: [],
  });

  // Update camera framing on phase / node / product / recenter changes
  useEffect(() => {
    const rig = rigRef.current;
    const node = getNodeById(mapData, currentNodeId) || getStartNode(mapData);
    const bounds = computeMapBounds(mapData);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerZ = (bounds.minZ + bounds.maxZ) / 2;
    const span = Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
    const eyeH = mapData?.eyeHeight || 1.5;

    if (phase === 'welcome' || phase === 'scan') {
      rig.targetPos.set(centerX + 0.5, Math.min(3.4, 2.0 + span * 0.12), bounds.maxZ + 0.4);
      rig.targetYaw = yawBetweenPoints(rig.targetPos.x, rig.targetPos.z, centerX, centerZ);
      rig.targetPitch = -0.22;
      return;
    }

    if (phase === 'arrived' && targetProduct) {
      const t = getProductWorldTransform(mapData, targetProduct);
      if (t) {
        const furn = t.furniture;
        let standX = t.x;
        let standZ = t.z;
        const standDist = furn ? 2.15 : 1.7;

        if (furn) {
          if (furn.facing === '+x') standX = furn.x + furn.depth / 2 + standDist;
          else if (furn.facing === '-x') standX = furn.x - furn.depth / 2 - standDist;
          else if (furn.facing === '+z') standZ = furn.z + furn.depth / 2 + standDist;
          else if (furn.facing === '-z') standZ = furn.z - furn.depth / 2 - standDist;
        } else {
          standZ = t.z + standDist;
        }

        const eyeY = Math.min(Math.max(t.y + 0.14, 1.1), 1.62);
        rig.targetPos.set(standX, eyeY, standZ);
        rig.targetYaw = yawBetweenPoints(standX, standZ, t.x, t.z);
        const horiz = Math.hypot(t.x - standX, t.z - standZ);
        rig.targetPitch = Math.atan2(t.y - eyeY, horiz);
        return;
      }
    }

    rig.targetPos.set(node.x, eyeH, node.z);
    if (path && pathIndex < path.length - 1) {
      const nextNode = getNodeById(mapData, path[pathIndex + 1]);
      rig.targetYaw = nextNode
        ? yawBetweenPoints(node.x, node.z, nextNode.x, nextNode.z)
        : node.defaultYaw || 0;
    } else if (targetProduct) {
      const t = getProductWorldTransform(mapData, targetProduct);
      rig.targetYaw = t ? yawBetweenPoints(node.x, node.z, t.x, t.z) : node.defaultYaw || 0;
    } else {
      rig.targetYaw = node.defaultYaw || 0;
    }
    rig.targetPitch = -0.06;
  }, [mapData, phase, currentNodeId, path, pathIndex, targetProduct, recenterToken]);

  // Toggle AR overlay transparency
  useEffect(() => {
    const sr = sceneRef.current;
    if (!sr.scene) return;

    if (sr.floorMesh) {
      sr.floorMesh.material.transparent = arOverlay;
      sr.floorMesh.material.opacity = arOverlay ? 0.16 : 1.0;
    }
    sr.furnitureVisuals.forEach(({ bodyMat, edgeMat }) => {
      bodyMat.opacity = arOverlay ? 0.22 : 0.88;
      edgeMat.opacity = arOverlay ? 0.92 : 0.6;
    });
    sr.scene.fog = arOverlay ? null : new THREE.Fog('#071019', 12, 32);
  }, [arOverlay, mapData]);

  // Rebuild dynamic 3D world geometry whenever `mapData` changes
  useEffect(() => {
    const sr = sceneRef.current;
    if (!sr.scene || !sr.worldGroup) return;

    const worldGroup = sr.worldGroup;
    while (worldGroup.children.length > 0) {
      worldGroup.remove(worldGroup.children[0]);
    }
    sr.worldDisposables.forEach((d) => d.dispose && d.dispose());
    sr.worldDisposables = [];
    sr.furnitureVisuals = [];
    sr.nodeDiscs = {};
    sr.productUnitBoxes = {};

    const track = (obj) => {
      sr.worldDisposables.push(obj);
      return obj;
    };

    const bounds = computeMapBounds(mapData);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerZ = (bounds.minZ + bounds.maxZ) / 2;
    const spanX = Math.max(12, bounds.maxX - bounds.minX + 4);
    const spanZ = Math.max(12, bounds.maxZ - bounds.minZ + 4);

    // Floor plane
    const floorTex = track(createFloorTileTexture());
    floorTex.repeat.set(Math.round(spanX), Math.round(spanZ));
    const floorGeo = track(new THREE.PlaneGeometry(spanX, spanZ));
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = track(
      new THREE.MeshLambertMaterial({
        map: floorTex,
        transparent: stateRef.current.arOverlay,
        opacity: stateRef.current.arOverlay ? 0.16 : 1.0,
      })
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(centerX, 0, centerZ);
    worldGroup.add(floorMesh);
    sr.floorMesh = floorMesh;

    // Room zone floor plates + translucent perimeter curb + room label sign
    (mapData?.rooms || []).forEach((room) => {
      const rColor = new THREE.Color(room.color || '#22d3ee');
      const zoneGeo = track(new THREE.PlaneGeometry(room.width, room.depth));
      zoneGeo.rotateX(-Math.PI / 2);
      const zoneMat = track(
        new THREE.MeshBasicMaterial({
          color: rColor,
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
        })
      );
      const zoneMesh = new THREE.Mesh(zoneGeo, zoneMat);
      zoneMesh.position.set(room.x, 0.01, room.z);
      worldGroup.add(zoneMesh);

      // Clean low architectural border outline
      const curbGeo = track(new THREE.EdgesGeometry(new THREE.BoxGeometry(room.width, 0.18, room.depth)));
      const curbMat = track(
        new THREE.LineBasicMaterial({ color: rColor, transparent: true, opacity: 0.42 })
      );
      const curb = new THREE.LineSegments(curbGeo, curbMat);
      curb.position.set(room.x, 0.09, room.z);
      worldGroup.add(curb);

      // Floating room label plaque
      const tex = track(createAisleSignTexture(room.name.toUpperCase(), `${room.width.toFixed(1)}×${room.depth.toFixed(1)}m`, room.color || '#22d3ee'));
      const sign = new THREE.Mesh(
        track(new THREE.PlaneGeometry(1.75, 0.52)),
        track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }))
      );
      sign.position.set(room.x, 2.75, room.z);
      worldGroup.add(sign);
    });

    // Build custom furniture / racks
    (mapData?.furniture || []).forEach((furn) => {
      const group = new THREE.Group();
      group.position.set(furn.x, 0, furn.z);

      const isZLen = furn.facing === '+x' || furn.facing === '-x';
      const boxW = isZLen ? furn.depth : furn.length;
      const boxD = isZLen ? furn.length : furn.depth;
      const accent = furn.accentColor || '#22d3ee';

      const bodyGeo = track(new THREE.BoxGeometry(boxW, furn.height, boxD));
      const bodyColor =
        furn.kind === 'fridge'
          ? 0x1e3a4c
          : furn.kind === 'sofa'
          ? 0x263242
          : furn.kind === 'bed'
          ? 0x243447
          : furn.kind === 'table' || furn.kind === 'desk'
          ? 0x2a2f3a
          : 0x13263a;

      const bodyMat = track(
        new THREE.MeshLambertMaterial({
          color: bodyColor,
          transparent: true,
          opacity: stateRef.current.arOverlay ? 0.22 : 0.88,
        })
      );
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = furn.height / 2;
      group.add(body);

      const edgeGeo = track(new THREE.EdgesGeometry(bodyGeo));
      const edgeMat = track(
        new THREE.LineBasicMaterial({
          color: accent,
          transparent: true,
          opacity: stateRef.current.arOverlay ? 0.92 : 0.6,
        })
      );
      const edges = new THREE.LineSegments(edgeGeo, edgeMat);
      edges.position.y = furn.height / 2;
      group.add(edges);

      // Add shelf deck ledges for racks/cupboards/fridges
      if ((furn.shelfHeights || []).length > 1) {
        const shelfMat = track(
          new THREE.MeshLambertMaterial({ color: 0x334e68, transparent: true, opacity: 0.72 })
        );
        furn.shelfHeights.forEach((sy) => {
          const deck = new THREE.Mesh(
            track(new THREE.BoxGeometry(boxW + 0.04, 0.04, boxD + 0.04)),
            shelfMat
          );
          deck.position.y = sy;
          group.add(deck);
        });
      }

      // Label sign above furniture
      const labelTex = track(
        createAisleSignTexture(furn.label.toUpperCase(), furn.kind.toUpperCase(), accent)
      );
      const signPlane = new THREE.Mesh(
        track(new THREE.PlaneGeometry(1.35, 0.42)),
        track(new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, side: THREE.DoubleSide }))
      );
      signPlane.position.y = furn.height + 0.34;
      if (furn.facing === '+x') signPlane.rotation.y = Math.PI / 2;
      else if (furn.facing === '-x') signPlane.rotation.y = -Math.PI / 2;
      group.add(signPlane);

      worldGroup.add(group);
      sr.furnitureVisuals.push({ bodyMat, edgeMat });
    });

    // Build product boxes + simulated stock cluster for inventory check dots
    (mapData?.products || []).forEach((product) => {
      const t = getProductWorldTransform(mapData, product);
      if (!t) return;
      const box = product.boxSize || DEFAULT_BOX_SIZE;

      const labelTex = track(createProductLabelTexture(product));
      const sideMat = track(new THREE.MeshLambertMaterial({ color: product.bandColor || '#0e7490' }));
      const bodyMat = track(new THREE.MeshLambertMaterial({ color: product.color || '#f1f5f9' }));
      const faceMat = track(new THREE.MeshLambertMaterial({ map: labelTex }));
      const materials = [sideMat, sideMat, bodyMat, bodyMat, faceMat, bodyMat];

      const prodGeo = track(new THREE.BoxGeometry(box.w, box.h, box.d));
      const mesh = new THREE.Mesh(prodGeo, materials);
      mesh.position.set(t.x, t.y, t.z);
      mesh.rotation.y = t.rotY;
      worldGroup.add(mesh);

      const unitCenters = [new THREE.Vector3(t.x, t.y, t.z)];
      const lateralDir = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.rotY);
      [[-box.w * 0.95], [box.w * 0.95]].forEach(([lat]) => {
        const clone = new THREE.Mesh(prodGeo, materials);
        const pos = new THREE.Vector3(t.x, t.y, t.z).addScaledVector(lateralDir, lat);
        clone.position.copy(pos);
        clone.rotation.y = t.rotY;
        worldGroup.add(clone);
        unitCenters.push(pos);
      });

      sr.productUnitBoxes[product.id] = unitCenters;
    });

    // Waypoint discs
    const discGeo = track(new THREE.RingGeometry(0.22, 0.32, 24));
    discGeo.rotateX(-Math.PI / 2);
    (mapData?.nodes || []).forEach((node) => {
      const mat = track(
        new THREE.MeshBasicMaterial({
          color: node.isStart ? 0x10b981 : 0x475569,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const disc = new THREE.Mesh(discGeo, mat);
      disc.position.set(node.x, 0.025, node.z);
      worldGroup.add(disc);
      sr.nodeDiscs[node.id] = disc;
    });
  }, [mapData]);

  // Rebuild glowing floor route arrows whenever path or currentNode changes
  useEffect(() => {
    const sr = sceneRef.current;
    const routeGroup = sr.routeGroup;
    if (!routeGroup) return;

    while (routeGroup.children.length > 0) {
      const child = routeGroup.children[0];
      routeGroup.remove(child);
      child.geometry?.dispose?.();
      child.material?.dispose?.();
    }
    sr.arrowMeshes = [];

    if (!path || path.length < 2) {
      if (sr.targetBeacon) sr.targetBeacon.visible = false;
      return;
    }

    const chevronShape = new THREE.Shape();
    chevronShape.moveTo(0, 0.28);
    chevronShape.lineTo(0.28, -0.05);
    chevronShape.lineTo(0.15, -0.14);
    chevronShape.lineTo(0, 0.06);
    chevronShape.lineTo(-0.15, -0.14);
    chevronShape.lineTo(-0.28, -0.05);
    chevronShape.closePath();

    const arrowGeo = new THREE.ShapeGeometry(chevronShape);
    arrowGeo.rotateX(-Math.PI / 2);

    let seq = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = getNodeById(mapData, path[i]);
      const b = getNodeById(mapData, path[i + 1]);
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      const yaw = yawBetweenPoints(a.x, a.z, b.x, b.z);
      const isPast = i < pathIndex;

      const ribbonGeo = new THREE.PlaneGeometry(0.4, Math.max(segLen - 0.4, 0.2));
      ribbonGeo.rotateX(-Math.PI / 2);
      const ribbonMat = new THREE.MeshBasicMaterial({
        color: isPast ? 0x1e4050 : 0x06b6d4,
        transparent: true,
        opacity: isPast ? 0.14 : 0.24,
        depthWrite: false,
      });
      const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
      ribbon.position.set((a.x + b.x) / 2, 0.018, (a.z + b.z) / 2);
      ribbon.rotation.y = yaw;
      routeGroup.add(ribbon);

      const steps = Math.max(2, Math.floor(segLen / 0.85));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const mat = new THREE.MeshBasicMaterial({
          color: isPast ? 0x475569 : 0x22d3ee,
          transparent: true,
          opacity: isPast ? 0.18 : 0.88,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const arrow = new THREE.Mesh(arrowGeo.clone(), mat);
        arrow.position.set(a.x + dx * t, 0.036, a.z + dz * t);
        arrow.rotation.y = yaw;
        arrow.userData = { seqIndex: seq++, isPast };
        routeGroup.add(arrow);
        sr.arrowMeshes.push(arrow);
      }
    }

    const pathSet = new Set(path);
    const destId = path[path.length - 1];
    Object.entries(sr.nodeDiscs).forEach(([id, disc]) => {
      if (id === destId) {
        disc.material.color.setHex(0x10b981);
        disc.material.opacity = 0.88;
      } else if (id === currentNodeId) {
        disc.material.color.setHex(0xffffff);
        disc.material.opacity = 0.72;
      } else if (pathSet.has(id)) {
        disc.material.color.setHex(0x22d3ee);
        disc.material.opacity = 0.56;
      } else {
        disc.material.color.setHex(0x475569);
        disc.material.opacity = 0.3;
      }
    });

    const destNode = getNodeById(mapData, destId);
    if (sr.targetBeacon && destNode) {
      sr.targetBeacon.visible = true;
      sr.targetBeacon.position.set(destNode.x, 0.06, destNode.z);
    }

    arrowGeo.dispose();
  }, [mapData, path, pathIndex, currentNodeId]);

  // Move 3D highlight wireframe to selected product
  useEffect(() => {
    const hl = sceneRef.current.productHighlightMesh;
    if (!hl) return;
    if (!targetProduct) {
      hl.visible = false;
      return;
    }
    const t = getProductWorldTransform(mapData, targetProduct);
    if (!t) {
      hl.visible = false;
      return;
    }
    const box = targetProduct.boxSize || DEFAULT_BOX_SIZE;
    hl.visible = true;
    hl.position.set(t.x, t.y, t.z);
    hl.rotation.y = t.rotY;
    hl.scale.set(box.w + 0.1, box.h + 0.1, box.d + 0.1);
  }, [mapData, targetProduct]);

  // One-time WebGL renderer bootstrap
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#071019', 12, 32);

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 65);
    camera.rotation.order = 'YXZ';

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.9));
    scene.add(new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.65));
    const dir = new THREE.DirectionalLight(0xffffff, 0.85);
    dir.position.set(6, 12, 8);
    scene.add(dir);

    const worldGroup = new THREE.Group();
    const routeGroup = new THREE.Group();
    scene.add(worldGroup);
    scene.add(routeGroup);

    const beaconGeo = new THREE.RingGeometry(0.4, 0.52, 32);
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

    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const hlMat = new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.95 });
    const productHighlightMesh = new THREE.LineSegments(hlGeo, hlMat);
    productHighlightMesh.visible = false;
    scene.add(productHighlightMesh);

    sceneRef.current = {
      scene,
      worldGroup,
      routeGroup,
      arrowMeshes: [],
      nodeDiscs: {},
      targetBeacon,
      furnitureVisuals: [],
      floorMesh: null,
      productHighlightMesh,
      productUnitBoxes: {},
      worldDisposables: [],
    };

    // Drag-to-look handlers
    const dom = renderer.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';

    const onDown = (e) => {
      if (stateRef.current.phase === 'welcome' || stateRef.current.phase === 'scan') return;
      rigRef.current.isDragging = true;
      rigRef.current.lastX = e.clientX;
      rigRef.current.lastY = e.clientY;
      dom.style.cursor = 'grabbing';
    };
    const onMove = (e) => {
      if (!rigRef.current.isDragging) return;
      const dx = e.clientX - rigRef.current.lastX;
      const dy = e.clientY - rigRef.current.lastY;
      rigRef.current.lastX = e.clientX;
      rigRef.current.lastY = e.clientY;
      rigRef.current.targetYaw += dx * 0.0052;
      rigRef.current.targetPitch = THREE.MathUtils.clamp(
        rigRef.current.targetPitch + dy * 0.0052,
        -0.58,
        0.58
      );
    };
    const onUp = () => {
      rigRef.current.isDragging = false;
      dom.style.cursor = 'grab';
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const tempVec = new THREE.Vector3();
    const cornerOffsets = [
      [-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1],
    ];

    let raf = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const rig = rigRef.current;
      const st = stateRef.current;

      if (st.phase === 'welcome' || st.phase === 'scan') {
        rig.targetYaw += Math.sin(elapsed * 0.25) * 0.0005;
      }

      rig.pos.lerp(rig.targetPos, 0.085);
      rig.yaw += normalizeAngle(rig.targetYaw - rig.yaw) * 0.11;
      rig.pitch += (rig.targetPitch - rig.pitch) * 0.11;

      camera.position.copy(rig.pos);
      camera.rotation.y = rig.yaw;
      camera.rotation.x = rig.pitch;

      const arrows = sceneRef.current.arrowMeshes;
      for (let i = 0; i < arrows.length; i++) {
        const a = arrows[i];
        if (a.userData.isPast) continue;
        const wave = Math.sin(elapsed * 4.5 - a.userData.seqIndex * 0.85);
        a.material.opacity = 0.35 + (wave * 0.5 + 0.5) * 0.62;
      }

      if (targetBeacon.visible) {
        const pulse = (elapsed * 0.9) % 1;
        const s = 0.85 + pulse * 0.72;
        targetBeacon.scale.set(s, s, 1);
        targetBeacon.material.opacity = (1 - pulse) * 0.85;
      }

      if (productHighlightMesh.visible) {
        hlMat.opacity = 0.55 + (Math.sin(elapsed * 5) * 0.5 + 0.5) * 0.45;
      }

      renderer.render(scene, camera);

      if (callbacksRef.current.onHeadingChange && elapsed - rig.lastHeadingEmit > 0.07) {
        rig.lastHeadingEmit = elapsed;
        callbacksRef.current.onHeadingChange(rig.yaw);
      }

      if (callbacksRef.current.onTargetBoxUpdate && st.phase === 'arrived' && st.targetProduct) {
        const t = getProductWorldTransform(st.mapData, st.targetProduct);
        if (t) {
          const vw = container.clientWidth || window.innerWidth;
          const vh = container.clientHeight || window.innerHeight;
          const box = st.targetProduct.boxSize || DEFAULT_BOX_SIZE;
          const hw = box.w * 0.65;
          const hh = box.h * 0.72;
          const hd = box.d * 0.72;

          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, inFront = 0;
          for (let c = 0; c < cornerOffsets.length; c++) {
            const [ox, oy, oz] = cornerOffsets[c];
            tempVec.set(ox * hw, oy * hh, oz * hd);
            tempVec.applyAxisAngle(THREE.Object3D.DEFAULT_UP, t.rotY);
            tempVec.x += t.x;
            tempVec.y += t.y;
            tempVec.z += t.z;
            tempVec.project(camera);
            if (tempVec.z < 1) inFront++;
            const sx = (tempVec.x * 0.5 + 0.5) * vw;
            const sy = (-tempVec.y * 0.5 + 0.5) * vh;
            if (sx < minX) minX = sx;
            if (sx > maxX) maxX = sx;
            if (sy < minY) minY = sy;
            if (sy > maxY) maxY = sy;
          }

          callbacksRef.current.onTargetBoxUpdate({
            visible: inFront >= 5 && maxX > 0 && minX < vw && maxY > 0 && minY < vh,
            left: Math.max(12, minX - 10),
            top: Math.max(68, minY - 10),
            width: Math.min(vw - 24, Math.max(84, maxX - minX + 20)),
            height: Math.min(vh - 150, Math.max(66, maxY - minY + 20)),
          });

          if (callbacksRef.current.onInventoryBoxesUpdate && st.inventoryCheckActive) {
            const centers = sceneRef.current.productUnitBoxes[st.targetProduct.id] || [];
            callbacksRef.current.onInventoryBoxesUpdate(
              centers
                .map((v, idx) => {
                  tempVec.copy(v).project(camera);
                  if (tempVec.z >= 1) return null;
                  return { id: idx, x: (tempVec.x * 0.5 + 0.5) * vw, y: (-tempVec.y * 0.5 + 0.5) * vh };
                })
                .filter(Boolean)
            );
          }
        }
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      sceneRef.current.worldDisposables.forEach((d) => d.dispose && d.dispose());
      renderer.dispose();
    };
  }, []);

  return <div ref={containerRef} className="three-canvas-host" aria-label="3D spatial room scene" />;
}
