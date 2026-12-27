import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SAMPLE_HOME_MAP,
  DEMO_STORE_MAP,
  createBlankHomeMap,
  getStartNode,
  getNodeById,
  getFurnitureById,
  findShortestPath,
  getStepInstruction,
} from './storeData';
import {
  loadSavedMaps,
  persistSavedMaps,
  loadActiveMapId,
  persistActiveMapId,
} from './utils/mapStorage';
import VirtualStoreScene from './components/VirtualStoreScene';
import CameraBackdrop from './components/CameraBackdrop';
import MiniMap from './components/MiniMap';
import RoomMapper from './components/RoomMapper';
import WalkMapper from './components/WalkMapper';
import {
  SearchIcon,
  ArrowUpIcon,
  ArrowLeftTurnIcon,
  ArrowRightTurnIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CameraIcon,
  LayersIcon,
  CheckCircleIcon,
  ScanBoxIcon,
  CompassIcon,
  CloseIcon,
  MapPinIcon,
  MapIcon,
  ClipboardCheckIcon,
  PlusIcon,
  MinusIcon,
} from './components/Icons';

const SCAN_STAGES = [
  { threshold: 0, label: 'Detecting floor & wall planes...' },
  { threshold: 36, label: 'Locking spatial anchor points...' },
  { threshold: 72, label: 'Syncing room layout & items...' },
  { threshold: 94, label: 'Room map synced' },
];

const ANCHOR_POINTS = [
  { left: '22%', top: '30%', showAt: 18 },
  { left: '72%', top: '26%', showAt: 30 },
  { left: '48%', top: '52%', showAt: 42 },
  { left: '28%', top: '70%', showAt: 56 },
  { left: '76%', top: '66%', showAt: 70 },
  { left: '54%', top: '20%', showAt: 82 },
];

function renderDirectionIcon(phase, direction) {
  if (phase === 'arrived' || direction === 'arrived') return <CheckCircleIcon size={21} />;
  if (direction === 'left') return <ArrowLeftTurnIcon size={21} />;
  if (direction === 'right') return <ArrowRightTurnIcon size={21} />;
  return <ArrowUpIcon size={21} />;
}

function loadInitialMaps() {
  const saved = loadSavedMaps();
  if (saved.length > 0) return saved;
  return [{ ...SAMPLE_HOME_MAP }];
}

export default function App() {
  // Persisted user maps (starts with editable My House sample)
  const [userMaps, setUserMaps] = useState(loadInitialMaps);
  const [activeMapId, setActiveMapId] = useState(() => {
    const savedId = loadActiveMapId();
    const initial = loadInitialMaps();
    if (savedId === DEMO_STORE_MAP.id) return DEMO_STORE_MAP.id;
    if (initial.some((m) => m.id === savedId)) return savedId;
    return initial[0].id;
  });

  // Core UI phases: 'welcome' | 'map' | 'scan' | 'nav' | 'arrived'
  const [phase, setPhase] = useState('welcome');

  // All selectable maps in switcher (user maps + built-in Store Demo)
  const allMaps = useMemo(() => [...userMaps, DEMO_STORE_MAP], [userMaps]);
  const activeMap = useMemo(
    () => allMaps.find((m) => m.id === activeMapId) || userMaps[0] || DEMO_STORE_MAP,
    [allMaps, activeMapId, userMaps]
  );

  // Persist user maps & active map ID automatically
  useEffect(() => {
    persistSavedMaps(userMaps);
  }, [userMaps]);

  useEffect(() => {
    persistActiveMapId(activeMapId);
  }, [activeMapId]);

  // Search & selection
  const [query, setQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');

  // Navigation & BFS path state
  const [currentNodeId, setCurrentNodeId] = useState(() => getStartNode(activeMap).id);
  const [path, setPath] = useState(() => [getStartNode(activeMap).id]);
  const [pathIndex, setPathIndex] = useState(0);
  const [headingYaw, setHeadingYaw] = useState(0);
  const [recenterToken, setRecenterToken] = useState(0);

  // Camera / AR mode state
  const [arOverlay, setArOverlay] = useState(false);
  const [useDemoRoom, setUseDemoRoom] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('idle');

  // Scan progress
  const [scanProgress, setScanProgress] = useState(0);

  // Inventory Check & Found modal
  const [inventoryCheckOpen, setInventoryCheckOpen] = useState(false);
  const [inventoryCount, setInventoryCount] = useState(1);
  const [inventorySavedMsg, setInventorySavedMsg] = useState('');
  const [foundModalOpen, setFoundModalOpen] = useState(false);

  const bboxRef = useRef(null);
  const unitDotsRef = useRef([]);

  // Resolve selected product safely for active map
  const products = useMemo(() => activeMap.products || [], [activeMap]);
  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0] || null,
    [products, selectedProductId]
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      const furn = getFurnitureById(activeMap, p.furnitureId);
      const node = getNodeById(activeMap, p.nodeId);
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (furn?.label || '').toLowerCase().includes(q) ||
        (node?.label || '').toLowerCase().includes(q)
      );
    });
  }, [products, query, activeMap]);

  const instruction = useMemo(
    () => getStepInstruction(activeMap, path, pathIndex, selectedProduct),
    [activeMap, path, pathIndex, selectedProduct]
  );

  const scanStageText = useMemo(() => {
    let label = SCAN_STAGES[0].label;
    for (const st of SCAN_STAGES) {
      if (scanProgress >= st.threshold) label = st.label;
    }
    return label;
  }, [scanProgress]);

  // Switch active map cleanly
  const handleSelectMap = (id) => {
    const nextMap = allMaps.find((m) => m.id === id);
    if (!nextMap) return;
    setActiveMapId(id);
    const startId = getStartNode(nextMap).id;
    setCurrentNodeId(startId);
    setPath([startId]);
    setPathIndex(0);
    setSelectedProductId(nextMap.products?.[0]?.id || '');
    setQuery('');
  };

  // Update active map in mapper (clones Store Demo automatically if edited)
  const handleMapChange = (updatedMap) => {
    if (activeMapId === DEMO_STORE_MAP.id) {
      const cloned = { ...updatedMap, id: `custom_${Date.now().toString(36)}`, name: `${updatedMap.name} (Copy)` };
      setUserMaps((prev) => [cloned, ...prev]);
      setActiveMapId(cloned.id);
      return;
    }
    setUserMaps((prev) => {
      const exists = prev.some((m) => m.id === updatedMap.id);
      if (exists) return prev.map((m) => (m.id === updatedMap.id ? updatedMap : m));
      return [updatedMap, ...prev];
    });
    setActiveMapId(updatedMap.id);
  };

  const handleCreateNewMap = (blankMap) => {
    setUserMaps((prev) => [blankMap, ...prev]);
    setActiveMapId(blankMap.id);
    setCurrentNodeId(getStartNode(blankMap).id);
    setPath([getStartNode(blankMap).id]);
    setPathIndex(0);
    setSelectedProductId('');
  };

  const startNavigation = useCallback(
    (product) => {
      if (!product) return;
      const startId = getNodeById(activeMap, currentNodeId)
        ? currentNodeId
        : getStartNode(activeMap).id;
      const nextPath = findShortestPath(activeMap, startId, product.nodeId);
      setCurrentNodeId(startId);
      setPath(nextPath);
      setPathIndex(0);
      setInventoryCheckOpen(false);
      setInventorySavedMsg('');
      setInventoryCount(product.visionPredicted ?? product.stock ?? 1);
      setFoundModalOpen(false);

      if (nextPath.length <= 1 && startId === product.nodeId) {
        setPhase('arrived');
      } else {
        setPhase('nav');
      }
    },
    [activeMap, currentNodeId]
  );

  const handleFindInStore = () => {
    if (!selectedProduct) {
      setPhase('map');
      return;
    }
    setScanProgress(0);
    setFoundModalOpen(false);
    setInventoryCheckOpen(false);
    setInventorySavedMsg('');
    setInventoryCount(selectedProduct.visionPredicted ?? selectedProduct.stock ?? 1);
    setPhase('scan');
  };

  // Run 0% -> 100% spatial anchor scan timer (~3s)
  useEffect(() => {
    if (phase !== 'scan') return undefined;
    const durationMs = 3000;
    const start = performance.now();
    let raf = 0;

    const tick = (now) => {
      const pct = Math.min(100, ((now - start) / durationMs) * 100);
      setScanProgress(pct);
      if (pct >= 100) {
        setTimeout(() => startNavigation(selectedProduct), 240);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, selectedProduct, startNavigation]);

  const handleCameraStatus = useCallback((status) => {
    setCameraStatus(status);
    if (status === 'denied' || status === 'unavailable') {
      setUseDemoRoom(true);
    }
  }, []);

  const handleNextStep = () => {
    if (pathIndex >= path.length - 1) return;
    const nextIdx = pathIndex + 1;
    setPathIndex(nextIdx);
    setCurrentNodeId(path[nextIdx]);
    if (nextIdx >= path.length - 1) {
      setPhase('arrived');
      setInventoryCount(selectedProduct?.visionPredicted ?? selectedProduct?.stock ?? 1);
      setInventorySavedMsg('');
    }
  };

  const handlePrevStep = () => {
    if (pathIndex <= 0) return;
    const prevIdx = pathIndex - 1;
    setPathIndex(prevIdx);
    setCurrentNodeId(path[prevIdx]);
    if (phase === 'arrived') {
      setPhase('nav');
      setInventoryCheckOpen(false);
    }
  };

  const handleMinimapNodeClick = (nodeId) => {
    if (phase !== 'nav' && phase !== 'arrived') return;
    setCurrentNodeId(nodeId);
    if (!selectedProduct) return;
    const updatedPath = findShortestPath(activeMap, nodeId, selectedProduct.nodeId);
    setPath(updatedPath);
    setPathIndex(0);
    if (nodeId === selectedProduct.nodeId) {
      setPhase('arrived');
    } else {
      setPhase('nav');
      setInventoryCheckOpen(false);
    }
  };

  const handleTargetBoxUpdate = useCallback((box) => {
    const el = bboxRef.current;
    if (!el) return;
    if (!box.visible) {
      el.style.opacity = '0';
      return;
    }
    el.style.opacity = '1';
    el.style.left = `${box.left.toFixed(1)}px`;
    el.style.top = `${box.top.toFixed(1)}px`;
    el.style.width = `${box.width.toFixed(1)}px`;
    el.style.height = `${box.height.toFixed(1)}px`;
  }, []);

  const handleInventoryBoxesUpdate = useCallback((dots) => {
    unitDotsRef.current.forEach((el, idx) => {
      if (!el) return;
      const d = dots[idx];
      if (!d) {
        el.style.opacity = '0';
      } else {
        el.style.opacity = '1';
        el.style.left = `${d.x.toFixed(1)}px`;
        el.style.top = `${d.y.toFixed(1)}px`;
      }
    });
  }, []);

  const handleConfirmInventory = (status) => {
    const predicted = selectedProduct?.visionPredicted ?? selectedProduct?.stock ?? 1;
    if (status === 'ok') {
      setInventorySavedMsg(`Verified ${predicted} units · Saved locally`);
      setInventoryCount(predicted);
    } else {
      setInventorySavedMsg(`Updated count to ${inventoryCount} units`);
      if (selectedProduct && activeMapId !== DEMO_STORE_MAP.id) {
        setUserMaps((prev) =>
          prev.map((m) =>
            m.id !== activeMapId
              ? m
              : {
                  ...m,
                  products: m.products.map((p) =>
                    p.id === selectedProduct.id
                      ? { ...p, stock: inventoryCount, visionPredicted: inventoryCount }
                      : p
                  ),
                }
          )
        );
      }
    }
  };

  const handleBackToSearch = () => {
    setFoundModalOpen(false);
    setInventoryCheckOpen(false);
    setInventorySavedMsg('');
    setPhase('welcome');
  };

  const showCameraBackdrop = phase === 'scan' || (arOverlay && (phase === 'nav' || phase === 'arrived'));
  const currentNode = getNodeById(activeMap, currentNodeId) || getStartNode(activeMap);
  const selectedFurn = getFurnitureById(activeMap, selectedProduct?.furnitureId);
  const destNode = getNodeById(activeMap, selectedProduct?.nodeId);
  const referencePhoto = selectedProduct?.photo || destNode?.photo || null;

  return (
    <main className="app-shell">
      {/* Live Camera or Simulated Backdrop */}
      <CameraBackdrop
        active={showCameraBackdrop}
        useDemoRoom={useDemoRoom}
        onStatusChange={handleCameraStatus}
      />

      {/* Dynamic Three.js Scene (hidden while mapping so mobile camera & UI stay smooth) */}
      {phase !== 'map' && phase !== 'walk' && (
        <VirtualStoreScene
          mapData={activeMap}
          phase={phase}
          arOverlay={arOverlay && phase !== 'welcome'}
          currentNodeId={currentNodeId}
          path={path}
          pathIndex={pathIndex}
          targetProduct={selectedProduct}
          recenterToken={recenterToken}
          inventoryCheckActive={phase === 'arrived' && inventoryCheckOpen}
          onHeadingChange={setHeadingYaw}
          onTargetBoxUpdate={handleTargetBoxUpdate}
          onInventoryBoxesUpdate={handleInventoryBoxesUpdate}
        />
      )}

      {/* =======================================
          WALK & CAPTURE: EASY CAMERA HOUSE MAP
          ======================================= */}
      {phase === 'walk' && (
        <WalkMapper
          existingMapName="My House"
          onCancel={() => setPhase('welcome')}
          onComplete={(newMap) => {
            setUserMaps((prev) => [newMap, ...prev]);
            setActiveMapId(newMap.id);
            const startId = getStartNode(newMap).id;
            setCurrentNodeId(startId);
            if (newMap.products?.length > 0) {
              const target = newMap.products[0];
              setSelectedProductId(target.id);
              const nextPath = findShortestPath(newMap, startId, target.nodeId);
              setPath(nextPath);
              setPathIndex(0);
              setPhase(nextPath.length <= 1 && startId === target.nodeId ? 'arrived' : 'nav');
            } else {
              setPath([startId]);
              setPathIndex(0);
              setPhase('welcome');
            }
          }}
        />
      )}

      {/* ============================
          STATE 0: MAP MY HOUSE STUDIO
          ============================ */}
      {phase === 'map' && (
        <RoomMapper
          mapData={activeMap}
          onChangeMap={handleMapChange}
          onBack={handleBackToSearch}
          onCreateNewMap={handleCreateNewMap}
          onSimulate={() => {
            const startId = getStartNode(activeMap).id;
            setCurrentNodeId(startId);
            if (activeMap.products?.length > 0) {
              const target = selectedProduct || activeMap.products[0];
              setSelectedProductId(target.id);
              const nextPath = findShortestPath(activeMap, startId, target.nodeId);
              setPath(nextPath);
              setPathIndex(0);
              setPhase(nextPath.length <= 1 && startId === target.nodeId ? 'arrived' : 'nav');
            } else {
              setPhase('welcome');
            }
          }}
        />
      )}

      {/* ============================
          STATE 1: WELCOME & SEARCH
          ============================ */}
      {phase === 'welcome' && (
        <section className="welcome-overlay" aria-label="Home mapper and item search">
          <div className="welcome-card glass-panel">
            <div className="brand-row">
              <div className="brand-mark-group">
                <div className="brand-icon" aria-hidden="true">
                  <ScanBoxIcon size={20} />
                </div>
                <div>
                  <h1 className="brand-title">HyperVision Room Nav</h1>
                  <p className="brand-subtitle">Map your house · Pin items · Navigate 3D</p>
                </div>
              </div>
              <span className="loc-chip">{currentNode.shortLabel}</span>
            </div>

            {/* Map Switcher + Edit Map CTA */}
            <div className="map-switcher-row">
              <select
                id="map-selector"
                className="map-select"
                value={activeMap.id}
                onChange={(e) => handleSelectMap(e.target.value)}
                aria-label="Choose room or house map"
              >
                {allMaps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.products?.length || 0} items)
                  </option>
                ))}
              </select>

              <button
                id="btn-open-mapper"
                type="button"
                className="btn-edit-map"
                onClick={() => setPhase('map')}
              >
                <MapIcon size={15} />
                <span>Edit 2D</span>
              </button>
            </div>

            {/* Quick Easy Camera Walk Banner */}
            <button
              id="btn-walk-map"
              type="button"
              className="walk-hero-btn"
              onClick={() => setPhase('walk')}
            >
              <span className="walk-hero-icon" aria-hidden="true">
                <CameraIcon size={18} />
              </span>
              <span className="walk-hero-text">
                <strong>Walk & Map with Camera</strong>
                <small>Start at door → walk & snap spots automatically</small>
              </span>
              <ChevronRightIcon size={17} />
            </button>

            {/* Quick Start New Empty Room */}
            <div className="search-box">
              <SearchIcon size={17} />
              <input
                id="product-search-input"
                type="text"
                className="search-input"
                placeholder="Search items in this map..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                >
                  <CloseIcon size={15} />
                </button>
              )}
            </div>

            <div className="product-list" role="listbox" aria-label="Pinned items">
              {filteredProducts.length === 0 ? (
                <div className="empty-search">
                  {products.length === 0 ? (
                    <>
                      <p style={{ marginBottom: 10 }}>No items pinned in this room yet.</p>
                      <button type="button" className="btn-secondary" onClick={() => setPhase('map')}>
                        Open Map Builder to Pin Items
                      </button>
                    </>
                  ) : (
                    `No items match "${query}".`
                  )}
                </div>
              ) : (
                filteredProducts.map((product) => {
                  const isSelected = selectedProduct?.id === product.id;
                  const furn = getFurnitureById(activeMap, product.furnitureId);
                  const node = getNodeById(activeMap, product.nodeId);
                  return (
                    <button
                      key={product.id}
                      id={`product-${product.id}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={`product-card ${isSelected ? 'selected' : ''}`}
                      onClick={() => setSelectedProductId(product.id)}
                    >
                      <div
                        className="product-swatch"
                        style={{ backgroundColor: product.color || '#e6f4f1' }}
                        aria-hidden="true"
                      >
                        <div
                          className="product-swatch-band"
                          style={{ backgroundColor: product.bandColor || '#0e7490' }}
                        />
                        <span
                          className="product-swatch-label"
                          style={{
                            color: product.color === '#451a03' || product.color === '#1e293b' ? '#f8fafc' : '#0f172a',
                          }}
                        >
                          {(furn?.label || node?.shortLabel || 'PIN').slice(0, 4).toUpperCase()}
                        </span>
                      </div>

                      <div className="product-info">
                        <div className="product-name">{product.name}</div>
                        <div className="product-meta">
                          <span>{furn ? furn.label : node?.shortLabel || 'Spot'}</span>
                          <span>·</span>
                          <span>{product.shelf || 'Surface'}</span>
                        </div>
                      </div>

                      <div className="product-price-col">
                        <div className="product-price">
                          {product.price > 0 ? `₹${product.price}` : 'Home'}
                        </div>
                        <div className="product-stock">{product.stock ?? 1} qty</div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="welcome-cta-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  const blank = createBlankHomeMap('My Room');
                  handleCreateNewMap(blank);
                  setPhase('map');
                }}
              >
                <PlusIcon size={15} />
                <span>New Room</span>
              </button>

              <button
                id="btn-find-in-store"
                type="button"
                className="btn-primary"
                disabled={!selectedProduct}
                onClick={handleFindInStore}
              >
                <MapPinIcon size={18} />
                <span>
                  {selectedProduct
                    ? `Navigate · ${selectedFurn ? selectedFurn.label.slice(0, 12) : destNode?.shortLabel || 'Spot'}`
                    : 'Add Item First'}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ============================
          STATE 2: ROOM SCAN PHASE
          ============================ */}
      {phase === 'scan' && (
        <section className="scan-overlay" aria-label="Room scan calibration">
          <div className="scan-topbar">
            <div className="scan-status-pill">
              <span className={`status-dot ${useDemoRoom ? 'demo' : ''}`} />
              <span>
                {useDemoRoom
                  ? 'Demo Room Feed'
                  : cameraStatus === 'live'
                  ? 'Live Camera Active'
                  : 'Initializing Camera...'}
              </span>
            </div>

            <button type="button" className="btn-ghost-toggle" onClick={handleBackToSearch}>
              <CloseIcon size={14} />
              Cancel
            </button>
          </div>

          <div className="scan-reticle-wrap">
            <div className="scan-reticle" aria-hidden="true">
              <span className="scan-corner tl" />
              <span className="scan-corner tr" />
              <span className="scan-corner bl" />
              <span className="scan-corner br" />
              <div className="scan-sweep-line" />
              {ANCHOR_POINTS.map((pt, idx) => (
                <span
                  key={idx}
                  className="anchor-dot"
                  style={{
                    left: pt.left,
                    top: pt.top,
                    opacity: scanProgress >= pt.showAt ? 1 : 0,
                    transform: scanProgress >= pt.showAt ? 'scale(1)' : 'scale(0.3)',
                  }}
                />
              ))}
            </div>
          </div>

          <div className="scan-bottom-card glass-panel">
            <div className="scan-progress-header">
              <span className="scan-stage-text">{scanStageText}</span>
              <span className="scan-pct">{Math.round(scanProgress)}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${Math.min(100, scanProgress)}%` }} />
            </div>

            <div className="scan-actions">
              <button
                id="btn-toggle-demo-bg"
                type="button"
                className="btn-secondary"
                onClick={() => setUseDemoRoom((prev) => !prev)}
              >
                <CameraIcon size={16} />
                <span>{useDemoRoom ? 'Try Live Cam' : 'Use Demo Room'}</span>
              </button>
              <button
                id="btn-complete-scan"
                type="button"
                className="btn-primary"
                onClick={() => startNavigation(selectedProduct)}
              >
                Complete Scan
              </button>
            </div>
          </div>
        </section>
      )}

      {/* =================================================
          STATE 4: 3D-TRACKED SHELF BOUNDING BOX OVERLAY
          ================================================= */}
      {phase === 'arrived' && selectedProduct && (
        <div className="vision-overlay-layer" aria-hidden="true">
          <div ref={bboxRef} className="vision-bbox" style={{ opacity: 0 }}>
            <span className="vision-bbox-corner tl" />
            <span className="vision-bbox-corner tr" />
            <span className="vision-bbox-corner bl" />
            <span className="vision-bbox-corner br" />
            <div className="vision-bbox-tag">
              <span className="vision-tag-name">{selectedProduct.name}</span>
              {selectedProduct.price > 0 && (
                <span className="vision-tag-price">₹{selectedProduct.price}</span>
              )}
            </div>
          </div>

          {inventoryCheckOpen &&
            [0, 1, 2].map((idx) => (
              <div
                key={idx}
                ref={(el) => {
                  unitDotsRef.current[idx] = el;
                }}
                className="vision-unit-dot"
                style={{ opacity: 0 }}
              >
                {idx + 1}
              </div>
            ))}
        </div>
      )}

      {/* ==================================================
          STATES 3 & 4: NAVIGATION & ARRIVED HUD
          ================================================== */}
      {(phase === 'nav' || phase === 'arrived') && selectedProduct && (
        <section className="hud-layer" aria-label="Room navigation controls">
          <div>
            <div className="hud-top-row">
              <div className="nav-banner glass-panel">
                <div className={`nav-dir-badge ${phase === 'arrived' ? 'arrived' : ''}`}>
                  {renderDirectionIcon(phase, instruction.direction)}
                </div>
                <div className="nav-banner-text">
                  <div className="nav-headline">{instruction.headline}</div>
                  <div className="nav-subline">{instruction.detail}</div>
                </div>
              </div>

              <MiniMap
                mapData={activeMap}
                currentNodeId={currentNodeId}
                path={path}
                headingYaw={headingYaw}
                targetProduct={selectedProduct}
                onSelectNode={handleMinimapNodeClick}
              />
            </div>

            <div className="hud-quick-row">
              <button
                id="btn-ar-toggle"
                type="button"
                className={`btn-ghost-toggle ${arOverlay ? 'active' : ''}`}
                onClick={() => setArOverlay((prev) => !prev)}
              >
                <LayersIcon size={15} />
                <span>{arOverlay ? 'AR Overlay: ON' : 'Virtual Room'}</span>
              </button>

              {arOverlay && (
                <button
                  type="button"
                  className="btn-ghost-toggle"
                  onClick={() => setUseDemoRoom((prev) => !prev)}
                >
                  <CameraIcon size={15} />
                  <span>{useDemoRoom ? 'Demo BG' : 'Live Cam'}</span>
                </button>
              )}

              <button
                type="button"
                className="btn-ghost-toggle"
                onClick={() => setPhase('map')}
              >
                <MapIcon size={14} />
                <span>Edit Map</span>
              </button>

              <button
                id="btn-recenter"
                type="button"
                className="btn-ghost-toggle"
                onClick={() => setRecenterToken((t) => t + 1)}
              >
                <CompassIcon size={15} />
                <span>Recenter</span>
              </button>

              <button
                id="btn-change-item"
                type="button"
                className="btn-ghost-toggle"
                onClick={handleBackToSearch}
              >
                <SearchIcon size={14} />
                <span>Items</span>
              </button>
            </div>

            {/* Real-room captured reference photo card on arrival */}
            {phase === 'arrived' && referencePhoto && (
              <div className="ref-photo-card glass-panel">
                <img src={referencePhoto} alt={`Reference photo for ${selectedProduct.name}`} />
                <span>Real Room Ref</span>
              </div>
            )}
          </div>

          {phase === 'nav' && (
            <div className="drag-hint">Drag to look around · Tap map dots to jump</div>
          )}

          {/* Bottom Dock */}
          <div className="nav-bottom-dock glass-panel">
            <div className="dock-item-row">
              <div>
                <div className="dock-item-name">{selectedProduct.name}</div>
                <div className="dock-item-loc">
                  {currentNode.shortLabel} → {selectedFurn ? selectedFurn.label : destNode?.shortLabel} · {selectedProduct.shelf}
                </div>
              </div>

              <div className="dock-step-pills" aria-label="Route progress">
                {path.map((nodeId, idx) => (
                  <span
                    key={`${nodeId}-${idx}`}
                    className={`step-dot ${
                      idx === pathIndex ? 'active' : idx < pathIndex ? 'done' : ''
                    }`}
                  />
                ))}
              </div>
            </div>

            {phase === 'arrived' && inventoryCheckOpen && (
              <div className="inventory-panel">
                <div className="inventory-top">
                  <span className="inventory-label">
                    Vision found {selectedProduct.visionPredicted ?? selectedProduct.stock ?? 1} units — OK or Edit?
                  </span>
                  <span className="inventory-conf">96% conf</span>
                </div>

                {inventorySavedMsg ? (
                  <div className="inventory-saved-note">
                    <CheckCircleIcon size={15} />
                    <span>{inventorySavedMsg}</span>
                  </div>
                ) : (
                  <div className="inventory-controls">
                    <div className="stepper-group">
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label="Decrease count"
                        onClick={() => setInventoryCount((c) => Math.max(0, c - 1))}
                      >
                        <MinusIcon />
                      </button>
                      <span className="stepper-val">{inventoryCount}</span>
                      <button
                        type="button"
                        className="stepper-btn"
                        aria-label="Increase count"
                        onClick={() => setInventoryCount((c) => c + 1)}
                      >
                        <PlusIcon />
                      </button>
                    </div>

                    <div className="inventory-btn-row">
                      <button
                        id="btn-inv-ok"
                        type="button"
                        className="btn-mini btn-mini-ok"
                        onClick={() => handleConfirmInventory('ok')}
                      >
                        OK ({selectedProduct.visionPredicted ?? selectedProduct.stock ?? 1})
                      </button>
                      <button
                        id="btn-inv-override"
                        type="button"
                        className="btn-mini btn-mini-edit"
                        onClick={() => handleConfirmInventory('edit')}
                      >
                        Save ({inventoryCount})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {phase === 'nav' ? (
              <div className="dock-controls">
                <button
                  id="btn-prev-step"
                  type="button"
                  className="btn-secondary"
                  disabled={pathIndex === 0}
                  onClick={handlePrevStep}
                >
                  <ChevronLeftIcon size={17} />
                  <span>Previous</span>
                </button>
                <button
                  id="btn-next-step"
                  type="button"
                  className="btn-primary"
                  disabled={path.length <= 1}
                  onClick={handleNextStep}
                >
                  <span>
                    {pathIndex === path.length - 2 ? 'Arrive at Spot' : 'Next Step'}
                  </span>
                  <ChevronRightIcon size={17} />
                </button>
              </div>
            ) : (
              <div className="arrived-actions-row">
                <button
                  id="btn-inventory-check"
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setInventoryCheckOpen((prev) => !prev);
                    setInventorySavedMsg('');
                  }}
                >
                  <ClipboardCheckIcon size={16} />
                  <span>{inventoryCheckOpen ? 'Hide Check' : 'Check Count'}</span>
                </button>
                <button
                  id="btn-found-it"
                  type="button"
                  className="btn-primary btn-emerald"
                  onClick={() => setFoundModalOpen(true)}
                >
                  <CheckCircleIcon size={17} />
                  <span>I Found It</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Found Confirmation Modal */}
      {foundModalOpen && selectedProduct && (
        <div className="found-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="found-modal-title">
          <div className="found-modal glass-panel">
            <div className="found-icon-ring">
              <CheckCircleIcon size={28} />
            </div>
            <h2 id="found-modal-title" className="found-title">Item Located!</h2>
            <p className="found-desc">
              {selectedProduct.name} found at {selectedFurn ? selectedFurn.label : destNode?.label} ({selectedProduct.shelf}).
            </p>
            <button id="btn-find-another" type="button" className="btn-primary" onClick={handleBackToSearch}>
              Find Another Item
            </button>
            <button type="button" className="btn-secondary" style={{ width: '100%' }} onClick={() => setFoundModalOpen(false)}>
              Stay Here
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
