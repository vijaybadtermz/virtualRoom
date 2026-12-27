/**
 * HyperVision Live AR — Lightweight Route & Product Schema
 *
 * Pure camera-first navigation: no heavy 3D building walls or photo albums required.
 * Each route only stores walkable waypoints, turns, distances, and target item slots.
 */

export const QUICK_ITEMS = [
  { name: 'UNIBIC Choco Cookies', price: 60, shelf: 'Middle Shelf', slot: 'Slot 2' },
  { name: 'VCare Goat Milk Soap', price: 85, shelf: 'Eye-Level Shelf', slot: 'Slot B2' },
  { name: 'Tata Salt 1kg', price: 28, shelf: 'Middle Shelf', slot: 'Slot D2' },
  { name: 'Milk Packet 500ml', price: 29, shelf: 'Top Shelf', slot: 'Front' },
  { name: 'House Keys', price: 0, shelf: 'Top Surface', slot: 'Left Side' },
  { name: 'Water Bottle', price: 20, shelf: 'Middle Shelf', slot: 'Center' },
];

export const BUILTIN_ROUTES = [
  {
    id: 'demo-mart',
    name: 'Store Demo (Mart)',
    type: 'store',
    items: [
      {
        id: 'unibic-choco-cookies',
        name: 'UNIBIC Choco Cookies',
        zone: 'Aisle 3',
        spot: 'Rack 3B',
        shelf: 'Middle Shelf',
        slot: 'Shelf 3, Slot 2',
        price: 60,
        confidence: 94,
        stock: 12,
        nodeId: 'aisle_3',
      },
      {
        id: 'vcare-goat-milk-soap',
        name: 'VCare Goat Milk Soap',
        zone: 'Aisle 1',
        spot: 'Rack 1A',
        shelf: 'Eye-Level Shelf',
        slot: 'Shelf 3, Slot 1',
        price: 85,
        confidence: 96,
        stock: 10,
        nodeId: 'aisle_1',
      },
      {
        id: 'tata-salt-1kg',
        name: 'Tata Salt 1kg',
        zone: 'Aisle 2',
        spot: 'Rack 2A',
        shelf: 'Lower Shelf',
        slot: 'Shelf 2, Slot 4',
        price: 28,
        confidence: 95,
        stock: 24,
        nodeId: 'aisle_2',
      },
      {
        id: 'himalaya-neem-soap',
        name: 'Himalaya Neem Soap',
        zone: 'Aisle 1',
        spot: 'Rack 1A',
        shelf: 'Middle Shelf',
        slot: 'Shelf 2, Slot 3',
        price: 48,
        confidence: 93,
        stock: 18,
        nodeId: 'aisle_1',
      },
    ],
    nodes: [
      { id: 'entrance', label: 'Entrance', x: 50, y: 88, instruction: 'Head straight', distance: 6, turn: 'straight' },
      { id: 'main_aisle', label: 'Main Aisle', x: 50, y: 62, instruction: 'Turn Left', distance: 5, turn: 'left' },
      { id: 'aisle_1', label: 'Aisle 1', x: 26, y: 54, instruction: 'Ahead to Aisle 2', distance: 4, turn: 'straight' },
      { id: 'aisle_2', label: 'Aisle 2', x: 26, y: 30, instruction: 'Turn Right', distance: 5, turn: 'right' },
      { id: 'aisle_3', label: 'Aisle 3', x: 54, y: 20, instruction: 'Arrived', distance: 0, turn: 'arrived' },
    ],
    edges: [
      ['entrance', 'main_aisle'],
      ['main_aisle', 'aisle_1'],
      ['aisle_1', 'aisle_2'],
      ['aisle_2', 'aisle_3'],
    ],
    blocks: [
      { x: 10, y: 14, w: 10, h: 62 },
      { x: 34, y: 36, w: 10, h: 38 },
      { x: 60, y: 36, w: 10, h: 38 },
      { x: 78, y: 14, w: 12, h: 62 },
      { x: 36, y: 10, w: 30, h: 7 },
    ],
  },
  {
    id: 'my-house-sample',
    name: 'My House (Sample)',
    type: 'home',
    items: [
      {
        id: 'home-keys',
        name: 'House Keys',
        zone: 'Living Room',
        spot: 'TV Table',
        shelf: 'Top Surface',
        slot: 'Left Side',
        price: 0,
        confidence: 95,
        stock: 1,
        nodeId: 'living',
      },
      {
        id: 'home-milk',
        name: 'Milk Packet 500ml',
        zone: 'Kitchen',
        spot: 'Fridge',
        shelf: 'Middle Shelf',
        slot: 'Door Tray',
        price: 29,
        confidence: 92,
        stock: 3,
        nodeId: 'kitchen',
      },
      {
        id: 'home-salt',
        name: 'Tata Salt 1kg',
        zone: 'Kitchen',
        spot: 'Shelf 1',
        shelf: 'Middle Shelf',
        slot: 'Slot 2',
        price: 28,
        confidence: 94,
        stock: 2,
        nodeId: 'kitchen',
      },
      {
        id: 'home-soap',
        name: 'VCare Goat Milk Soap',
        zone: 'Bedroom',
        spot: 'Cupboard',
        shelf: 'Eye-Level Shelf',
        slot: 'Slot 1',
        price: 85,
        confidence: 96,
        stock: 4,
        nodeId: 'bedroom',
      },
    ],
    nodes: [
      { id: 'door', label: 'Main Door', x: 50, y: 86, instruction: 'Head straight', distance: 3, turn: 'straight' },
      { id: 'living', label: 'Living Room', x: 50, y: 60, instruction: 'Ahead to Hall', distance: 3, turn: 'straight' },
      { id: 'hall', label: 'Hallway', x: 50, y: 36, instruction: 'Turn Left', distance: 3, turn: 'left' },
      { id: 'kitchen', label: 'Kitchen', x: 24, y: 30, instruction: 'Arrived', distance: 0, turn: 'arrived' },
      { id: 'bedroom', label: 'Bedroom', x: 76, y: 30, instruction: 'Arrived', distance: 0, turn: 'arrived' },
    ],
    edges: [
      ['door', 'living'],
      ['living', 'hall'],
      ['hall', 'kitchen'],
      ['hall', 'bedroom'],
    ],
    blocks: [
      { x: 10, y: 12, w: 28, h: 32 },
      { x: 62, y: 12, w: 28, h: 32 },
      { x: 24, y: 50, w: 52, h: 30 },
    ],
  },
];

/** Breadth-first shortest path between two waypoints on a route. */
export function findRoutePath(route, startId, endId) {
  if (!route?.nodes?.length || !startId || !endId) return [];
  if (startId === endId) return [startId];

  const adj = {};
  route.nodes.forEach((n) => {
    adj[n.id] = [];
  });
  (route.edges || []).forEach(([a, b]) => {
    if (adj[a] && adj[b]) {
      adj[a].push(b);
      adj[b].push(a);
    }
  });

  const queue = [[startId]];
  const visited = new Set([startId]);
  while (queue.length > 0) {
    const path = queue.shift();
    const curr = path[path.length - 1];
    for (const next of adj[curr] || []) {
      if (visited.has(next)) continue;
      const candidate = [...path, next];
      if (next === endId) return candidate;
      visited.add(next);
      queue.push(candidate);
    }
  }
  return [startId];
}

/** Calculate relative turn ('straight' | 'left' | 'right' | 'arrived') and total meters left. */
export function getNavStepInfo(route, path, pathIndex, targetItem) {
  if (!route || !path.length) {
    return { title: 'Ready', subtitle: '', turn: 'straight', remaining: 0, isLast: true };
  }
  if (pathIndex >= path.length - 1) {
    return {
      title: `Arrived at ${targetItem?.spot || targetItem?.zone || 'Target'}`,
      subtitle: 'Scanning shelf...',
      turn: 'arrived',
      remaining: 0,
      isLast: true,
    };
  }

  const curr = route.nodes.find((n) => n.id === path[pathIndex]);
  const next = route.nodes.find((n) => n.id === path[pathIndex + 1]);
  const prev = pathIndex > 0 ? route.nodes.find((n) => n.id === path[pathIndex - 1]) : null;

  const stepDist = curr?.distance || Math.max(2, Math.round(Math.hypot((next?.x || 0) - (curr?.x || 0), (next?.y || 0) - (curr?.y || 0)) * 0.18));
  let remaining = 0;
  for (let i = pathIndex; i < path.length - 1; i++) {
    const a = route.nodes.find((n) => n.id === path[i]);
    const b = route.nodes.find((n) => n.id === path[i + 1]);
    remaining += a?.distance || Math.max(2, Math.round(Math.hypot((b?.x || 0) - (a?.x || 0), (b?.y || 0) - (a?.y || 0)) * 0.18));
  }

  // Relative screen turn angle (Y increases downward in SVG space)
  let turn = 'straight';
  if (curr && next) {
    const outAngle = Math.atan2(next.y - curr.y, next.x - curr.x);
    const inAngle = prev ? Math.atan2(curr.y - prev.y, curr.x - prev.x) : -Math.PI / 2;
    let diff = outAngle - inAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (diff > 0.55) turn = 'right';
    else if (diff < -0.55) turn = 'left';
  }

  const destLabel = pathIndex + 1 === path.length - 1 ? targetItem?.zone || next?.label : next?.label;
  const arrowWord = turn === 'left' ? '↰' : turn === 'right' ? '↱' : '→';
  const actionWord =
    turn === 'left' ? `Turn Left · ${stepDist}m` : turn === 'right' ? `Turn Right · ${stepDist}m` : `Ahead ${remaining}m`;

  return {
    title: `${destLabel} ${arrowWord}`,
    subtitle: actionWord,
    turn,
    stepDist,
    remaining,
    isLast: pathIndex === path.length - 2,
  };
}

const ROUTES_STORAGE_KEY = 'hypervision_ar_routes_v2';

export function loadUserRoutes() {
  try {
    const raw = localStorage.getItem(ROUTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserRoutes(routes) {
  try {
    localStorage.setItem(ROUTES_STORAGE_KEY, JSON.stringify(routes));
  } catch {
    // ignore quota errors
  }
}
