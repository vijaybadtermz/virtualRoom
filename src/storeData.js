/**
 * HyperVision Store Nav Demo — Single-source Store Data & BFS Router
 *
 * Coordinate system (1 unit = 1 meter, Y is up):
 *   - Store floor spans X: [-8.5, 6.5], Z: [-8.0, 8.2]
 *   - North is -Z, South is +Z, West is -X, East is +X
 *   - yaw = 0 faces North (-Z), yaw = +PI/2 faces West (-X), yaw = -PI/2 faces East (+X)
 *
 * Swap PRODUCTS, RACKS, NODES, and EDGES here to adapt this demo to any store layout.
 */

export const STORE_META = {
  name: 'HyperVision Mart',
  branch: 'Indiranagar Flagship · Floor 1',
  bounds: {
    minX: -8.2,
    maxX: 6.2,
    minZ: -8.0,
    maxZ: 8.2,
  },
  eyeHeight: 1.52,
};

/**
 * Connected waypoint graph for Street-View-style navigation.
 * Entrance -> Main Aisle -> Aisle 1 (Soaps / Rack 1A) -> Aisle 2 (Biscuits / Rack 2B) -> Aisle 3 (Groceries / Rack 3A)
 */
export const NODES = {
  entrance: {
    id: 'entrance',
    label: 'Entrance',
    shortLabel: 'Entrance',
    zone: 'Welcome Gate',
    x: 0.0,
    z: 6.2,
    defaultYaw: 0, // look North down Main Aisle
    targetRackId: null,
  },
  main_aisle: {
    id: 'main_aisle',
    label: 'Main Aisle',
    shortLabel: 'Main Aisle',
    zone: 'Central Atrium',
    x: 0.0,
    z: 2.2,
    defaultYaw: Math.PI / 2, // look West toward Aisle 1
    targetRackId: null,
  },
  aisle_1: {
    id: 'aisle_1',
    label: 'Aisle 1 (Soaps · Rack 1A)',
    shortLabel: 'Aisle 1',
    zone: 'Personal Care',
    x: -4.2,
    z: 2.2,
    defaultYaw: Math.PI / 2, // face West toward Rack 1A
    targetRackId: 'rack_1a',
  },
  aisle_2: {
    id: 'aisle_2',
    label: 'Aisle 2 (Biscuits · Rack 2B)',
    shortLabel: 'Aisle 2',
    zone: 'Snacks & Bakery',
    x: -4.2,
    z: -3.0,
    defaultYaw: Math.PI / 2, // face West toward Rack 2B
    targetRackId: 'rack_2b',
  },
  aisle_3: {
    id: 'aisle_3',
    label: 'Aisle 3 (Groceries · Rack 3A)',
    shortLabel: 'Aisle 3',
    zone: 'Pantry Staples',
    x: 1.4,
    z: -3.0,
    defaultYaw: 0, // face North toward Rack 3A
    targetRackId: 'rack_3a',
  },
};

/**
 * Undirected edges connecting adjacent navigable waypoints.
 */
export const EDGES = [
  ['entrance', 'main_aisle'],
  ['main_aisle', 'aisle_1'],
  ['aisle_1', 'aisle_2'],
  ['aisle_2', 'aisle_3'],
];

/**
 * Physical shelf racks in the virtual room.
 * `facing`: direction the open product side faces ('+x' | '-x' | '+z' | '-z')
 * `shelfHeights`: local Y height (in meters) of each shelf deck surface (1-indexed in product.shelfNum)
 */
export const RACKS = [
  {
    id: 'rack_1a',
    code: '1A',
    aisleLabel: 'AISLE 1',
    category: 'Soaps & Bath',
    nodeId: 'aisle_1',
    x: -6.5,
    z: 2.2,
    length: 4.2,
    depth: 0.78,
    height: 2.35,
    facing: '+x', // faces East into Aisle 1
    accentColor: '#22d3ee',
    shelfHeights: [0.35, 0.88, 1.40, 1.90],
    interactive: true,
  },
  {
    id: 'rack_2b',
    code: '2B',
    aisleLabel: 'AISLE 2',
    category: 'Biscuits & Cookies',
    nodeId: 'aisle_2',
    x: -6.5,
    z: -3.0,
    length: 4.2,
    depth: 0.78,
    height: 2.35,
    facing: '+x', // faces East into Aisle 2
    accentColor: '#38bdf8',
    shelfHeights: [0.35, 0.88, 1.40, 1.90],
    interactive: true,
  },
  {
    id: 'rack_3a',
    code: '3A',
    aisleLabel: 'AISLE 3',
    category: 'Groceries & Staples',
    nodeId: 'aisle_3',
    x: 1.4,
    z: -5.8,
    length: 4.8,
    depth: 0.82,
    height: 2.40,
    facing: '+z', // faces South into Aisle 3
    accentColor: '#34d399',
    shelfHeights: [0.35, 0.88, 1.40, 1.90],
    interactive: true,
  },
  // Decorative ambient racks to make the virtual supermarket feel complete on 360° look
  {
    id: 'rack_promo',
    code: 'END',
    aisleLabel: 'PROMO',
    category: 'Seasonal Offers',
    nodeId: null,
    x: 0.0,
    z: -0.4,
    length: 2.8,
    depth: 0.9,
    height: 1.45,
    facing: '+z',
    accentColor: '#64748b',
    shelfHeights: [0.35, 0.88],
    interactive: false,
  },
  {
    id: 'rack_east_1',
    code: '4A',
    aisleLabel: 'BEVERAGES',
    category: 'Cold Drinks & Juices',
    nodeId: null,
    x: 4.4,
    z: 2.2,
    length: 4.2,
    depth: 0.78,
    height: 2.35,
    facing: '-x',
    accentColor: '#64748b',
    shelfHeights: [0.35, 0.88, 1.40, 1.90],
    interactive: false,
  },
  {
    id: 'rack_east_2',
    code: '4B',
    aisleLabel: 'DAIRY',
    category: 'Fresh & Chilled',
    nodeId: null,
    x: 4.4,
    z: -2.8,
    length: 3.6,
    depth: 0.78,
    height: 2.35,
    facing: '-x',
    accentColor: '#64748b',
    shelfHeights: [0.35, 0.88, 1.40, 1.90],
    interactive: false,
  },
];

/**
 * Supermarket product catalog mapped to exact aisle / rack / shelf / slot positions.
 * `slotOffset`: lateral offset along rack length (-1.4m to +1.4m)
 * `shelfLevel`: 0-based index into rack.shelfHeights
 */
export const PRODUCTS = [
  {
    id: 'vcare-goat-milk-soap',
    name: 'VCare Goat Milk Soap',
    brand: 'VCare',
    category: 'Personal Care · Soaps',
    aisle: 'Aisle 1',
    rack: 'Rack 1A',
    rackId: 'rack_1a',
    shelf: 'Shelf 3 (Eye Level)',
    shelfLevel: 2,
    slot: 'Slot B2',
    slotOffset: -1.1,
    nodeId: 'aisle_1',
    price: 85,
    unit: '100g Bar',
    stock: 10,
    visionPredicted: 10,
    sku: 'HV-SP-104',
    color: '#e6f4f1',
    bandColor: '#0e7490',
    boxSize: { w: 0.34, h: 0.24, d: 0.16 },
  },
  {
    id: 'nalangu-maavu-soap',
    name: 'Nalangu Maavu Soap',
    brand: 'Herbal Roots',
    category: 'Personal Care · Soaps',
    aisle: 'Aisle 1',
    rack: 'Rack 1A',
    rackId: 'rack_1a',
    shelf: 'Shelf 2 (Mid)',
    shelfLevel: 1,
    slot: 'Slot B3',
    slotOffset: 0.0,
    nodeId: 'aisle_1',
    price: 92,
    unit: '125g Bar',
    stock: 14,
    visionPredicted: 14,
    sku: 'HV-SP-118',
    color: '#f5ead6',
    bandColor: '#b45309',
    boxSize: { w: 0.34, h: 0.24, d: 0.16 },
  },
  {
    id: 'himalaya-neem-soap',
    name: 'Himalaya Neem Soap',
    brand: 'Himalaya',
    category: 'Personal Care · Soaps',
    aisle: 'Aisle 1',
    rack: 'Rack 1A',
    rackId: 'rack_1a',
    shelf: 'Shelf 3 (Eye Level)',
    shelfLevel: 2,
    slot: 'Slot B4',
    slotOffset: 1.15,
    nodeId: 'aisle_1',
    price: 48,
    unit: '125g Pack',
    stock: 18,
    visionPredicted: 17,
    sku: 'HV-SP-129',
    color: '#dcfce7',
    bandColor: '#15803d',
    boxSize: { w: 0.34, h: 0.24, d: 0.16 },
  },
  {
    id: 'unibic-choco-cookies',
    name: 'UNIBIC Choco Cookies',
    brand: 'UNIBIC',
    category: 'Snacks · Biscuits',
    aisle: 'Aisle 2',
    rack: 'Rack 2B',
    rackId: 'rack_2b',
    shelf: 'Shelf 3 (Eye Level)',
    shelfLevel: 2,
    slot: 'Slot C1',
    slotOffset: -0.95,
    nodeId: 'aisle_2',
    price: 60,
    unit: '150g Pack',
    stock: 12,
    visionPredicted: 11,
    sku: 'HV-BK-201',
    color: '#451a03',
    bandColor: '#d97706',
    boxSize: { w: 0.44, h: 0.28, d: 0.22 },
  },
  {
    id: 'tata-salt-1kg',
    name: 'Tata Salt 1kg',
    brand: 'Tata',
    category: 'Groceries · Staples',
    aisle: 'Aisle 3',
    rack: 'Rack 3A',
    rackId: 'rack_3a',
    shelf: 'Shelf 2 (Mid)',
    shelfLevel: 1,
    slot: 'Slot D2',
    slotOffset: -0.9,
    nodeId: 'aisle_3',
    price: 28,
    unit: '1kg Pouch',
    stock: 24,
    visionPredicted: 23,
    sku: 'HV-GR-305',
    color: '#f8fafc',
    bandColor: '#0284c7',
    boxSize: { w: 0.36, h: 0.38, d: 0.20 },
  },
  {
    id: 'aashirvaad-atta-5kg',
    name: 'Aashirvaad Atta 5kg',
    brand: 'Aashirvaad',
    category: 'Groceries · Staples',
    aisle: 'Aisle 3',
    rack: 'Rack 3A',
    rackId: 'rack_3a',
    shelf: 'Shelf 1 (Lower)',
    shelfLevel: 0,
    slot: 'Slot D4',
    slotOffset: 1.0,
    nodeId: 'aisle_3',
    price: 265,
    unit: '5kg Bag',
    stock: 8,
    visionPredicted: 8,
    sku: 'HV-GR-312',
    color: '#fef3c7',
    bandColor: '#c2410c',
    boxSize: { w: 0.48, h: 0.44, d: 0.26 },
  },
];

/**
 * Compute world-space center and orientation for a product slot on its rack.
 * Used identically by the Three.js product mesh builder and the 2D bounding-box projector.
 */
export function getProductWorldTransform(product) {
  const rack = RACKS.find((r) => r.id === product.rackId);
  if (!rack) return null;

  const deckY = rack.shelfHeights[product.shelfLevel] ?? rack.shelfHeights[1];
  const centerY = deckY + product.boxSize.h / 2 + 0.025;
  const frontOffset = rack.depth / 2 - product.boxSize.d / 2 - 0.05;

  let x = rack.x;
  let z = rack.z;
  let rotY = 0;

  if (rack.facing === '+x') {
    x = rack.x + frontOffset;
    z = rack.z + product.slotOffset;
    rotY = Math.PI / 2;
  } else if (rack.facing === '-x') {
    x = rack.x - frontOffset;
    z = rack.z - product.slotOffset;
    rotY = -Math.PI / 2;
  } else if (rack.facing === '+z') {
    x = rack.x + product.slotOffset;
    z = rack.z + frontOffset;
    rotY = 0;
  } else if (rack.facing === '-z') {
    x = rack.x - product.slotOffset;
    z = rack.z - frontOffset;
    rotY = Math.PI;
  }

  return { x, y: centerY, z, rotY, rack };
}

/**
 * Build an adjacency list from EDGES.
 */
export function buildAdjacency() {
  const adj = {};
  Object.keys(NODES).forEach((id) => {
    adj[id] = [];
  });
  EDGES.forEach(([a, b]) => {
    if (adj[a] && adj[b]) {
      adj[a].push(b);
      adj[b].push(a);
    }
  });
  return adj;
}

/**
 * Shortest-path Breadth-First Search (BFS) between two waypoint IDs.
 * Returns an ordered array of node IDs [startId, ..., endId].
 */
export function findShortestPath(startId, endId) {
  if (!startId || !endId) return [];
  if (startId === endId) return [startId];

  const adj = buildAdjacency();
  const queue = [[startId]];
  const visited = new Set([startId]);

  while (queue.length > 0) {
    const path = queue.shift();
    const current = path[path.length - 1];

    for (const neighbor of adj[current] || []) {
      if (visited.has(neighbor)) continue;
      const nextPath = [...path, neighbor];
      if (neighbor === endId) return nextPath;
      visited.add(neighbor);
      queue.push(nextPath);
    }
  }

  return [startId];
}

/**
 * Euclidean distance in meters between two nodes.
 */
export function distanceBetween(aId, bId) {
  const a = NODES[aId];
  const b = NODES[bId];
  if (!a || !b) return 0;
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/**
 * Remaining route distance in meters starting from `pathIndex`.
 */
export function remainingDistance(path, pathIndex) {
  let total = 0;
  for (let i = pathIndex; i < path.length - 1; i++) {
    total += distanceBetween(path[i], path[i + 1]);
  }
  return total;
}

/**
 * Compute camera yaw angle (Three.js right-handed Y-up, 0 = -Z) pointing from (x1,z1) to (x2,z2).
 */
export function yawBetweenPoints(x1, z1, x2, z2) {
  return Math.atan2(-(x2 - x1), -(z2 - z1));
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Human-readable relative turn instruction for the step-by-step banner.
 * e.g. "Ahead 4.0m → Turn Left to Rack 1A"
 */
export function getStepInstruction(path, pathIndex, targetProduct) {
  if (!path || path.length === 0) {
    return { headline: 'Select a product', detail: '', direction: 'straight', stepDist: 0, remaining: 0 };
  }

  const currentId = path[pathIndex];
  const isArrived = pathIndex >= path.length - 1;
  const currentNode = NODES[currentId];

  if (isArrived) {
    return {
      headline: `Arrived at ${targetProduct?.rack || currentNode.shortLabel}`,
      detail: `${targetProduct?.shelf || ''} · ${targetProduct?.slot || ''}`,
      direction: 'arrived',
      stepDist: 0,
      remaining: 0,
    };
  }

  const nextId = path[pathIndex + 1];
  const nextNode = NODES[nextId];
  const dist = distanceBetween(currentId, nextId);
  const rem = remainingDistance(path, pathIndex);

  // Determine heading entering current node
  let incomingYaw = currentNode.defaultYaw;
  if (pathIndex > 0) {
    const prevNode = NODES[path[pathIndex - 1]];
    incomingYaw = yawBetweenPoints(prevNode.x, prevNode.z, currentNode.x, currentNode.z);
  } else {
    incomingYaw = NODES[currentId].defaultYaw;
  }

  const outgoingYaw = yawBetweenPoints(currentNode.x, currentNode.z, nextNode.x, nextNode.z);
  const turnAngle = normalizeAngle(outgoingYaw - incomingYaw);

  // Also preview the turn after nextNode if there is another step
  let turnWord = 'Head straight';
  let direction = 'straight';
  if (turnAngle > 0.55) {
    turnWord = 'Turn Left';
    direction = 'left';
  } else if (turnAngle < -0.55) {
    turnWord = 'Turn Right';
    direction = 'right';
  }

  const destLabel =
    pathIndex + 1 === path.length - 1 && targetProduct
      ? `${nextNode.shortLabel} (${targetProduct.rack})`
      : nextNode.shortLabel;

  let nextPreview = '';
  if (pathIndex + 2 < path.length) {
    const afterNext = NODES[path[pathIndex + 2]];
    const afterYaw = yawBetweenPoints(nextNode.x, nextNode.z, afterNext.x, afterNext.z);
    const secondTurn = normalizeAngle(afterYaw - outgoingYaw);
    if (secondTurn > 0.55) {
      nextPreview = ` → Turn Left to ${pathIndex + 2 === path.length - 1 && targetProduct ? targetProduct.rack : afterNext.shortLabel}`;
    } else if (secondTurn < -0.55) {
      nextPreview = ` → Turn Right to ${pathIndex + 2 === path.length - 1 && targetProduct ? targetProduct.rack : afterNext.shortLabel}`;
    } else {
      nextPreview = ` → Continue to ${pathIndex + 2 === path.length - 1 && targetProduct ? targetProduct.rack : afterNext.shortLabel}`;
    }
  } else if (targetProduct) {
    // At the final approach to the rack, tell user which side the shelf is on
    nextPreview = ` → ${targetProduct.rack} on ${turnAngle < 0 ? 'Right' : 'Left'}`;
    const rack = RACKS.find((r) => r.id === targetProduct.rackId);
    if (rack) {
      const rackYaw = yawBetweenPoints(nextNode.x, nextNode.z, rack.x, rack.z);
      const rackTurn = normalizeAngle(rackYaw - outgoingYaw);
      if (rackTurn > 0.45) nextPreview = ` → ${targetProduct.rack} ahead on Left`;
      else if (rackTurn < -0.45) nextPreview = ` → ${targetProduct.rack} ahead on Right`;
      else nextPreview = ` → ${targetProduct.rack} straight ahead`;
    }
  }

  const headline =
    direction === 'straight'
      ? `Ahead ${dist.toFixed(1)}m${nextPreview}`
      : `${turnWord} · ${dist.toFixed(1)}m to ${destLabel}`;

  return {
    headline,
    detail: `Step ${pathIndex + 1} of ${path.length - 1} · ${rem.toFixed(1)}m left`,
    direction,
    stepDist: dist,
    remaining: rem,
    nextNode,
  };
}
