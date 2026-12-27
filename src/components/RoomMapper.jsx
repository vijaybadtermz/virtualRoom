import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FURNITURE_CATALOG,
  ROOM_COLORS,
  QUICK_PRODUCT_PRESETS,
  DEFAULT_BOX_SIZE,
  createBlankHomeMap,
} from '../storeData';
import {
  makeId,
  snapToGrid,
  downloadMapJson,
  validateImportedMap,
  captureVideoSnapshot,
} from '../utils/mapStorage';
import {
  ChevronLeftIcon,
  PlusIcon,
  MinusIcon,
  TrashIcon,
  RotateIcon,
  DownloadIcon,
  UploadIcon,
  CameraIcon,
  CloseIcon,
  PlayIcon,
  HomeIcon,
  MapPinIcon,
  LinkIcon,
  CubeIcon,
  BoxIcon,
  CheckCircleIcon,
} from './Icons';

const FACING_ORDER = ['+z', '-x', '-z', '+x'];
const FACING_LABEL = { '+z': 'South ↓', '-x': 'West ←', '-z': 'North ↑', '+x': 'East →' };

const WORLD_SPAN = 14; // -7m to +7m
const SVG_SIZE = 560;
const PX_PER_M = SVG_SIZE / WORLD_SPAN;

const toSvgX = (x) => (x + WORLD_SPAN / 2) * PX_PER_M;
const toSvgY = (z) => (z + WORLD_SPAN / 2) * PX_PER_M;
const toWorldX = (sx) => sx / PX_PER_M - WORLD_SPAN / 2;
const toWorldZ = (sy) => sy / PX_PER_M - WORLD_SPAN / 2;

const TOOLS = [
  { id: 'rooms', label: 'Rooms', icon: HomeIcon },
  { id: 'nodes', label: 'Spots', icon: MapPinIcon },
  { id: 'connect', label: 'Paths', icon: LinkIcon },
  { id: 'furniture', label: 'Furniture', icon: CubeIcon },
  { id: 'products', label: 'Items', icon: BoxIcon },
];

function nearestNodeId(nodes, x, z) {
  if (!nodes.length) return null;
  let best = nodes[0];
  let bestDist = Math.hypot(best.x - x, best.z - z);
  for (let i = 1; i < nodes.length; i++) {
    const d = Math.hypot(nodes[i].x - x, nodes[i].z - z);
    if (d < bestDist) {
      bestDist = d;
      best = nodes[i];
    }
  }
  return best.id;
}

/**
 * Interactive Camera Snapshot Modal so users can walk to a spot in their real house,
 * aim their rear camera, and attach a lightweight JPEG reference thumbnail to any spot/item.
 */
function CameraCaptureModal({ title, onCapture, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [status, setStatus] = useState(() =>
    typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia
      ? 'requesting'
      : 'unavailable'
  );

  useEffect(() => {
    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      return undefined;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 960 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setStatus('live');
      })
      .catch(() => {
        if (!cancelled) setStatus('denied');
      });

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleSnap = () => {
    const dataUrl = captureVideoSnapshot(videoRef.current, 420, 0.62);
    if (dataUrl) onCapture(dataUrl);
  };

  return (
    <div className="cam-modal-backdrop" role="dialog" aria-modal="true">
      <div className="cam-modal glass-panel">
        <div className="cam-modal-header">
          <span className="cam-modal-title">Capture Photo · {title}</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close camera">
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="cam-preview-box">
          {status === 'live' ? (
            <>
              <video ref={videoRef} playsInline muted autoPlay className="cam-preview-video" />
              <div className="cam-mini-reticle" aria-hidden="true" />
            </>
          ) : (
            <div className="cam-fallback-msg">
              {status === 'requesting'
                ? 'Requesting rear camera...'
                : 'Camera unavailable or permission denied on this device. Open the live HTTPS link on your phone to capture real room photos.'}
            </div>
          )}
        </div>

        <div className="cam-modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn-primary" disabled={status !== 'live'} onClick={handleSnap}>
            <CameraIcon size={16} />
            <span>Snap Spot</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Interactive 2D Blueprint & Spatial Room Mapper Studio.
 */
export default function RoomMapper({
  mapData,
  onChangeMap,
  onBack,
  onSimulate,
  onCreateNewMap,
}) {
  const svgRef = useRef(null);
  const fileInputRef = useRef(null);

  const [tool, setTool] = useState('rooms'); // 'rooms' | 'nodes' | 'connect' | 'furniture' | 'products'
  const [selected, setSelected] = useState(null); // { kind: 'room'|'node'|'furniture'|'product', id }
  const [connectSourceId, setConnectSourceId] = useState(null);
  const [furnKind, setFurnKind] = useState('rack');
  const [toast, setToast] = useState('');
  const [cameraTarget, setCameraTarget] = useState(null); // { kind: 'node'|'product', id, title }
  const [customProdName, setCustomProdName] = useState('');

  // Pointer drag state
  const dragRef = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => setToast(''), 2200);
  };

  const getWorldCoordsFromEvent = (e) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SVG_SIZE;
    const sy = ((e.clientY - rect.top) / rect.height) * SVG_SIZE;
    const clamp = (v) => Math.max(-WORLD_SPAN / 2 + 0.4, Math.min(WORLD_SPAN / 2 - 0.4, v));
    return {
      x: snapToGrid(clamp(toWorldX(sx)), 0.5),
      z: snapToGrid(clamp(toWorldZ(sy)), 0.5),
    };
  };

  const updateMap = (updater) => {
    onChangeMap(updater(mapData));
  };

  // --- Creation Helpers ---
  const addRoom = (x = 0, z = 0) => {
    const id = makeId('room');
    const idx = mapData.rooms.length + 1;
    const color = ROOM_COLORS[(idx - 1) % ROOM_COLORS.length].hex;
    const room = { id, name: `Room ${idx}`, x, z, width: 4, depth: 3.5, color };
    updateMap((m) => ({ ...m, rooms: [...m.rooms, room] }));
    setSelected({ kind: 'room', id });
    showToast(`Added ${room.name}`);
  };

  const addNode = (x = 0, z = 0) => {
    const id = makeId('node');
    const idx = mapData.nodes.length + 1;
    const isStart = mapData.nodes.length === 0;
    const node = {
      id,
      label: `Spot ${idx}`,
      shortLabel: `Spot ${idx}`,
      x,
      z,
      defaultYaw: 0,
      isStart,
    };
    updateMap((m) => {
      const edges = [...m.edges];
      if (m.nodes.length > 0) {
        const nearest = nearestNodeId(m.nodes, x, z);
        if (nearest) edges.push([nearest, id]);
      }
      return { ...m, nodes: [...m.nodes, node], edges };
    });
    setSelected({ kind: 'node', id });
    showToast(`Added ${node.label}`);
  };

  const addFurniture = (kind = furnKind, x = 0, z = 0) => {
    const spec = FURNITURE_CATALOG[kind] || FURNITURE_CATALOG.rack;
    const id = makeId('furn');
    const nodeId = nearestNodeId(mapData.nodes, x, z);
    const count = mapData.furniture.filter((f) => f.kind === kind).length + 1;
    const furn = {
      id,
      label: `${spec.shortLabel} ${count}`,
      kind,
      nodeId,
      x,
      z,
      length: spec.length,
      depth: spec.depth,
      height: spec.height,
      facing: '+z',
      accentColor: spec.accentColor,
      shelfHeights: [...spec.shelfHeights],
    };
    updateMap((m) => ({ ...m, furniture: [...m.furniture, furn] }));
    setSelected({ kind: 'furniture', id });
    showToast(`Placed ${furn.label}`);
  };

  const addProduct = (preset) => {
    const selectedFurn =
      selected?.kind === 'furniture'
        ? mapData.furniture.find((f) => f.id === selected.id)
        : mapData.furniture[0] || null;
    const selectedNodeId =
      selected?.kind === 'node'
        ? selected.id
        : selectedFurn?.nodeId || mapData.nodes[0]?.id || null;

    if (!selectedNodeId) {
      showToast('Add a Spot (node) first!');
      return;
    }

    const id = makeId('prod');
    const furn = selectedFurn;
    const shelfLevel = furn ? Math.min(1, (furn.shelfHeights?.length || 1) - 1) : 0;
    const prod = {
      id,
      name: preset.name,
      brand: preset.brand || 'Item',
      category: preset.category || (furn ? furn.label : 'Home'),
      nodeId: selectedNodeId,
      furnitureId: furn ? furn.id : null,
      shelf: furn ? (furn.shelfHeights?.length > 1 ? `Shelf ${shelfLevel + 1}` : 'Top Surface') : 'Spot Pin',
      shelfLevel,
      slot: 'Center',
      slotOffset: 0,
      price: preset.price ?? 0,
      unit: preset.unit || 'Unit',
      stock: preset.stock ?? 1,
      visionPredicted: preset.stock ?? 1,
      color: preset.color || '#e6f4f1',
      bandColor: preset.bandColor || '#0e7490',
      boxSize: { ...DEFAULT_BOX_SIZE },
    };
    updateMap((m) => ({ ...m, products: [...m.products, prod] }));
    setSelected({ kind: 'product', id });
    showToast(`Pinned ${prod.name}`);
  };

  const toggleEdge = (aId, bId) => {
    if (!aId || !bId || aId === bId) return;
    updateMap((m) => {
      const idx = m.edges.findIndex(
        ([u, v]) => (u === aId && v === bId) || (u === bId && v === aId)
      );
      if (idx >= 0) {
        return { ...m, edges: m.edges.filter((_, i) => i !== idx) };
      }
      return { ...m, edges: [...m.edges, [aId, bId]] };
    });
  };

  const handleAutoConnect = () => {
    if (mapData.nodes.length < 2) {
      showToast('Add at least 2 spots first');
      return;
    }
    // Minimum spanning tree (Prim's) to guarantee every spot is cleanly reachable
    const connected = [mapData.nodes[0].id];
    const remaining = mapData.nodes.slice(1).map((n) => n.id);
    const edges = [];

    while (remaining.length > 0) {
      let bestPair = null;
      let bestDist = Infinity;
      for (const cId of connected) {
        const c = mapData.nodes.find((n) => n.id === cId);
        for (const rId of remaining) {
          const r = mapData.nodes.find((n) => n.id === rId);
          const d = Math.hypot(r.x - c.x, r.z - c.z);
          if (d < bestDist) {
            bestDist = d;
            bestPair = [cId, rId];
          }
        }
      }
      if (!bestPair) break;
      edges.push(bestPair);
      connected.push(bestPair[1]);
      const remIdx = remaining.indexOf(bestPair[1]);
      remaining.splice(remIdx, 1);
    }

    updateMap((m) => ({ ...m, edges }));
    showToast(`Auto-linked ${edges.length} walkable paths`);
  };

  // --- Pointer Interactions on Canvas ---
  const handleCanvasPointerDown = (e) => {
    if (e.target.closest('[data-draggable="true"]')) return;
    const { x, z } = getWorldCoordsFromEvent(e);
    if (tool === 'rooms') {
      // Deselect when clicking empty area in room mode
      setSelected(null);
    } else if (tool === 'nodes') {
      addNode(x, z);
    } else if (tool === 'furniture') {
      addFurniture(furnKind, x, z);
    } else if (tool === 'connect') {
      setConnectSourceId(null);
    } else {
      setSelected(null);
    }
  };

  const handleItemPointerDown = (e, kind, id) => {
    e.stopPropagation();
    if (tool === 'connect' && kind === 'node') {
      if (!connectSourceId) {
        setConnectSourceId(id);
        setSelected({ kind: 'node', id });
      } else if (connectSourceId === id) {
        setConnectSourceId(null);
      } else {
        toggleEdge(connectSourceId, id);
        setConnectSourceId(null);
        showToast('Updated path link');
      }
      return;
    }

    setSelected({ kind, id });
    if (kind === 'room' || kind === 'node' || kind === 'furniture') {
      dragRef.current = { kind, id };
      try {
        svgRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleCanvasPointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const { x, z } = getWorldCoordsFromEvent(e);
    if (drag.kind === 'room') {
      updateMap((m) => ({
        ...m,
        rooms: m.rooms.map((r) => (r.id === drag.id ? { ...r, x, z } : r)),
      }));
    } else if (drag.kind === 'node') {
      updateMap((m) => ({
        ...m,
        nodes: m.nodes.map((n) => (n.id === drag.id ? { ...n, x, z } : n)),
      }));
    } else if (drag.kind === 'furniture') {
      updateMap((m) => ({
        ...m,
        furniture: m.furniture.map((f) =>
          f.id === drag.id
            ? { ...f, x, z, nodeId: nearestNodeId(m.nodes, x, z) || f.nodeId }
            : f
        ),
      }));
    }
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
  };

  // --- Delete / Mutate Selected ---
  const deleteSelected = () => {
    if (!selected) return;
    const { kind, id } = selected;
    if (kind === 'room') {
      updateMap((m) => ({ ...m, rooms: m.rooms.filter((r) => r.id !== id) }));
    } else if (kind === 'node') {
      if (mapData.nodes.length <= 1) {
        showToast('Keep at least 1 spot in your map');
        return;
      }
      updateMap((m) => {
        const nodes = m.nodes.filter((n) => n.id !== id);
        if (!nodes.some((n) => n.isStart) && nodes[0]) nodes[0] = { ...nodes[0], isStart: true };
        return {
          ...m,
          nodes,
          edges: m.edges.filter(([a, b]) => a !== id && b !== id),
          furniture: m.furniture.map((f) =>
            f.nodeId === id ? { ...f, nodeId: nodes[0]?.id || null } : f
          ),
          products: m.products.map((p) =>
            p.nodeId === id ? { ...p, nodeId: nodes[0]?.id || null } : p
          ),
        };
      });
    } else if (kind === 'furniture') {
      updateMap((m) => ({
        ...m,
        furniture: m.furniture.filter((f) => f.id !== id),
        products: m.products.map((p) =>
          p.furnitureId === id ? { ...p, furnitureId: null } : p
        ),
      }));
    } else if (kind === 'product') {
      updateMap((m) => ({ ...m, products: m.products.filter((p) => p.id !== id) }));
    }
    setSelected(null);
    showToast('Removed');
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(String(reader.result));
        const res = validateImportedMap(json);
        if (!res.valid) {
          showToast(res.error);
          return;
        }
        onChangeMap(res.map);
        setSelected(null);
        showToast(`Imported "${res.map.name}"`);
      } catch {
        showToast('Invalid JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePhotoCaptured = (dataUrl) => {
    if (!cameraTarget) return;
    if (cameraTarget.kind === 'node') {
      updateMap((m) => ({
        ...m,
        nodes: m.nodes.map((n) => (n.id === cameraTarget.id ? { ...n, photo: dataUrl } : n)),
      }));
    } else if (cameraTarget.kind === 'product') {
      updateMap((m) => ({
        ...m,
        products: m.products.map((p) =>
          p.id === cameraTarget.id ? { ...p, photo: dataUrl } : p
        ),
      }));
    }
    setCameraTarget(null);
    showToast('Photo saved to spot');
  };

  // Current selected entity object
  const selectedEntity = useMemo(() => {
    if (!selected) return null;
    if (selected.kind === 'room') return mapData.rooms.find((r) => r.id === selected.id) || null;
    if (selected.kind === 'node') return mapData.nodes.find((n) => n.id === selected.id) || null;
    if (selected.kind === 'furniture') return mapData.furniture.find((f) => f.id === selected.id) || null;
    if (selected.kind === 'product') return mapData.products.find((p) => p.id === selected.id) || null;
    return null;
  }, [selected, mapData]);

  // Grid line ticks
  const gridTicks = [];
  for (let m = -WORLD_SPAN / 2; m <= WORLD_SPAN / 2; m += 1) {
    gridTicks.push(m);
  }

  return (
    <section className="mapper-shell" aria-label="Room and house map builder">
      {/* Top Header */}
      <header className="mapper-topbar glass-panel">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Back to search">
          <ChevronLeftIcon size={19} />
        </button>

        <div className="mapper-title-wrap">
          <input
            type="text"
            className="mapper-name-input"
            value={mapData.name}
            onChange={(e) => updateMap((m) => ({ ...m, name: e.target.value }))}
            aria-label="Map name"
            placeholder="My House Map"
          />
          <span className="mapper-stats">
            {mapData.rooms.length} rooms · {mapData.nodes.length} spots · {mapData.products.length} items
          </span>
        </div>

        <div className="mapper-top-actions">
          <button
            type="button"
            className="icon-btn"
            title="New blank room map"
            onClick={() => {
              const blank = createBlankHomeMap('My Room');
              onCreateNewMap(blank);
              setSelected({ kind: 'room', id: blank.rooms[0].id });
              showToast('Started blank room map');
            }}
          >
            <PlusIcon size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Export map JSON"
            onClick={() => {
              downloadMapJson(mapData);
              showToast('Exported JSON');
            }}
          >
            <DownloadIcon size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Import map JSON"
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadIcon size={16} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={handleImportFile}
          />
          <button
            id="btn-mapper-simulate"
            type="button"
            className="btn-sim-pill"
            onClick={onSimulate}
          >
            <PlayIcon size={13} />
            <span>3D Nav</span>
          </button>
        </div>
      </header>

      {/* Mode Switcher Tabs */}
      <nav className="mapper-tabs" role="tablist" aria-label="Mapping tools">
        {TOOLS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            id={`mapper-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tool === id}
            className={`mapper-tab ${tool === id ? 'active' : ''}`}
            onClick={() => {
              setTool(id);
              setConnectSourceId(null);
            }}
          >
            <Icon size={15} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Interactive Blueprint Canvas */}
      <div className="mapper-canvas-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
          className="mapper-svg"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
        >
          {/* Major 1m Grid Lines */}
          {gridTicks.map((m) => (
            <g key={m}>
              <line
                x1={toSvgX(m)}
                y1={0}
                x2={toSvgX(m)}
                y2={SVG_SIZE}
                stroke={m === 0 ? 'rgba(34,211,238,0.22)' : 'rgba(148,163,184,0.10)'}
                strokeWidth={m === 0 ? 1.4 : 1}
              />
              <line
                x1={0}
                y1={toSvgY(m)}
                x2={SVG_SIZE}
                y2={toSvgY(m)}
                stroke={m === 0 ? 'rgba(34,211,238,0.22)' : 'rgba(148,163,184,0.10)'}
                strokeWidth={m === 0 ? 1.4 : 1}
              />
            </g>
          ))}

          {/* Rooms / Zones */}
          {mapData.rooms.map((room) => {
            const w = room.width * PX_PER_M;
            const h = room.depth * PX_PER_M;
            const rx = toSvgX(room.x) - w / 2;
            const ry = toSvgY(room.z) - h / 2;
            const isSel = selected?.kind === 'room' && selected.id === room.id;

            return (
              <g
                key={room.id}
                data-draggable="true"
                onPointerDown={(e) => handleItemPointerDown(e, 'room', room.id)}
                style={{ cursor: 'move' }}
              >
                <rect
                  x={rx}
                  y={ry}
                  width={w}
                  height={h}
                  rx="8"
                  fill={`${room.color || '#22d3ee'}1A`}
                  stroke={isSel ? '#ffffff' : room.color || '#22d3ee'}
                  strokeWidth={isSel ? 2.5 : 1.5}
                />
                <text
                  x={toSvgX(room.x)}
                  y={ry + 16}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="700"
                  fill={room.color || '#67e8f9'}
                  fontFamily="Inter, sans-serif"
                  pointerEvents="none"
                >
                  {room.name}
                </text>
                <text
                  x={toSvgX(room.x)}
                  y={ry + 28}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#94a3b8"
                  fontFamily="JetBrains Mono, monospace"
                  pointerEvents="none"
                >
                  {room.width.toFixed(1)}×{room.depth.toFixed(1)}m
                </text>
              </g>
            );
          })}

          {/* Walkable Path Edges */}
          {mapData.edges.map(([aId, bId]) => {
            const a = mapData.nodes.find((n) => n.id === aId);
            const b = mapData.nodes.find((n) => n.id === bId);
            if (!a || !b) return null;
            return (
              <line
                key={`${aId}-${bId}`}
                x1={toSvgX(a.x)}
                y1={toSvgY(a.z)}
                x2={toSvgX(b.x)}
                y2={toSvgY(b.z)}
                stroke="rgba(34, 211, 238, 0.72)"
                strokeWidth="3"
                strokeDasharray="6 5"
                strokeLinecap="round"
                pointerEvents="none"
              />
            );
          })}

          {/* Furniture / Surfaces / Racks */}
          {mapData.furniture.map((furn) => {
            const isZLen = furn.facing === '+x' || furn.facing === '-x';
            const fw = (isZLen ? furn.depth : furn.length) * PX_PER_M;
            const fh = (isZLen ? furn.length : furn.depth) * PX_PER_M;
            const fx = toSvgX(furn.x) - fw / 2;
            const fy = toSvgY(furn.z) - fh / 2;
            const isSel = selected?.kind === 'furniture' && selected.id === furn.id;
            const prodCount = mapData.products.filter((p) => p.furnitureId === furn.id).length;

            // Front edge indicator line
            let frontLine = { x1: fx, y1: fy + fh, x2: fx + fw, y2: fy + fh };
            if (furn.facing === '-z') frontLine = { x1: fx, y1: fy, x2: fx + fw, y2: fy };
            else if (furn.facing === '+x') frontLine = { x1: fx + fw, y1: fy, x2: fx + fw, y2: fy + fh };
            else if (furn.facing === '-x') frontLine = { x1: fx, y1: fy, x2: fx, y2: fy + fh };

            return (
              <g
                key={furn.id}
                data-draggable="true"
                onPointerDown={(e) => handleItemPointerDown(e, 'furniture', furn.id)}
                style={{ cursor: 'move' }}
              >
                <rect
                  x={fx}
                  y={fy}
                  width={fw}
                  height={fh}
                  rx="4"
                  fill="rgba(15, 29, 44, 0.92)"
                  stroke={isSel ? '#ffffff' : furn.accentColor || '#38bdf8'}
                  strokeWidth={isSel ? 2.4 : 1.4}
                />
                <line
                  {...frontLine}
                  stroke={furn.accentColor || '#22d3ee'}
                  strokeWidth="3.5"
                />
                <text
                  x={toSvgX(furn.x)}
                  y={toSvgY(furn.z) + 3}
                  textAnchor="middle"
                  fontSize="8.8"
                  fontWeight="600"
                  fill="#e2e8f0"
                  fontFamily="Inter, sans-serif"
                  pointerEvents="none"
                >
                  {furn.label.slice(0, 12)}
                </text>
                {prodCount > 0 && (
                  <g pointerEvents="none">
                    <circle
                      cx={fx + fw - 4}
                      cy={fy + 4}
                      r="8"
                      fill="#10b981"
                      stroke="#071019"
                      strokeWidth="1.5"
                    />
                    <text
                      x={fx + fw - 4}
                      y={fy + 7}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="#042117"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {prodCount}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Waypoint Nodes */}
          {mapData.nodes.map((node) => {
            const cx = toSvgX(node.x);
            const cy = toSvgY(node.z);
            const isSel = selected?.kind === 'node' && selected.id === node.id;
            const isLinkSrc = connectSourceId === node.id;

            return (
              <g
                key={node.id}
                data-draggable="true"
                onPointerDown={(e) => handleItemPointerDown(e, 'node', node.id)}
                style={{ cursor: tool === 'connect' ? 'pointer' : 'move' }}
              >
                {(node.isStart || isLinkSrc) && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="15"
                    fill={isLinkSrc ? 'rgba(245,158,11,0.28)' : 'rgba(16,185,129,0.22)'}
                    stroke={isLinkSrc ? '#f59e0b' : '#10b981'}
                    strokeWidth="2"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSel ? 10 : 8.5}
                  fill={node.isStart ? '#10b981' : isSel ? '#ffffff' : '#22d3ee'}
                  stroke="#071019"
                  strokeWidth="2"
                />
                {node.photo && (
                  <circle cx={cx + 8} cy={cy - 8} r="4.5" fill="#f59e0b" stroke="#071019" strokeWidth="1" />
                )}
                <text
                  x={cx}
                  y={cy + 20}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fill="#f8fafc"
                  fontFamily="Inter, sans-serif"
                  pointerEvents="none"
                >
                  {node.shortLabel || node.label}
                </text>
              </g>
            );
          })}
        </svg>

        {toast && (
          <div className="mapper-toast" role="status">
            <CheckCircleIcon size={14} />
            <span>{toast}</span>
          </div>
        )}

        <div className="mapper-grid-badge">14m × 14m · 1m grid</div>
      </div>

      {/* Bottom Contextual Inspector Drawer */}
      <div className="mapper-inspector glass-panel">
        {/* ROOMS TOOL */}
        {tool === 'rooms' && (
          <div className="inspector-body">
            {selectedEntity && selected?.kind === 'room' ? (
              <>
                <div className="inspector-row">
                  <input
                    type="text"
                    className="inspector-input"
                    value={selectedEntity.name}
                    onChange={(e) =>
                      updateMap((m) => ({
                        ...m,
                        rooms: m.rooms.map((r) =>
                          r.id === selectedEntity.id ? { ...r, name: e.target.value } : r
                        ),
                      }))
                    }
                    placeholder="Room name"
                  />
                  <button type="button" className="icon-btn danger" onClick={deleteSelected} aria-label="Delete room">
                    <TrashIcon />
                  </button>
                </div>

                <div className="inspector-controls-grid">
                  <label className="mini-field">
                    <span>Width (m)</span>
                    <div className="mini-stepper">
                      <button
                        type="button"
                        onClick={() =>
                          updateMap((m) => ({
                            ...m,
                            rooms: m.rooms.map((r) =>
                              r.id === selectedEntity.id
                                ? { ...r, width: Math.max(1.5, +(r.width - 0.5).toFixed(1)) }
                                : r
                            ),
                          }))
                        }
                      >
                        <MinusIcon size={12} />
                      </button>
                      <strong>{selectedEntity.width.toFixed(1)}</strong>
                      <button
                        type="button"
                        onClick={() =>
                          updateMap((m) => ({
                            ...m,
                            rooms: m.rooms.map((r) =>
                              r.id === selectedEntity.id
                                ? { ...r, width: Math.min(12, +(r.width + 0.5).toFixed(1)) }
                                : r
                            ),
                          }))
                        }
                      >
                        <PlusIcon size={12} />
                      </button>
                    </div>
                  </label>

                  <label className="mini-field">
                    <span>Depth (m)</span>
                    <div className="mini-stepper">
                      <button
                        type="button"
                        onClick={() =>
                          updateMap((m) => ({
                            ...m,
                            rooms: m.rooms.map((r) =>
                              r.id === selectedEntity.id
                                ? { ...r, depth: Math.max(1.5, +(r.depth - 0.5).toFixed(1)) }
                                : r
                            ),
                          }))
                        }
                      >
                        <MinusIcon size={12} />
                      </button>
                      <strong>{selectedEntity.depth.toFixed(1)}</strong>
                      <button
                        type="button"
                        onClick={() =>
                          updateMap((m) => ({
                            ...m,
                            rooms: m.rooms.map((r) =>
                              r.id === selectedEntity.id
                                ? { ...r, depth: Math.min(12, +(r.depth + 0.5).toFixed(1)) }
                                : r
                            ),
                          }))
                        }
                      >
                        <PlusIcon size={12} />
                      </button>
                    </div>
                  </label>
                </div>

                <div className="color-swatches-row">
                  {ROOM_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`color-dot ${selectedEntity.color === c.hex ? 'active' : ''}`}
                      style={{ backgroundColor: c.hex }}
                      aria-label={c.label}
                      onClick={() =>
                        updateMap((m) => ({
                          ...m,
                          rooms: m.rooms.map((r) =>
                            r.id === selectedEntity.id ? { ...r, color: c.hex } : r
                          ),
                        }))
                      }
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="inspector-empty-row">
                <span className="inspector-hint">Drag rooms to arrange your floorplan, or add a new room.</span>
                <button type="button" className="btn-primary btn-compact" onClick={() => addRoom(0, 0)}>
                  <PlusIcon size={15} />
                  <span>Add Room</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* NODES / SPOTS TOOL */}
        {tool === 'nodes' && (
          <div className="inspector-body">
            {selectedEntity && selected?.kind === 'node' ? (
              <>
                <div className="inspector-row">
                  <input
                    type="text"
                    className="inspector-input"
                    value={selectedEntity.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateMap((m) => ({
                        ...m,
                        nodes: m.nodes.map((n) =>
                          n.id === selectedEntity.id
                            ? { ...n, label: val, shortLabel: val.slice(0, 12) }
                            : n
                        ),
                      }));
                    }}
                    placeholder="Spot name (e.g. Kitchen Door)"
                  />
                  <button
                    type="button"
                    className="icon-btn"
                    title="Snap real photo of this spot"
                    onClick={() =>
                      setCameraTarget({
                        kind: 'node',
                        id: selectedEntity.id,
                        title: selectedEntity.label,
                      })
                    }
                  >
                    <CameraIcon size={15} />
                  </button>
                  <button type="button" className="icon-btn danger" onClick={deleteSelected} aria-label="Delete spot">
                    <TrashIcon />
                  </button>
                </div>

                <div className="inspector-actions-inline">
                  <button
                    type="button"
                    className={`chip-toggle ${selectedEntity.isStart ? 'active' : ''}`}
                    onClick={() =>
                      updateMap((m) => ({
                        ...m,
                        nodes: m.nodes.map((n) => ({
                          ...n,
                          isStart: n.id === selectedEntity.id,
                        })),
                      }))
                    }
                  >
                    {selectedEntity.isStart ? '✓ Start Point (Entrance)' : 'Set as Start Point'}
                  </button>
                  {selectedEntity.photo && (
                    <span className="photo-saved-badge">Photo attached</span>
                  )}
                </div>
              </>
            ) : (
              <div className="inspector-empty-row">
                <span className="inspector-hint">Tap anywhere on the floor grid to drop a walkable spot.</span>
                <button type="button" className="btn-secondary btn-compact" onClick={() => addNode(0, 0)}>
                  <PlusIcon size={15} />
                  <span>Add Spot</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* CONNECT PATHS TOOL */}
        {tool === 'connect' && (
          <div className="inspector-body">
            <div className="inspector-empty-row">
              <span className="inspector-hint">
                {connectSourceId
                  ? 'Now tap a second spot to connect or unlink the path.'
                  : 'Tap two spots to link/unlink walkable paths, or auto-link all.'}
              </span>
              <button type="button" className="btn-primary btn-compact" onClick={handleAutoConnect}>
                <LinkIcon size={14} />
                <span>Auto-Link</span>
              </button>
            </div>
          </div>
        )}

        {/* FURNITURE TOOL */}
        {tool === 'furniture' && (
          <div className="inspector-body">
            <div className="chip-scroll-row">
              {Object.entries(FURNITURE_CATALOG).map(([key, spec]) => (
                <button
                  key={key}
                  type="button"
                  className={`filter-chip ${furnKind === key ? 'active' : ''}`}
                  onClick={() => setFurnKind(key)}
                >
                  {spec.shortLabel}
                </button>
              ))}
            </div>

            {selectedEntity && selected?.kind === 'furniture' ? (
              <div className="inspector-row">
                <input
                  type="text"
                  className="inspector-input"
                  value={selectedEntity.label}
                  onChange={(e) =>
                    updateMap((m) => ({
                      ...m,
                      furniture: m.furniture.map((f) =>
                        f.id === selectedEntity.id ? { ...f, label: e.target.value } : f
                      ),
                    }))
                  }
                  placeholder="Furniture label"
                />
                <button
                  type="button"
                  className="chip-toggle"
                  onClick={() =>
                    updateMap((m) => ({
                      ...m,
                      furniture: m.furniture.map((f) => {
                        if (f.id !== selectedEntity.id) return f;
                        const nextIdx = (FACING_ORDER.indexOf(f.facing) + 1) % FACING_ORDER.length;
                        return { ...f, facing: FACING_ORDER[nextIdx] };
                      }),
                    }))
                  }
                  title="Rotate front side"
                >
                  <RotateIcon size={13} />
                  <span>{FACING_LABEL[selectedEntity.facing] || 'South'}</span>
                </button>
                <button type="button" className="icon-btn danger" onClick={deleteSelected} aria-label="Delete furniture">
                  <TrashIcon />
                </button>
              </div>
            ) : (
              <div className="inspector-empty-row">
                <span className="inspector-hint">
                  Pick a type above and tap the map to place a {FURNITURE_CATALOG[furnKind]?.label}.
                </span>
                <button
                  type="button"
                  className="btn-primary btn-compact"
                  onClick={() => addFurniture(furnKind, 0, 0)}
                >
                  <PlusIcon size={14} />
                  <span>Place {FURNITURE_CATALOG[furnKind]?.shortLabel}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* PRODUCTS / ITEMS TOOL */}
        {tool === 'products' && (
          <div className="inspector-body">
            <div className="inspector-row">
              <input
                type="text"
                className="inspector-input"
                placeholder="Custom item name (e.g. Coffee Jar)"
                value={customProdName}
                onChange={(e) => setCustomProdName(e.target.value)}
              />
              <button
                type="button"
                className="btn-primary btn-compact"
                disabled={!customProdName.trim()}
                onClick={() => {
                  addProduct({
                    name: customProdName.trim(),
                    brand: 'Home',
                    category: 'Custom',
                    price: 0,
                    stock: 2,
                  });
                  setCustomProdName('');
                }}
              >
                <PlusIcon size={14} />
                <span>Pin</span>
              </button>
            </div>

            <div className="chip-scroll-row" aria-label="Quick product presets">
              {QUICK_PRODUCT_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  className="filter-chip"
                  onClick={() => addProduct(preset)}
                >
                  + {preset.name}
                </button>
              ))}
            </div>

            {mapData.products.length > 0 && (
              <div className="mapped-products-mini">
                {mapData.products.map((prod) => {
                  const furn = mapData.furniture.find((f) => f.id === prod.furnitureId);
                  const node = mapData.nodes.find((n) => n.id === prod.nodeId);
                  const isSel = selected?.kind === 'product' && selected.id === prod.id;
                  return (
                    <div
                      key={prod.id}
                      className={`mapped-item-row ${isSel ? 'selected' : ''}`}
                      onClick={() => setSelected({ kind: 'product', id: prod.id })}
                    >
                      <div className="mapped-item-info">
                        <strong>{prod.name}</strong>
                        <span>
                          {furn ? furn.label : node?.shortLabel || 'Spot'} · {prod.shelf}
                        </span>
                      </div>
                      <div className="mapped-item-actions">
                        <button
                          type="button"
                          className="icon-btn-sm"
                          title="Snap reference photo"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCameraTarget({ kind: 'product', id: prod.id, title: prod.name });
                          }}
                        >
                          <CameraIcon size={13} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn-sm danger"
                          aria-label="Delete item"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateMap((m) => ({
                              ...m,
                              products: m.products.filter((p) => p.id !== prod.id),
                            }));
                            if (selected?.id === prod.id) setSelected(null);
                          }}
                        >
                          <TrashIcon size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {selectedEntity && selected?.kind === 'product' && (
              <div className="inspector-row" style={{ marginTop: 4 }}>
                <select
                  className="inspector-select"
                  value={selectedEntity.furnitureId || ''}
                  onChange={(e) => {
                    const fId = e.target.value || null;
                    const furn = mapData.furniture.find((f) => f.id === fId);
                    updateMap((m) => ({
                      ...m,
                      products: m.products.map((p) =>
                        p.id === selectedEntity.id
                          ? {
                              ...p,
                              furnitureId: fId,
                              nodeId: furn?.nodeId || p.nodeId,
                              category: furn?.label || p.category,
                            }
                          : p
                      ),
                    }));
                  }}
                >
                  <option value="">Floating at Spot</option>
                  {mapData.furniture.map((f) => (
                    <option key={f.id} value={f.id}>
                      On {f.label}
                    </option>
                  ))}
                </select>
                <select
                  className="inspector-select"
                  value={selectedEntity.nodeId || ''}
                  onChange={(e) =>
                    updateMap((m) => ({
                      ...m,
                      products: m.products.map((p) =>
                        p.id === selectedEntity.id ? { ...p, nodeId: e.target.value } : p
                      ),
                    }))
                  }
                >
                  {mapData.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      Walk to: {n.shortLabel || n.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {cameraTarget && (
        <CameraCaptureModal
          title={cameraTarget.title}
          onCapture={handlePhotoCaptured}
          onClose={() => setCameraTarget(null)}
        />
      )}
    </section>
  );
}
