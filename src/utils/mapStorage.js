/**
 * Zero-backend persistence layer for user-mapped houses/rooms.
 * Stores maps in localStorage and supports JSON Export / Import so users
 * can back up or transfer maps between phone and PC.
 */

const STORAGE_KEY = 'hypervision_custom_maps_v1';
const ACTIVE_MAP_KEY = 'hypervision_active_map_id_v1';

export function makeId(prefix = 'item') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function loadSavedMaps() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedMaps(maps) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(maps));
    return true;
  } catch {
    // Storage quota exceeded (e.g., too many photos)
    return false;
  }
}

export function loadActiveMapId() {
  try {
    return localStorage.getItem(ACTIVE_MAP_KEY) || '';
  } catch {
    return '';
  }
}

export function persistActiveMapId(id) {
  try {
    localStorage.setItem(ACTIVE_MAP_KEY, id);
  } catch {
    // ignore
  }
}

export function downloadMapJson(mapData) {
  const json = JSON.stringify(mapData, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeName = (mapData.name || 'my-map')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName || 'room-map'}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateImportedMap(obj) {
  if (!obj || typeof obj !== 'object') {
    return { valid: false, error: 'File is not a valid JSON object.' };
  }
  if (!Array.isArray(obj.nodes) || obj.nodes.length === 0) {
    return { valid: false, error: 'Map must contain at least one waypoint node.' };
  }
  const normalized = {
    id: makeId('import'),
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Imported Map',
    type: obj.type === 'store' ? 'store' : 'home',
    eyeHeight: typeof obj.eyeHeight === 'number' ? obj.eyeHeight : 1.5,
    rooms: Array.isArray(obj.rooms) ? obj.rooms : [],
    nodes: obj.nodes,
    edges: Array.isArray(obj.edges) ? obj.edges : [],
    furniture: Array.isArray(obj.furniture) ? obj.furniture : [],
    products: Array.isArray(obj.products) ? obj.products : [],
  };
  return { valid: true, map: normalized };
}

/**
 * Compress a live <video> frame into a tiny JPEG data-URL (max 420px wide)
 * so real-room reference thumbnails stay lightweight inside localStorage.
 */
export function captureVideoSnapshot(videoEl, maxWidth = 420, quality = 0.62) {
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return null;
  const scale = Math.min(1, maxWidth / videoEl.videoWidth);
  const w = Math.round(videoEl.videoWidth * scale);
  const h = Math.round(videoEl.videoHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoEl, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

/** Snap a world coordinate in meters to a clean 0.25m or 0.5m grid. */
export function snapToGrid(value, step = 0.5) {
  return Math.round(value / step) * step;
}
