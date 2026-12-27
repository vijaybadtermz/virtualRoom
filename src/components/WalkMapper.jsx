import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  QUICK_PRODUCT_PRESETS,
  DEFAULT_BOX_SIZE,
  FURNITURE_CATALOG,
} from '../storeData';
import { makeId, captureVideoSnapshot } from '../utils/mapStorage';
import {
  CameraIcon,
  CloseIcon,
  CheckCircleIcon,
  MapPinIcon,
  ChevronLeftIcon,
  PlusIcon,
  MinusIcon,
  ArrowUpIcon,
  ArrowLeftTurnIcon,
  ArrowRightTurnIcon,
} from './Icons';

const START_CHIPS = ['Main Door', 'Hall', 'My Room', 'Entrance'];
const SPOT_CHIPS = ['Living Room', 'Kitchen', 'Fridge', 'Table', 'Shelf', 'Bedroom', 'Cupboard', 'Bathroom'];
const STEP_METERS = 0.7;

/**
 * Simple Walk-and-Capture Camera Mapper.
 * Users pick a starting point, open their camera, walk to each place, and tap
 * "+ Save Spot" — paths, rooms, furniture, and real photos are built automatically!
 */
export default function WalkMapper({
  existingMapName = 'My House',
  onComplete,
  onCancel,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Sub-steps: 'setup' -> 'walking' -> (inline save sheet)
  const [stage, setStage] = useState('setup');
  const [mapName, setMapName] = useState(existingMapName || 'My House');
  const [startLabel, setStartLabel] = useState('Main Door');

  // Camera state
  const [camStatus, setCamStatus] = useState(() =>
    typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia
      ? 'requesting'
      : 'unavailable'
  );
  const [useDemoFeed, setUseDemoFeed] = useState(false);

  // Sensor / Manual walk state (relative to last saved spot)
  const [headingDeg, setHeadingDeg] = useState(0); // 0 = North (-Z), 90 = East (+X), 180 = South (+Z), 270 = West (-X)
  const [stepsSinceLast, setStepsSinceLast] = useState(4); // friendly default ~2.8m if user doesn't have motion sensor
  const [sensorActive, setSensorActive] = useState(false);
  const lastStepTimeRef = useRef(0);

  // Live captured path
  const [spots, setSpots] = useState([]); // [{ id, label, x, z, yaw, photo, isStart, item }]

  // Inline Save Spot sheet
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingPhoto, setPendingPhoto] = useState(null);
  const [spotName, setSpotName] = useState('Kitchen');
  const [itemName, setItemName] = useState('');
  const [selectedPreset, setSelectedPreset] = useState(null);

  // Start rear camera when entering walking stage
  useEffect(() => {
    if (stage !== 'walking' || useDemoFeed) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      return undefined;
    }

    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      return undefined;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      })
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
        setCamStatus('live');
      })
      .catch(() => {
        if (!cancelled) {
          setCamStatus('denied');
          setUseDemoFeed(true);
        }
      });

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [stage, useDemoFeed]);

  // Lightweight DeviceOrientation + DeviceMotion step counter (optional enhancement)
  const enableSensors = async () => {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        await DeviceOrientationEvent.requestPermission();
      }
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        await DeviceMotionEvent.requestPermission();
      }
      setSensorActive(true);
    } catch {
      setSensorActive(false);
    }
  };

  useEffect(() => {
    if (stage !== 'walking' || !sensorActive) return undefined;

    const onOrient = (e) => {
      // alpha is CCW on Android, webkitCompassHeading is CW on iOS
      if (typeof e.webkitCompassHeading === 'number') {
        setHeadingDeg(Math.round(e.webkitCompassHeading));
      } else if (typeof e.alpha === 'number') {
        setHeadingDeg(Math.round((360 - e.alpha) % 360));
      }
    };

    const onMotion = (e) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
      const now = performance.now();
      // Simple peak peak threshold for walking steps
      if (mag > 12.2 && now - lastStepTimeRef.current > 420) {
        lastStepTimeRef.current = now;
        setStepsSinceLast((s) => s + 1);
      }
    };

    window.addEventListener('deviceorientation', onOrient);
    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('deviceorientation', onOrient);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [stage, sensorActive]);

  // Compute live preview next position
  const nextSpotCoords = useMemo(() => {
    if (spots.length === 0) return { x: 0, z: 0 };
    const prev = spots[spots.length - 1];
    const dist = Math.max(1.2, +(stepsSinceLast * STEP_METERS).toFixed(1));
    const rad = (headingDeg * Math.PI) / 180;
    return {
      x: +(prev.x + Math.sin(rad) * dist).toFixed(2),
      z: +(prev.z - Math.cos(rad) * dist).toFixed(2),
    };
  }, [spots, headingDeg, stepsSinceLast]);

  const handleStartWalking = () => {
    const startSpot = {
      id: makeId('node'),
      label: startLabel.trim() || 'Main Door',
      x: 0,
      z: 0,
      yaw: 0,
      photo: null,
      isStart: true,
      item: null,
    };
    setSpots([startSpot]);
    setHeadingDeg(0);
    setStepsSinceLast(4);
    setStage('walking');
    // Best-effort sensor attach on Android/browsers that don't require modal prompt
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission !== 'function'
    ) {
      setSensorActive(true);
    }
  };

  const openSaveSheet = () => {
    const snap = useDemoFeed ? null : captureVideoSnapshot(videoRef.current, 420, 0.62);
    setPendingPhoto(snap);
    setSpotName(SPOT_CHIPS[spots.length % SPOT_CHIPS.length]);
    setItemName('');
    setSelectedPreset(null);
    setSheetOpen(true);
  };

  const handleConfirmSpot = () => {
    const cleanName = spotName.trim() || `Spot ${spots.length + 1}`;
    const itemLabel = itemName.trim() || selectedPreset?.name || '';
    const newSpot = {
      id: makeId('node'),
      label: cleanName,
      x: nextSpotCoords.x,
      z: nextSpotCoords.z,
      yaw: (-headingDeg * Math.PI) / 180,
      photo: pendingPhoto,
      isStart: false,
      item: itemLabel
        ? {
            name: itemLabel,
            brand: selectedPreset?.brand || 'Home',
            category: cleanName,
            price: selectedPreset?.price ?? 0,
            unit: selectedPreset?.unit || 'Unit',
            stock: selectedPreset?.stock ?? 1,
            color: selectedPreset?.color || '#e6f4f1',
            bandColor: selectedPreset?.bandColor || '#0e7490',
          }
        : null,
    };

    setSpots((prev) => [...prev, newSpot]);
    setStepsSinceLast(4);
    setPendingPhoto(null);
    setSheetOpen(false);
  };

  const handleUndoSpot = () => {
    if (spots.length <= 1) return;
    setSpots((prev) => prev.slice(0, -1));
  };

  // Turn relative heading easily without needing compass hardware
  const rotateHeading = (deltaDeg) => {
    setHeadingDeg((d) => (d + deltaDeg + 360) % 360);
  };

  // Convert walked spots into a complete, ready-to-navigate 3D MapData object
  const handleFinish = () => {
    const nodes = spots.map((s) => ({
      id: s.id,
      label: s.label,
      shortLabel: s.label.slice(0, 12),
      x: s.x,
      z: s.z,
      defaultYaw: s.yaw || 0,
      isStart: s.isStart,
      photo: s.photo || undefined,
    }));

    const edges = [];
    for (let i = 0; i < spots.length - 1; i++) {
      edges.push([spots[i].id, spots[i + 1].id]);
    }

    // Auto-create soft room zones & light furniture anchors for each spot
    const rooms = spots.map((s, idx) => ({
      id: makeId('room'),
      name: s.label,
      x: s.x,
      z: s.z,
      width: 2.8,
      depth: 2.6,
      color: s.isStart ? '#10b981' : idx % 2 === 0 ? '#22d3ee' : '#38bdf8',
    }));

    const furniture = [];
    const products = [];

    spots.forEach((s) => {
      if (!s.item) return;
      const lower = s.label.toLowerCase();
      const kind = lower.includes('fridge')
        ? 'fridge'
        : lower.includes('table')
        ? 'table'
        : lower.includes('cupboard') || lower.includes('wardrobe')
        ? 'cupboard'
        : lower.includes('counter') || lower.includes('kitchen')
        ? 'counter'
        : 'rack';
      const spec = FURNITURE_CATALOG[kind] || FURNITURE_CATALOG.rack;
      const furnId = makeId('furn');

      // Place furniture slightly ahead along user's facing direction at that spot
      const fDist = 1.1;
      const fx = +(s.x - Math.sin(s.yaw || 0) * fDist).toFixed(2);
      const fz = +(s.z - Math.cos(s.yaw || 0) * fDist).toFixed(2);

      furniture.push({
        id: furnId,
        label: s.label,
        kind,
        nodeId: s.id,
        x: fx,
        z: fz,
        length: Math.min(1.6, spec.length),
        depth: spec.depth,
        height: spec.height,
        facing: '+z',
        accentColor: spec.accentColor,
        shelfHeights: [...spec.shelfHeights],
      });

      const shelfLevel = spec.shelfHeights.length > 1 ? 1 : 0;
      products.push({
        id: makeId('prod'),
        name: s.item.name,
        brand: s.item.brand,
        category: s.label,
        nodeId: s.id,
        furnitureId: furnId,
        shelf: spec.shelfHeights.length > 1 ? `Shelf ${shelfLevel + 1}` : 'Top Surface',
        shelfLevel,
        slot: 'Pinned Spot',
        slotOffset: 0,
        price: s.item.price,
        unit: s.item.unit,
        stock: s.item.stock,
        visionPredicted: s.item.stock,
        color: s.item.color,
        bandColor: s.item.bandColor,
        boxSize: { ...DEFAULT_BOX_SIZE },
        photo: s.photo || undefined,
      });
    });

    const newMap = {
      id: makeId('walkmap'),
      name: mapName.trim() || 'My House',
      type: 'home',
      eyeHeight: 1.5,
      rooms,
      nodes,
      edges,
      furniture,
      products,
    };

    onComplete(newMap);
  };

  // Mini live radar SVG path math
  const radar = useMemo(() => {
    const pts = [...spots, { id: 'preview', x: nextSpotCoords.x, z: nextSpotCoords.z }];
    let minX = -3, maxX = 3, minZ = -3, maxZ = 3;
    pts.forEach((p) => {
      if (p.x - 1 < minX) minX = p.x - 1;
      if (p.x + 1 > maxX) maxX = p.x + 1;
      if (p.z - 1 < minZ) minZ = p.z - 1;
      if (p.z + 1 > maxZ) maxZ = p.z + 1;
    });
    const span = Math.max(maxX - minX, maxZ - minZ, 4);
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const map = (x, z) => ({
      sx: 50 + ((x - cx) / span) * 76,
      sy: 50 + ((z - cz) / span) * 76,
    });
    return { map };
  }, [spots, nextSpotCoords]);

  const directionLabel =
    headingDeg < 45 || headingDeg >= 315
      ? 'Forward (N)'
      : headingDeg < 135
      ? 'Right (E)'
      : headingDeg < 225
      ? 'Back (S)'
      : 'Left (W)';

  // ==========================
  // STAGE 1: PICK STARTING SPOT
  // ==========================
  if (stage === 'setup') {
    return (
      <section className="welcome-overlay" aria-label="Walk and capture setup">
        <div className="welcome-card glass-panel">
          <div className="walk-setup-header">
            <button type="button" className="icon-btn" onClick={onCancel} aria-label="Back">
              <ChevronLeftIcon size={18} />
            </button>
            <div>
              <h1 className="brand-title">Walk & Map House</h1>
              <p className="brand-subtitle">No drawing needed — just walk & snap spots</p>
            </div>
          </div>

          <div className="walk-steps-list">
            <div className="walk-step-item">
              <span className="walk-step-num">1</span>
              <span>Stand at your starting point (e.g. Main Door).</span>
            </div>
            <div className="walk-step-item">
              <span className="walk-step-num">2</span>
              <span>Walk to each spot with camera & tap <strong>Save Spot</strong>.</span>
            </div>
            <div className="walk-step-item">
              <span className="walk-step-num">3</span>
              <span>Paths connect automatically. Tap <strong>Finish</strong> to navigate!</span>
            </div>
          </div>

          <label className="walk-field-label">House / Map Name</label>
          <input
            type="text"
            className="inspector-input"
            style={{ marginBottom: 12 }}
            value={mapName}
            onChange={(e) => setMapName(e.target.value)}
            placeholder="My House"
          />

          <label className="walk-field-label">Where are you standing right now?</label>
          <div className="chip-scroll-row" style={{ marginBottom: 10 }}>
            {START_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                className={`filter-chip ${startLabel === c ? 'active' : ''}`}
                onClick={() => setStartLabel(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <input
            type="text"
            className="inspector-input"
            style={{ marginBottom: 16 }}
            value={startLabel}
            onChange={(e) => setStartLabel(e.target.value)}
            placeholder="Starting point name"
          />

          <button
            id="btn-start-walk-map"
            type="button"
            className="btn-primary"
            onClick={handleStartWalking}
          >
            <CameraIcon size={18} />
            <span>Open Camera & Start Mapping</span>
          </button>
        </div>
      </section>
    );
  }

  // ==========================
  // STAGE 2: LIVE CAMERA WALK
  // ==========================
  const prevSpot = spots[spots.length - 1];
  const prevPt = radar.map(prevSpot.x, prevSpot.z);
  const nextPt = radar.map(nextSpotCoords.x, nextSpotCoords.z);

  return (
    <section className="walk-cam-shell" aria-label="Live camera house mapping">
      {/* Full-screen Camera or Demo Feed */}
      <div className="walk-cam-bg">
        {useDemoFeed ? (
          <div className="demo-room-bg">
            <div className="demo-room-ceiling" />
            <div className="demo-room-lights">
              <span />
              <span />
              <span />
            </div>
            <div className="demo-room-aisle demo-aisle-left" />
            <div className="demo-room-aisle demo-aisle-right" />
            <div className="demo-room-horizon" />
            <div className="demo-room-floor" />
          </div>
        ) : (
          <video ref={videoRef} playsInline muted autoPlay className="camera-video" />
        )}
        <div className="camera-vignette" />
      </div>

      {/* Subtle Center Aim Reticle */}
      {!sheetOpen && (
        <div className="walk-reticle-center" aria-hidden="true">
          <div className="walk-reticle-ring" />
          <span className="walk-reticle-hint">Aim at next spot & tap Save Spot</span>
        </div>
      )}

      {/* Top HUD: Status + Live Mini-Radar Trail */}
      <div className="walk-top-hud">
        <div className="walk-top-left">
          <div className="scan-status-pill">
            <span className={`status-dot ${useDemoFeed ? 'demo' : ''}`} />
            <span>
              {spots.length} {spots.length === 1 ? 'spot' : 'spots'} mapped
            </span>
          </div>

          <div className="walk-mini-actions">
            <button
              type="button"
              className="btn-ghost-toggle"
              onClick={() => setUseDemoFeed((v) => !v)}
            >
              <CameraIcon size={14} />
              <span>{useDemoFeed ? 'Try Live Cam' : camStatus === 'live' ? 'Demo BG' : 'Demo BG'}</span>
            </button>
            {!sensorActive && (
              <button type="button" className="btn-ghost-toggle" onClick={enableSensors}>
                <span>Enable Compass</span>
              </button>
            )}
            <button type="button" className="btn-ghost-toggle" onClick={onCancel}>
              <CloseIcon size={13} />
              <span>Exit</span>
            </button>
          </div>
        </div>

        {/* Live Growing Radar Trail */}
        <div className="walk-radar glass-panel">
          <svg viewBox="0 0 100 100" className="walk-radar-svg">
            {spots.map((s, i) => {
              if (i === 0) return null;
              const a = radar.map(spots[i - 1].x, spots[i - 1].z);
              const b = radar.map(s.x, s.z);
              return (
                <line
                  key={s.id}
                  x1={a.sx}
                  y1={a.sy}
                  x2={b.sx}
                  y2={b.sy}
                  stroke="#22d3ee"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              );
            })}
            {/* Preview dashed line to where next spot will drop */}
            <line
              x1={prevPt.sx}
              y1={prevPt.sy}
              x2={nextPt.sx}
              y2={nextPt.sy}
              stroke="#10b981"
              strokeWidth="1.8"
              strokeDasharray="3 3"
            />
            {spots.map((s) => {
              const p = radar.map(s.x, s.z);
              return (
                <circle
                  key={s.id}
                  cx={p.sx}
                  cy={p.sy}
                  r={s.isStart ? 4.2 : 3.2}
                  fill={s.isStart ? '#10b981' : '#22d3ee'}
                  stroke="#071019"
                  strokeWidth="1.2"
                />
              );
            })}
            <circle cx={nextPt.sx} cy={nextPt.sy} r="3.4" fill="none" stroke="#10b981" strokeWidth="1.6" />
          </svg>
          <span>{directionLabel}</span>
        </div>
      </div>

      {/* Bottom Controls Dock */}
      {!sheetOpen ? (
        <div className="walk-bottom-dock glass-panel">
          {/* Quick Direction & Distance adjustment (works with or without phone sensors!) */}
          <div className="walk-steer-row">
            <div className="walk-turn-group">
              <button
                type="button"
                className="walk-dir-btn"
                onClick={() => rotateHeading(-90)}
                aria-label="Turn left"
              >
                <ArrowLeftTurnIcon size={16} />
                <span>Left</span>
              </button>
              <button
                type="button"
                className="walk-dir-btn"
                onClick={() => setStepsSinceLast((s) => s + 2)}
                aria-label="Step forward"
              >
                <ArrowUpIcon size={16} />
                <span>+2</span>
              </button>
              <button
                type="button"
                className="walk-dir-btn"
                onClick={() => rotateHeading(90)}
                aria-label="Turn right"
              >
                <ArrowRightTurnIcon size={16} />
                <span>Right</span>
              </button>
            </div>

            <div className="walk-dist-pill">
              <button
                type="button"
                onClick={() => setStepsSinceLast((s) => Math.max(2, s - 1))}
                aria-label="Closer"
              >
                <MinusIcon size={12} />
              </button>
              <strong>{(stepsSinceLast * STEP_METERS).toFixed(1)}m</strong>
              <button
                type="button"
                onClick={() => setStepsSinceLast((s) => s + 1)}
                aria-label="Farther"
              >
                <PlusIcon size={12} />
              </button>
            </div>
          </div>

          <div className="walk-primary-row">
            <button
              type="button"
              className="btn-secondary"
              disabled={spots.length <= 1}
              onClick={handleUndoSpot}
            >
              Undo
            </button>
            <button
              id="btn-save-spot"
              type="button"
              className="btn-primary"
              onClick={openSaveSheet}
            >
              <MapPinIcon size={18} />
              <span>Save Spot</span>
            </button>
            <button
              id="btn-finish-walk"
              type="button"
              className="btn-primary btn-emerald"
              disabled={spots.length < 2}
              onClick={handleFinish}
            >
              <CheckCircleIcon size={17} />
              <span>Finish</span>
            </button>
          </div>
        </div>
      ) : (
        /* Inline Quick Save Spot Sheet */
        <div className="walk-save-sheet glass-panel" role="dialog" aria-label="Save this spot">
          <div className="walk-sheet-header">
            <div className="walk-sheet-title-group">
              {pendingPhoto && (
                <img src={pendingPhoto} alt="Captured spot" className="walk-snap-thumb" />
              )}
              <div>
                <strong>Name this Spot</strong>
                <span className="mapper-stats">
                  Connected from {prevSpot.label} ({(stepsSinceLast * STEP_METERS).toFixed(1)}m)
                </span>
              </div>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSheetOpen(false)}
              aria-label="Close"
            >
              <CloseIcon size={16} />
            </button>
          </div>

          <div className="chip-scroll-row">
            {SPOT_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                className={`filter-chip ${spotName === c ? 'active' : ''}`}
                onClick={() => setSpotName(c)}
              >
                {c}
              </button>
            ))}
          </div>

          <input
            type="text"
            className="inspector-input"
            value={spotName}
            onChange={(e) => setSpotName(e.target.value)}
            placeholder="e.g. Fridge, TV Table, Bedroom..."
          />

          <label className="walk-field-label" style={{ marginTop: 2 }}>
            Optional: Pin an item at this spot
          </label>
          <div className="chip-scroll-row">
            {QUICK_PRODUCT_PRESETS.slice(0, 6).map((preset) => (
              <button
                key={preset.name}
                type="button"
                className={`filter-chip ${selectedPreset?.name === preset.name ? 'active' : ''}`}
                onClick={() => {
                  setSelectedPreset(preset);
                  setItemName(preset.name);
                }}
              >
                + {preset.name}
              </button>
            ))}
          </div>
          <input
            type="text"
            className="inspector-input"
            value={itemName}
            onChange={(e) => {
              setItemName(e.target.value);
              setSelectedPreset(null);
            }}
            placeholder="Item name (optional, e.g. Keys, Salt)"
          />

          <div className="walk-primary-row" style={{ gridTemplateColumns: '1fr 1.6fr' }}>
            <button type="button" className="btn-secondary" onClick={() => setSheetOpen(false)}>
              Cancel
            </button>
            <button
              id="btn-confirm-spot"
              type="button"
              className="btn-primary"
              onClick={handleConfirmSpot}
            >
              <CheckCircleIcon size={17} />
              <span>Save & Keep Walking</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
