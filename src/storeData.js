/**
 * HyperVision Spatial Mapper — Data Schema, Presets & BFS Router
 *
 * Everything in the app (custom user-mapped houses AND built-in presets)
 * conforms to a single clean `MapData` shape:
 *
 * {
 *   id: string,
 *   name: string,
 *   type: 'home' | 'store',
 *   eyeHeight: number,
 *   rooms: [{ id, name, x, z, width, depth, color }],
 *   nodes: [{ id, label, shortLabel, x, z, defaultYaw, isStart?, photo? }],
 *   edges: [[nodeIdA, nodeIdB], ...],
 *   furniture: [{ id, label, kind, nodeId, x, z, length, depth, height, facing, accentColor, shelfHeights }],
 *   products: [{ id, name, brand, category, nodeId, furnitureId, shelf, shelfLevel, slot, slotOffset, price, unit, stock, visionPredicted, color, bandColor, boxSize, photo? }]
 * }
 *
 * Coordinate system (1 unit = 1 meter, Y is up):
 *   - North is -Z, South is +Z, West is -X, East is +X
 *   - yaw = 0 faces North (-Z), yaw = +PI/2 faces West (-X), yaw = -PI/2 faces East (+X)
 */

export const FURNITURE_CATALOG = {
  rack: {
    label: 'Shelf / Rack',
    shortLabel: 'Rack',
    length: 2.4,
    depth: 0.65,
    height: 2.05,
    accentColor: '#22d3ee',
    shelfHeights: [0.32, 0.84, 1.36, 1.82],
  },
  fridge: {
    label: 'Fridge',
    shortLabel: 'Fridge',
    length: 0.9,
    depth: 0.78,
    height: 1.9,
    accentColor: '#38bdf8',
    shelfHeights: [0.45, 0.95, 1.42],
  },
  counter: {
    label: 'Counter',
    shortLabel: 'Counter',
    length: 2.4,
    depth: 0.72,
    height: 0.92,
    accentColor: '#34d399',
    shelfHeights: [0.92],
  },
  table: {
    label: 'Table',
    shortLabel: 'Table',
    length: 1.6,
    depth: 0.95,
    height: 0.78,
    accentColor: '#f59e0b',
    shelfHeights: [0.78],
  },
  cupboard: {
    label: 'Cupboard',
    shortLabel: 'Cupboard',
    length: 1.8,
    depth: 0.62,
    height: 2.0,
    accentColor: '#a78bfa',
    shelfHeights: [0.4, 0.95, 1.48],
  },
  desk: {
    label: 'Desk',
    shortLabel: 'Desk',
    length: 1.5,
    depth: 0.7,
    height: 0.76,
    accentColor: '#2dd4bf',
    shelfHeights: [0.76],
  },
  sofa: {
    label: 'Sofa',
    shortLabel: 'Sofa',
    length: 2.2,
    depth: 0.9,
    height: 0.82,
    accentColor: '#64748b',
    shelfHeights: [0.46],
  },
  bed: {
    label: 'Bed',
    shortLabel: 'Bed',
    length: 2.0,
    depth: 1.6,
    height: 0.58,
    accentColor: '#64748b',
    shelfHeights: [0.58],
  },
};

export const ROOM_COLORS = [
  { id: 'cyan', label: 'Cyan', hex: '#22d3ee' },
  { id: 'emerald', label: 'Mint', hex: '#10b981' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' },
  { id: 'sky', label: 'Sky', hex: '#38bdf8' },
  { id: 'slate', label: 'Slate', hex: '#64748b' },
  { id: 'rose', label: 'Coral', hex: '#fb7185' },
];

export const QUICK_PRODUCT_PRESETS = [
  { name: 'VCare Goat Milk Soap', brand: 'VCare', category: 'Bathroom', price: 85, unit: '100g Bar', stock: 4, color: '#e6f4f1', bandColor: '#0e7490' },
  { name: 'Tata Salt 1kg', brand: 'Tata', category: 'Kitchen', price: 28, unit: '1kg Pack', stock: 2, color: '#f8fafc', bandColor: '#0284c7' },
  { name: 'UNIBIC Choco Cookies', brand: 'UNIBIC', category: 'Snacks', price: 60, unit: '150g Pack', stock: 3, color: '#451a03', bandColor: '#d97706' },
  { name: 'Himalaya Neem Soap', brand: 'Himalaya', category: 'Bathroom', price: 48, unit: '125g Bar', stock: 5, color: '#dcfce7', bandColor: '#15803d' },
  { name: 'Milk Packet 500ml', brand: 'Fresh', category: 'Fridge', price: 29, unit: '500ml', stock: 2, color: '#e0f2fe', bandColor: '#0369a1' },
  { name: 'House Keys', brand: 'Home', category: 'Everyday', price: 0, unit: 'Set', stock: 1, color: '#fef3c7', bandColor: '#b45309' },
  { name: 'TV Remote', brand: 'Living', category: 'Everyday', price: 0, unit: 'Unit', stock: 1, color: '#1e293b', bandColor: '#475569' },
  { name: 'Water Bottle 1L', brand: 'Bottle', category: 'Kitchen', price: 20, unit: '1L', stock: 6, color: '#cffafe', bandColor: '#0891b2' },
];

export const DEFAULT_BOX_SIZE = { w: 0.34, h: 0.24, d: 0.18 };

/**
 * Starter editable Home Map so users can immediately see how a house looks
 * or modify/clear it to match their exact room dimensions.
 */
export const SAMPLE_HOME_MAP = {
  id: 'sample-home',
  name: 'My House (Sample)',
  type: 'home',
  eyeHeight: 1.5,
  rooms: [
    { id: 'room_living', name: 'Living Room', x: 0, z: 2.2, width: 6.4, depth: 5.2, color: '#22d3ee' },
    { id: 'room_hall', name: 'Hallway', x: 0, z: -1.8, width: 3.0, depth: 2.8, color: '#38bdf8' },
    { id: 'room_kitchen', name: 'Kitchen', x: -3.4, z: -2.2, width: 3.8, depth: 4.0, color: '#10b981' },
    { id: 'room_bedroom', name: 'Bedroom', x: 3.6, z: -2.2, width: 4.2, depth: 4.0, color: '#f59e0b' },
  ],
  nodes: [
    { id: 'node_door', label: 'Main Door', shortLabel: 'Door', x: 0, z: 4.2, defaultYaw: 0, isStart: true },
    { id: 'node_living', label: 'Living Center', shortLabel: 'Living', x: 0, z: 1.6, defaultYaw: 0 },
    { id: 'node_hall', label: 'Hallway', shortLabel: 'Hall', x: 0, z: -1.8, defaultYaw: Math.PI / 2 },
    { id: 'node_kitchen', label: 'Kitchen Zone', shortLabel: 'Kitchen', x: -3.0, z: -1.8, defaultYaw: Math.PI / 2 },
    { id: 'node_bedroom', label: 'Bedroom Door', shortLabel: 'Bedroom', x: 3.0, z: -1.8, defaultYaw: -Math.PI / 2 },
  ],
  edges: [
    ['node_door', 'node_living'],
    ['node_living', 'node_hall'],
    ['node_hall', 'node_kitchen'],
    ['node_hall', 'node_bedroom'],
  ],
  furniture: [
    {
      id: 'furn_tv_table',
      label: 'TV Console',
      kind: 'table',
      nodeId: 'node_living',
      x: -2.4,
      z: 1.6,
      length: 1.8,
      depth: 0.65,
      height: 0.72,
      facing: '+x',
      accentColor: '#f59e0b',
      shelfHeights: [0.72],
    },
    {
      id: 'furn_sofa',
      label: 'Sofa',
      kind: 'sofa',
      nodeId: 'node_living',
      x: 2.3,
      z: 1.8,
      length: 2.2,
      depth: 0.9,
      height: 0.82,
      facing: '-x',
      accentColor: '#64748b',
      shelfHeights: [0.46],
    },
    {
      id: 'furn_fridge',
      label: 'Fridge',
      kind: 'fridge',
      nodeId: 'node_kitchen',
      x: -4.7,
      z: -0.9,
      length: 0.9,
      depth: 0.78,
      height: 1.9,
      facing: '+x',
      accentColor: '#38bdf8',
      shelfHeights: [0.45, 0.95, 1.42],
    },
    {
      id: 'furn_counter',
      label: 'Kitchen Shelf',
      kind: 'rack',
      nodeId: 'node_kitchen',
      x: -4.7,
      z: -2.9,
      length: 2.2,
      depth: 0.62,
      height: 1.95,
      facing: '+x',
      accentColor: '#10b981',
      shelfHeights: [0.35, 0.88, 1.4],
    },
    {
      id: 'furn_wardrobe',
      label: 'Cupboard',
      kind: 'cupboard',
      nodeId: 'node_bedroom',
      x: 5.0,
      z: -1.8,
      length: 1.8,
      depth: 0.62,
      height: 2.0,
      facing: '-x',
      accentColor: '#f59e0b',
      shelfHeights: [0.4, 0.95, 1.48],
    },
    {
      id: 'furn_bed',
      label: 'Bed',
      kind: 'bed',
      nodeId: 'node_bedroom',
      x: 3.4,
      z: -3.3,
      length: 1.9,
      depth: 1.5,
      height: 0.56,
      facing: '+z',
      accentColor: '#64748b',
      shelfHeights: [0.56],
    },
  ],
  products: [
    {
      id: 'home-keys',
      name: 'House Keys',
      brand: 'Entry',
      category: 'Living Room',
      nodeId: 'node_living',
      furnitureId: 'furn_tv_table',
      shelf: 'Top Surface',
      shelfLevel: 0,
      slot: 'Left Side',
      slotOffset: -0.45,
      price: 0,
      unit: 'Set',
      stock: 1,
      visionPredicted: 1,
      color: '#fef3c7',
      bandColor: '#b45309',
      boxSize: { w: 0.28, h: 0.18, d: 0.16 },
    },
    {
      id: 'home-cookies',
      name: 'UNIBIC Choco Cookies',
      brand: 'UNIBIC',
      category: 'Living Room',
      nodeId: 'node_living',
      furnitureId: 'furn_tv_table',
      shelf: 'Top Surface',
      shelfLevel: 0,
      slot: 'Right Side',
      slotOffset: 0.45,
      price: 60,
      unit: '150g Pack',
      stock: 4,
      visionPredicted: 4,
      color: '#451a03',
      bandColor: '#d97706',
      boxSize: { w: 0.36, h: 0.24, d: 0.18 },
    },
    {
      id: 'home-milk',
      name: 'Milk Packet 500ml',
      brand: 'Fresh',
      category: 'Kitchen',
      nodeId: 'node_kitchen',
      furnitureId: 'furn_fridge',
      shelf: 'Mid Shelf',
      shelfLevel: 1,
      slot: 'Center',
      slotOffset: 0.0,
      price: 29,
      unit: '500ml',
      stock: 3,
      visionPredicted: 3,
      color: '#e0f2fe',
      bandColor: '#0369a1',
      boxSize: { w: 0.28, h: 0.26, d: 0.18 },
    },
    {
      id: 'home-salt',
      name: 'Tata Salt 1kg',
      brand: 'Tata',
      category: 'Kitchen',
      nodeId: 'node_kitchen',
      furnitureId: 'furn_counter',
      shelf: 'Shelf 2',
      shelfLevel: 1,
      slot: 'Slot A2',
      slotOffset: -0.35,
      price: 28,
      unit: '1kg Pack',
      stock: 5,
      visionPredicted: 5,
      color: '#f8fafc',
      bandColor: '#0284c7',
      boxSize: { w: 0.32, h: 0.32, d: 0.18 },
    },
    {
      id: 'home-soap',
      name: 'VCare Goat Milk Soap',
      brand: 'VCare',
      category: 'Bedroom',
      nodeId: 'node_bedroom',
      furnitureId: 'furn_wardrobe',
      shelf: 'Shelf 3',
      shelfLevel: 2,
      slot: 'Slot B1',
      slotOffset: 0.0,
      price: 85,
      unit: '100g Bar',
      stock: 6,
      visionPredicted: 6,
      color: '#e6f4f1',
      bandColor: '#0e7490',
      boxSize: { w: 0.3, h: 0.22, d: 0.16 },
    },
  ],
};

/**
 * Built-in Store Demo preset (original HyperVision Mart layout).
 */
export const DEMO_STORE_MAP = {
  id: 'demo-store',
  name: 'Store Demo (Mart)',
  type: 'store',
  eyeHeight: 1.52,
  rooms: [
    { id: 'zone_store', name: 'HyperVision Mart Floor', x: -1.0, z: 0.0, width: 14.4, depth: 16.2, color: '#22d3ee' },
  ],
  nodes: [
    { id: 'entrance', label: 'Entrance', shortLabel: 'Entrance', x: 0.0, z: 6.2, defaultYaw: 0, isStart: true },
    { id: 'main_aisle', label: 'Main Aisle', shortLabel: 'Main Aisle', x: 0.0, z: 2.2, defaultYaw: Math.PI / 2 },
    { id: 'aisle_1', label: 'Aisle 1 (Soaps · Rack 1A)', shortLabel: 'Aisle 1', x: -4.2, z: 2.2, defaultYaw: Math.PI / 2 },
    { id: 'aisle_2', label: 'Aisle 2 (Biscuits · Rack 2B)', shortLabel: 'Aisle 2', x: -4.2, z: -3.0, defaultYaw: Math.PI / 2 },
    { id: 'aisle_3', label: 'Aisle 3 (Groceries · Rack 3A)', shortLabel: 'Aisle 3', x: 1.4, z: -3.0, defaultYaw: 0 },
  ],
  edges: [
    ['entrance', 'main_aisle'],
    ['main_aisle', 'aisle_1'],
    ['aisle_1', 'aisle_2'],
    ['aisle_2', 'aisle_3'],
  ],
  furniture: [
    {
      id: 'rack_1a',
      label: 'Rack 1A · Soaps',
      kind: 'rack',
      nodeId: 'aisle_1',
      x: -6.5,
      z: 2.2,
      length: 4.2,
      depth: 0.78,
      height: 2.35,
      facing: '+x',
      accentColor: '#22d3ee',
      shelfHeights: [0.35, 0.88, 1.4, 1.9],
    },
    {
      id: 'rack_2b',
      label: 'Rack 2B · Biscuits',
      kind: 'rack',
      nodeId: 'aisle_2',
      x: -6.5,
      z: -3.0,
      length: 4.2,
      depth: 0.78,
      height: 2.35,
      facing: '+x',
      accentColor: '#38bdf8',
      shelfHeights: [0.35, 0.88, 1.4, 1.9],
    },
    {
      id: 'rack_3a',
      label: 'Rack 3A · Groceries',
      kind: 'rack',
      nodeId: 'aisle_3',
      x: 1.4,
      z: -5.8,
      length: 4.8,
      depth: 0.82,
      height: 2.4,
      facing: '+z',
      accentColor: '#34d399',
      shelfHeights: [0.35, 0.88, 1.4, 1.9],
    },
    {
      id: 'rack_east_1',
      label: 'Rack 4A · Beverages',
      kind: 'rack',
      nodeId: null,
      x: 4.4,
      z: 2.2,
      length: 4.2,
      depth: 0.78,
      height: 2.35,
      facing: '-x',
      accentColor: '#64748b',
      shelfHeights: [0.35, 0.88, 1.4, 1.9],
    },
  ],
  products: [
    {
      id: 'vcare-goat-milk-soap',
      name: 'VCare Goat Milk Soap',
      brand: 'VCare',
      category: 'Soaps',
      nodeId: 'aisle_1',
      furnitureId: 'rack_1a',
      shelf: 'Shelf 3 (Eye Level)',
      shelfLevel: 2,
      slot: 'Slot B2',
      slotOffset: -1.1,
      price: 85,
      unit: '100g Bar',
      stock: 10,
      visionPredicted: 10,
      color: '#e6f4f1',
      bandColor: '#0e7490',
      boxSize: { w: 0.34, h: 0.24, d: 0.16 },
    },
    {
      id: 'nalangu-maavu-soap',
      name: 'Nalangu Maavu Soap',
      brand: 'Herbal',
      category: 'Soaps',
      nodeId: 'aisle_1',
      furnitureId: 'rack_1a',
      shelf: 'Shelf 2 (Mid)',
      shelfLevel: 1,
      slot: 'Slot B3',
      slotOffset: 0.0,
      price: 92,
      unit: '125g Bar',
      stock: 14,
      visionPredicted: 14,
      color: '#f5ead6',
      bandColor: '#b45309',
      boxSize: { w: 0.34, h: 0.24, d: 0.16 },
    },
    {
      id: 'himalaya-neem-soap',
      name: 'Himalaya Neem Soap',
      brand: 'Himalaya',
      category: 'Soaps',
      nodeId: 'aisle_1',
      furnitureId: 'rack_1a',
      shelf: 'Shelf 3 (Eye Level)',
      shelfLevel: 2,
      slot: 'Slot B4',
      slotOffset: 1.15,
      price: 48,
      unit: '125g Pack',
      stock: 18,
      visionPredicted: 17,
      color: '#dcfce7',
      bandColor: '#15803d',
      boxSize: { w: 0.34, h: 0.24, d: 0.16 },
    },
    {
      id: 'unibic-choco-cookies',
      name: 'UNIBIC Choco Cookies',
      brand: 'UNIBIC',
      category: 'Biscuits',
      nodeId: 'aisle_2',
      furnitureId: 'rack_2b',
      shelf: 'Shelf 3 (Eye Level)',
      shelfLevel: 2,
      slot: 'Slot C1',
      slotOffset: -0.95,
      price: 60,
      unit: '150g Pack',
      stock: 12,
      visionPredicted: 11,
      color: '#451a03',
      bandColor: '#d97706',
      boxSize: { w: 0.44, h: 0.28, d: 0.22 },
    },
    {
      id: 'tata-salt-1kg',
      name: 'Tata Salt 1kg',
      brand: 'Tata',
      category: 'Groceries',
      nodeId: 'aisle_3',
      furnitureId: 'rack_3a',
      shelf: 'Shelf 2 (Mid)',
      shelfLevel: 1,
      slot: 'Slot D2',
      slotOffset: -0.9,
      price: 28,
      unit: '1kg Pouch',
      stock: 24,
      visionPredicted: 23,
      color: '#f8fafc',
      bandColor: '#0284c7',
      boxSize: { w: 0.36, h: 0.38, d: 0.2 },
    },
  ],
};

/**
 * Create a clean blank house map ready for custom room-by-room mapping.
 */
export function createBlankHomeMap(name = 'My Room Map') {
  return {
    id: `map_${Date.now().toString(36)}`,
    name,
    type: 'home',
    eyeHeight: 1.5,
    rooms: [
      { id: 'room_1', name: 'My Room', x: 0, z: 0, width: 6, depth: 5, color: '#22d3ee' },
    ],
    nodes: [
      { id: 'node_start', label: 'Door / Start', shortLabel: 'Start', x: 0, z: 1.8, defaultYaw: 0, isStart: true },
    ],
    edges: [],
    furniture: [],
    products: [],
  };
}

/** Lookup helpers */
export function getNodeById(mapData, id) {
  return mapData?.nodes?.find((n) => n.id === id) || null;
}

export function getStartNode(mapData) {
  return (
    mapData?.nodes?.find((n) => n.isStart) ||
    mapData?.nodes?.[0] || { id: 'start', label: 'Start', shortLabel: 'Start', x: 0, z: 0, defaultYaw: 0 }
  );
}

export function getFurnitureById(mapData, id) {
  return mapData?.furniture?.find((f) => f.id === id) || null;
}

/** Compute dynamic floor bounds padded cleanly around rooms, nodes, and furniture. */
export function computeMapBounds(mapData) {
  let minX = -5;
  let maxX = 5;
  let minZ = -5;
  let maxZ = 5;

  if (mapData) {
    let first = true;
    const include = (x, z) => {
      if (first) {
        minX = x;
        maxX = x;
        minZ = z;
        maxZ = z;
        first = false;
      } else {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
    };

    (mapData.rooms || []).forEach((r) => {
      include(r.x - r.width / 2, r.z - r.depth / 2);
      include(r.x + r.width / 2, r.z + r.depth / 2);
    });
    (mapData.nodes || []).forEach((n) => include(n.x, n.z));
    (mapData.furniture || []).forEach((f) => {
      const span = Math.max(f.length, f.depth) / 2;
      include(f.x - span, f.z - span);
      include(f.x + span, f.z + span);
    });
  }

  return {
    minX: minX - 1.2,
    maxX: maxX + 1.2,
    minZ: minZ - 1.2,
    maxZ: maxZ + 1.2,
  };
}

/**
 * Compute world-space center & orientation for a product slot on its furniture piece
 * (or floating at its assigned waypoint node if no furniture is linked).
 */
export function getProductWorldTransform(mapData, product) {
  if (!product) return null;
  const furn = getFurnitureById(mapData, product.furnitureId);
  const box = product.boxSize || DEFAULT_BOX_SIZE;

  if (!furn) {
    const node = getNodeById(mapData, product.nodeId) || getStartNode(mapData);
    return {
      x: node.x,
      y: 1.15,
      z: node.z,
      rotY: node.defaultYaw || 0,
      furniture: null,
    };
  }

  const heights = furn.shelfHeights?.length ? furn.shelfHeights : [furn.height || 0.9];
  const deckY = heights[Math.min(product.shelfLevel || 0, heights.length - 1)] ?? heights[0];
  const centerY = deckY + box.h / 2 + 0.025;
  const frontOffset =
    furn.kind === 'table' || furn.kind === 'counter' || furn.kind === 'desk' || furn.kind === 'sofa' || furn.kind === 'bed'
      ? 0
      : Math.max(0.05, furn.depth / 2 - box.d / 2 - 0.05);

  const slotOffset = product.slotOffset || 0;
  let x = furn.x;
  let z = furn.z;
  let rotY = 0;

  if (furn.facing === '+x') {
    x = furn.x + frontOffset;
    z = furn.z + slotOffset;
    rotY = Math.PI / 2;
  } else if (furn.facing === '-x') {
    x = furn.x - frontOffset;
    z = furn.z - slotOffset;
    rotY = -Math.PI / 2;
  } else if (furn.facing === '+z') {
    x = furn.x + slotOffset;
    z = furn.z + frontOffset;
    rotY = 0;
  } else if (furn.facing === '-z') {
    x = furn.x - slotOffset;
    z = furn.z - frontOffset;
    rotY = Math.PI;
  }

  return { x, y: centerY, z, rotY, furniture: furn };
}

/** Build undirected adjacency map for BFS. */
export function buildAdjacency(mapData) {
  const adj = {};
  (mapData?.nodes || []).forEach((n) => {
    adj[n.id] = [];
  });
  (mapData?.edges || []).forEach(([a, b]) => {
    if (adj[a] && adj[b] && !adj[a].includes(b)) {
      adj[a].push(b);
      adj[b].push(a);
    }
  });
  return adj;
}

/** Shortest-path BFS between two waypoint node IDs in `mapData`. */
export function findShortestPath(mapData, startId, endId) {
  if (!mapData || !startId || !endId) return [];
  if (startId === endId) return [startId];

  const adj = buildAdjacency(mapData);
  const queue = [[startId]];
  const visited = new Set([startId]);

  while (queue.length > 0) {
    const path = queue.shift();
    const current = path[path.length - 1];
    for (const neighbor of adj[current] || []) {
      if (visited.has(neighbor)) continue;
      const next = [...path, neighbor];
      if (neighbor === endId) return next;
      visited.add(neighbor);
      queue.push(next);
    }
  }

  // Fallback if disconnected: still show target so user can jump or connect nodes
  return [startId];
}

export function distanceBetween(mapData, aId, bId) {
  const a = getNodeById(mapData, aId);
  const b = getNodeById(mapData, bId);
  if (!a || !b) return 0;
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function remainingDistance(mapData, path, pathIndex) {
  let total = 0;
  for (let i = pathIndex; i < path.length - 1; i++) {
    total += distanceBetween(mapData, path[i], path[i + 1]);
  }
  return total;
}

export function yawBetweenPoints(x1, z1, x2, z2) {
  return Math.atan2(-(x2 - x1), -(z2 - z1));
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Relative turn-by-turn navigation instruction for the HUD banner. */
export function getStepInstruction(mapData, path, pathIndex, targetProduct) {
  if (!mapData || !path || path.length === 0) {
    return { headline: 'Select an item', detail: '', direction: 'straight', stepDist: 0, remaining: 0 };
  }

  const currentId = path[pathIndex];
  const currentNode = getNodeById(mapData, currentId);
  if (!currentNode) {
    return { headline: 'No node found', detail: '', direction: 'straight', stepDist: 0, remaining: 0 };
  }

  const isArrived = pathIndex >= path.length - 1;
  if (isArrived) {
    const furn = getFurnitureById(mapData, targetProduct?.furnitureId);
    const destName = furn ? furn.label : currentNode.label;
    return {
      headline: `Arrived at ${destName}`,
      detail: `${targetProduct?.shelf || 'Spot'} · ${targetProduct?.slot || currentNode.shortLabel}`,
      direction: 'arrived',
      stepDist: 0,
      remaining: 0,
    };
  }

  const nextId = path[pathIndex + 1];
  const nextNode = getNodeById(mapData, nextId);
  if (!nextNode) {
    return { headline: 'Follow path', detail: '', direction: 'straight', stepDist: 0, remaining: 0 };
  }

  const dist = distanceBetween(mapData, currentId, nextId);
  const rem = remainingDistance(mapData, path, pathIndex);

  let incomingYaw = currentNode.defaultYaw || 0;
  if (pathIndex > 0) {
    const prevNode = getNodeById(mapData, path[pathIndex - 1]);
    if (prevNode) incomingYaw = yawBetweenPoints(prevNode.x, prevNode.z, currentNode.x, currentNode.z);
  }

  const outgoingYaw = yawBetweenPoints(currentNode.x, currentNode.z, nextNode.x, nextNode.z);
  const turnAngle = normalizeAngle(outgoingYaw - incomingYaw);

  let turnWord = 'Head straight';
  let direction = 'straight';
  if (turnAngle > 0.55) {
    turnWord = 'Turn Left';
    direction = 'left';
  } else if (turnAngle < -0.55) {
    turnWord = 'Turn Right';
    direction = 'right';
  }

  const furn = getFurnitureById(mapData, targetProduct?.furnitureId);
  const finalLabel = furn ? furn.label : nextNode.shortLabel;
  const destLabel = pathIndex + 1 === path.length - 1 ? finalLabel : nextNode.shortLabel;

  const headline =
    direction === 'straight'
      ? `Ahead ${dist.toFixed(1)}m → ${destLabel}`
      : `${turnWord} · ${dist.toFixed(1)}m to ${destLabel}`;

  return {
    headline,
    detail: `Step ${pathIndex + 1} of ${path.length - 1} · ${rem.toFixed(1)}m left`,
    direction,
    stepDist: dist,
    remaining: rem,
  };
}
