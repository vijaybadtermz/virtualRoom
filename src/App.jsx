import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PRODUCTS,
  NODES,
  STORE_META,
  findShortestPath,
  getStepInstruction,
} from './storeData';
import VirtualStoreScene from './components/VirtualStoreScene';
import CameraBackdrop from './components/CameraBackdrop';
import MiniMap from './components/MiniMap';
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
  ClipboardCheckIcon,
  PlusIcon,
  MinusIcon,
} from './components/Icons';

const SCAN_STAGES = [
  { threshold: 0, label: 'Detecting walls & floor planes...' },
  { threshold: 36, label: 'Locking spatial anchor points...' },
  { threshold: 72, label: 'Aligning rack geometry & nodes...' },
  { threshold: 94, label: 'Base map synced' },
];

const ANCHOR_POINTS = [
  { left: '22%', top: '30%', showAt: 18 },
  { left: '72%', top: '26%', showAt: 30 },
  { left: '48%', top: '52%', showAt: 42 },
  { left: '28%', top: '70%', showAt: 56 },
  { left: '76%', top: '66%', showAt: 70 },
  { left: '54%', top: '20%', showAt: 82 },
];

const CATEGORY_FILTERS = ['All', 'Soaps', 'Biscuits', 'Groceries'];

function renderDirectionIcon(phase, direction) {
  if (phase === 'arrived' || direction === 'arrived') return <CheckCircleIcon size={21} />;
  if (direction === 'left') return <ArrowLeftTurnIcon size={21} />;
  if (direction === 'right') return <ArrowRightTurnIcon size={21} />;
  return <ArrowUpIcon size={21} />;
}

export default function App() {
  // 4 core phases: 'welcome' | 'scan' | 'nav' | 'arrived'
  const [phase, setPhase] = useState('welcome');

  // Search & selection
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [selectedProductId, setSelectedProductId] = useState(PRODUCTS[0].id);

  // Navigation & BFS path state
  const [currentNodeId, setCurrentNodeId] = useState('entrance');
  const [path, setPath] = useState(['entrance']);
  const [pathIndex, setPathIndex] = useState(0);
  const [headingYaw, setHeadingYaw] = useState(0);
  const [recenterToken, setRecenterToken] = useState(0);

  // Camera / AR mode state
  const [arOverlay, setArOverlay] = useState(false);
  const [useDemoRoom, setUseDemoRoom] = useState(false);
  const [cameraStatus, setCameraStatus] = useState('idle'); // 'idle' | 'requesting' | 'live' | 'denied' | 'unavailable' | 'demo'

  // Scan progress (0 -> 100 over ~3 seconds)
  const [scanProgress, setScanProgress] = useState(0);

  // Shelf Discovery & Inventory Check simulation
  const [inventoryCheckOpen, setInventoryCheckOpen] = useState(false);
  const [inventoryCount, setInventoryCount] = useState(PRODUCTS[0].visionPredicted);
  const [inventorySavedMsg, setInventorySavedMsg] = useState('');
  const [foundModalOpen, setFoundModalOpen] = useState(false);

  // Direct DOM refs for 60fps 3D-tracked bounding box without React re-render lag
  const bboxRef = useRef(null);
  const unitDotsRef = useRef([]);

  const selectedProduct = useMemo(
    () => PRODUCTS.find((p) => p.id === selectedProductId) || PRODUCTS[0],
    [selectedProductId]
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PRODUCTS.filter((p) => {
      const matchesCat =
        activeCategory === 'All' ||
        p.category.toLowerCase().includes(activeCategory.toLowerCase());
      const matchesQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.aisle.toLowerCase().includes(q) ||
        p.rack.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [query, activeCategory]);

  const instruction = useMemo(
    () => getStepInstruction(path, pathIndex, selectedProduct),
    [path, pathIndex, selectedProduct]
  );

  const scanStageText = useMemo(() => {
    let label = SCAN_STAGES[0].label;
    for (const st of SCAN_STAGES) {
      if (scanProgress >= st.threshold) label = st.label;
    }
    return label;
  }, [scanProgress]);

  const startNavigation = useCallback(
    (product) => {
      const nextPath = findShortestPath(currentNodeId, product.nodeId);
      setPath(nextPath);
      setPathIndex(0);
      setInventoryCheckOpen(false);
      setInventorySavedMsg('');
      setInventoryCount(product.visionPredicted);
      setFoundModalOpen(false);

      if (nextPath.length <= 1) {
        setPhase('arrived');
      } else {
        setPhase('nav');
      }
    },
    [currentNodeId]
  );

  // Begin room scan phase when clicking "Find in Store"
  const handleFindInStore = () => {
    if (!selectedProduct) return;
    setScanProgress(0);
    setFoundModalOpen(false);
    setInventoryCheckOpen(false);
    setInventorySavedMsg('');
    setInventoryCount(selectedProduct.visionPredicted);
    setPhase('scan');
  };

  // Run 0% -> 100% spatial anchor scan timer (~3 seconds)
  useEffect(() => {
    if (phase !== 'scan') return undefined;

    const durationMs = 3000;
    const start = performance.now();
    let raf = 0;

    const tick = (now) => {
      const pct = Math.min(100, ((now - start) / durationMs) * 100);
      setScanProgress(pct);
      if (pct >= 100) {
        setTimeout(() => {
          startNavigation(selectedProduct);
        }, 260);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, selectedProduct, startNavigation]);

  // If camera permission denied or unavailable, automatically switch to Demo Room Background
  const handleCameraStatus = useCallback((status) => {
    setCameraStatus(status);
    if (status === 'denied' || status === 'unavailable') {
      setUseDemoRoom(true);
    }
  }, []);

  // Step-by-step Street View controls
  const handleNextStep = () => {
    if (pathIndex >= path.length - 1) return;
    const nextIdx = pathIndex + 1;
    const nextNodeId = path[nextIdx];
    setPathIndex(nextIdx);
    setCurrentNodeId(nextNodeId);

    if (nextIdx >= path.length - 1) {
      setPhase('arrived');
      setInventoryCount(selectedProduct.visionPredicted);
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

  // Jump directly to a tapped node on the 2D minimap
  const handleMinimapNodeClick = (nodeId) => {
    if (phase !== 'nav' && phase !== 'arrived') return;
    setCurrentNodeId(nodeId);
    const updatedPath = findShortestPath(nodeId, selectedProduct.nodeId);
    setPath(updatedPath);
    setPathIndex(0);
    if (nodeId === selectedProduct.nodeId) {
      setPhase('arrived');
    } else {
      setPhase('nav');
      setInventoryCheckOpen(false);
    }
  };

  // Update 3D-tracked shelf bounding box directly on DOM for smooth 60fps lock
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
    if (status === 'ok') {
      setInventorySavedMsg(`Verified ${selectedProduct.visionPredicted} units · Synced to store demo`);
      setInventoryCount(selectedProduct.visionPredicted);
    } else {
      setInventorySavedMsg(`Override saved: ${inventoryCount} units (was ${selectedProduct.visionPredicted})`);
    }
  };

  const handleBackToSearch = () => {
    setFoundModalOpen(false);
    setInventoryCheckOpen(false);
    setInventorySavedMsg('');
    setPhase('welcome');
  };

  const showCameraBackdrop = phase === 'scan' || (arOverlay && (phase === 'nav' || phase === 'arrived'));
  const currentNode = NODES[currentNodeId] || NODES.entrance;

  return (
    <main className="app-shell">
      {/* Live Camera or Simulated Supermarket Room Backdrop */}
      <CameraBackdrop
        active={showCameraBackdrop}
        useDemoRoom={useDemoRoom}
        onStatusChange={handleCameraStatus}
      />

      {/* Lightweight Three.js Virtual Supermarket Scene */}
      <VirtualStoreScene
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

      {/* ============================
          STATE 1: WELCOME & SEARCH
          ============================ */}
      {phase === 'welcome' && (
        <section className="welcome-overlay" aria-label="Welcome and product search">
          <div className="welcome-card glass-panel">
            <div className="brand-row">
              <div className="brand-mark-group">
                <div className="brand-icon" aria-hidden="true">
                  <ScanBoxIcon size={20} />
                </div>
                <div>
                  <h1 className="brand-title">HyperVision Nav</h1>
                  <p className="brand-subtitle">{STORE_META.name} · Spatial Prototype</p>
                </div>
              </div>
              <span className="loc-chip">{currentNode.shortLabel}</span>
            </div>

            <div className="search-box">
              <SearchIcon size={17} />
              <input
                id="product-search-input"
                type="text"
                className="search-input"
                placeholder="Search soaps, biscuits, salt..."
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

            <div className="filter-chips" role="tablist" aria-label="Product categories">
              {CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat}
                  id={`filter-${cat.toLowerCase()}`}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === cat}
                  className={`filter-chip ${activeCategory === cat ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="product-list" role="listbox" aria-label="Supermarket products">
              {filteredProducts.length === 0 ? (
                <div className="empty-search">No products match "{query}".</div>
              ) : (
                filteredProducts.map((product) => {
                  const isSelected = product.id === selectedProduct.id;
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
                        style={{ backgroundColor: product.color }}
                        aria-hidden="true"
                      >
                        <div
                          className="product-swatch-band"
                          style={{ backgroundColor: product.bandColor }}
                        />
                        <span
                          className="product-swatch-label"
                          style={{
                            color: product.color === '#451a03' ? '#fef3c7' : '#0f172a',
                          }}
                        >
                          {product.rack.replace('Rack ', '')}
                        </span>
                      </div>

                      <div className="product-info">
                        <div className="product-name">{product.name}</div>
                        <div className="product-meta">
                          <span>{product.aisle}</span>
                          <span>·</span>
                          <span>{product.rack}</span>
                          <span>·</span>
                          <span>{product.slot}</span>
                        </div>
                      </div>

                      <div className="product-price-col">
                        <div className="product-price">₹{product.price}</div>
                        <div className="product-stock">{product.stock} in stock</div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <button
              id="btn-find-in-store"
              type="button"
              className="btn-primary"
              disabled={!selectedProduct}
              onClick={handleFindInStore}
            >
              <MapPinIcon size={18} />
              <span>Find in Store · {selectedProduct.rack}</span>
            </button>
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

            <button
              type="button"
              className="btn-ghost-toggle"
              onClick={handleBackToSearch}
            >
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
              <div
                className="progress-fill"
                style={{ width: `${Math.min(100, scanProgress)}%` }}
              />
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
      {phase === 'arrived' && (
        <div className="vision-overlay-layer" aria-hidden="true">
          <div ref={bboxRef} className="vision-bbox" style={{ opacity: 0 }}>
            <span className="vision-bbox-corner tl" />
            <span className="vision-bbox-corner tr" />
            <span className="vision-bbox-corner bl" />
            <span className="vision-bbox-corner br" />
            <div className="vision-bbox-tag">
              <span className="vision-tag-name">{selectedProduct.name}</span>
              <span className="vision-tag-price">₹{selectedProduct.price}</span>
            </div>
          </div>

          {/* Individual simulated detected unit markers during Inventory Check */}
          {inventoryCheckOpen &&
            [0, 1, 2, 3, 4].map((idx) => (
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
      {(phase === 'nav' || phase === 'arrived') && (
        <section className="hud-layer" aria-label="Store navigation controls">
          <div>
            <div className="hud-top-row">
              <div className="nav-banner glass-panel">
                <div className={`nav-dir-badge ${phase === 'arrived' ? 'arrived' : ''}`}>
                  {renderDirectionIcon(phase, instruction.direction)}
                </div>
                <div className="nav-banner-text">
                  <div className="nav-headline">
                    {phase === 'arrived'
                      ? `Arrived at ${selectedProduct.rack}`
                      : instruction.headline}
                  </div>
                  <div className="nav-subline">
                    {phase === 'arrived'
                      ? `${selectedProduct.shelf} · ${selectedProduct.slot} · ₹${selectedProduct.price}`
                      : instruction.detail}
                  </div>
                </div>
              </div>

              <MiniMap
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
                  id="btn-cam-source"
                  type="button"
                  className="btn-ghost-toggle"
                  onClick={() => setUseDemoRoom((prev) => !prev)}
                >
                  <CameraIcon size={15} />
                  <span>{useDemoRoom ? 'Demo BG' : 'Live Cam'}</span>
                </button>
              )}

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
                <span>Change Item</span>
              </button>
            </div>
          </div>

          {phase === 'nav' && (
            <div className="drag-hint">Drag anywhere to look around · Tap map nodes</div>
          )}

          {/* Bottom Dock */}
          <div className="nav-bottom-dock glass-panel">
            <div className="dock-item-row">
              <div>
                <div className="dock-item-name">{selectedProduct.name}</div>
                <div className="dock-item-loc">
                  {currentNode.shortLabel} → {selectedProduct.aisle} · {selectedProduct.rack} · {selectedProduct.slot}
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

            {/* State 4: Inventory Check Panel */}
            {phase === 'arrived' && inventoryCheckOpen && (
              <div className="inventory-panel">
                <div className="inventory-top">
                  <span className="inventory-label">
                    Vision found {selectedProduct.visionPredicted} units — OK or Edit count?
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
                    <div className="stepper-group" aria-label="Adjust shelf count">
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
                        OK ({selectedProduct.visionPredicted})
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

            {/* Controls for Nav vs Arrived */}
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
                  onClick={handleNextStep}
                >
                  <span>
                    {pathIndex === path.length - 2 ? 'Arrive at Rack' : 'Next Step'}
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
                  <span>{inventoryCheckOpen ? 'Hide Check' : 'Inventory Check'}</span>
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
      {foundModalOpen && (
        <div className="found-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="found-modal-title">
          <div className="found-modal glass-panel">
            <div className="found-icon-ring">
              <CheckCircleIcon size={28} />
            </div>
            <h2 id="found-modal-title" className="found-title">Item Located!</h2>
            <p className="found-desc">
              {selectedProduct.name} (₹{selectedProduct.price}) confirmed at{' '}
              {selectedProduct.aisle}, {selectedProduct.rack}, {selectedProduct.slot}.
            </p>
            <button
              id="btn-find-another"
              type="button"
              className="btn-primary"
              onClick={handleBackToSearch}
            >
              Find Another Product
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ width: '100%' }}
              onClick={() => setFoundModalOpen(false)}
            >
              Stay at {selectedProduct.rack}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
