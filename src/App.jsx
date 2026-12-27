import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILTIN_ROUTES,
  findRoutePath,
  getNavStepInfo,
  loadUserRoutes,
  saveUserRoutes,
} from './storeData';
import LiveCameraFeed from './components/LiveCameraFeed';
import RoutePlan from './components/RoutePlan';
import QuickRecordOverlay from './components/QuickRecordOverlay';
import {
  SearchIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CheckCircleIcon,
  CloseIcon,
  PlusIcon,
} from './components/Icons';

/**
 * HyperVision Live Camera AR — Pure 4-Screen Experience
 *   1. 'search'   : Clean light floorplan with green route line + item search
 *   2. 'nav'      : Pure live rear camera + glowing green 3D floor chevrons + dark pill + corner minimap
 *   3. 'approach' : Live camera + green circular scanning reticle + "Look at Middle Shelf" callout
 *   4. 'found'    : Live camera + draggable green bounding box + "Found!" badge + confidence pill
 *   +  'record'   : Dead-simple walk-and-tap route recorder (zero photos, zero 2D drawing)
 */
export default function App() {
  const [userRoutes, setUserRoutes] = useState(loadUserRoutes);
  const allRoutes = useMemo(() => [...userRoutes, ...BUILTIN_ROUTES], [userRoutes]);

  const [routeId, setRouteId] = useState(() => (loadUserRoutes()[0]?.id || BUILTIN_ROUTES[0].id));
  const activeRoute = useMemo(
    () => allRoutes.find((r) => r.id === routeId) || allRoutes[0],
    [allRoutes, routeId]
  );

  // Screens: 'search' | 'nav' | 'approach' | 'found' | 'record'
  const [screen, setScreen] = useState('search');
  const [query, setQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState(() => activeRoute.items[0]?.id || '');
  const [currentNodeId, setCurrentNodeId] = useState(() => activeRoute.nodes[0]?.id || '');
  const [path, setPath] = useState([]);
  const [pathIndex, setPathIndex] = useState(0);
  const [camStatus, setCamStatus] = useState('idle');

  // Draggable bounding box offset on Screen 4 so user can align it onto their real object
  const [boxOffset, setBoxOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);

  useEffect(() => {
    saveUserRoutes(userRoutes);
  }, [userRoutes]);

  const items = useMemo(() => activeRoute.items || [], [activeRoute]);
  const selectedItem = useMemo(
    () => items.find((it) => it.id === selectedItemId) || items[0] || null,
    [items, selectedItemId]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        it.zone.toLowerCase().includes(q) ||
        it.spot.toLowerCase().includes(q)
    );
  }, [items, query]);

  // Compute preview route for Screen 1 and live navigation
  const activePath = useMemo(() => {
    if (path.length > 0 && (screen === 'nav' || screen === 'approach' || screen === 'found')) {
      return path;
    }
    const startId = activeRoute.nodes[0]?.id;
    const targetId = selectedItem?.nodeId;
    return startId && targetId ? findRoutePath(activeRoute, startId, targetId) : [];
  }, [activeRoute, path, screen, selectedItem]);

  const stepInfo = useMemo(
    () => getNavStepInfo(activeRoute, activePath, pathIndex, selectedItem),
    [activeRoute, activePath, pathIndex, selectedItem]
  );

  // Auto-advance Screen 3 (Approaching/Scanning) -> Screen 4 (Match Found) after ~2.4s
  useEffect(() => {
    if (screen !== 'approach') return undefined;
    const timer = window.setTimeout(() => {
      setBoxOffset({ x: 0, y: 0 });
      setScreen('found');
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [screen]);

  const handleCameraStatus = useCallback((status) => {
    setCamStatus(status);
  }, []);

  const handleRouteSwitch = (id) => {
    const next = allRoutes.find((r) => r.id === id);
    if (!next) return;
    setRouteId(id);
    setSelectedItemId(next.items[0]?.id || '');
    setCurrentNodeId(next.nodes[0]?.id || '');
    setPath([]);
    setPathIndex(0);
    setQuery('');
  };

  const handleStartNav = () => {
    if (!selectedItem) return;
    const startId = activeRoute.nodes[0]?.id;
    const nextPath = findRoutePath(activeRoute, startId, selectedItem.nodeId);
    setCurrentNodeId(startId);
    setPath(nextPath);
    setPathIndex(0);
    setBoxOffset({ x: 0, y: 0 });
    setScreen(nextPath.length <= 1 ? 'approach' : 'nav');
  };

  const handleNextStep = () => {
    if (pathIndex >= activePath.length - 1) {
      setScreen('approach');
      return;
    }
    const nextIdx = pathIndex + 1;
    setPathIndex(nextIdx);
    setCurrentNodeId(activePath[nextIdx]);
    if (nextIdx >= activePath.length - 1) {
      setScreen('approach');
    }
  };

  const handlePrevStep = () => {
    if (pathIndex <= 0) return;
    const prevIdx = pathIndex - 1;
    setPathIndex(prevIdx);
    setCurrentNodeId(activePath[prevIdx]);
  };

  const handleSaveRecordedRoute = (newRoute) => {
    setUserRoutes((prev) => [newRoute, ...prev]);
    setRouteId(newRoute.id);
    const firstItem = newRoute.items[0];
    setSelectedItemId(firstItem?.id || '');
    const startId = newRoute.nodes[0]?.id;
    const nextPath = firstItem ? findRoutePath(newRoute, startId, firstItem.nodeId) : [startId];
    setCurrentNodeId(startId);
    setPath(nextPath);
    setPathIndex(0);
    setScreen('nav');
  };

  // Drag handler for Screen 4 bounding box (lets user place box directly over real object)
  const onBoxPointerDown = (e) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: boxOffset.x,
      origY: boxOffset.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };
  const onBoxPointerMove = (e) => {
    if (!dragRef.current) return;
    setBoxOffset({
      x: Math.max(-100, Math.min(100, dragRef.current.origX + (e.clientX - dragRef.current.startX))),
      y: Math.max(-160, Math.min(160, dragRef.current.origY + (e.clientY - dragRef.current.startY))),
    });
  };
  const onBoxPointerUp = () => {
    dragRef.current = null;
  };

  const cameraActive = screen === 'nav' || screen === 'approach' || screen === 'found' || screen === 'record';

  return (
    <main className="app-shell">
      {/* Pure Live Rear Camera Background (zero dark wireframe 3D walls!) */}
      <LiveCameraFeed active={cameraActive} onStatusChange={handleCameraStatus} />

      {/* =========================================
          SCREEN 1: SEARCH & ENTRY (Light Card)
          ========================================= */}
      {screen === 'search' && (
        <section className="screen-search" aria-label="Search and entry">
          <div className="entry-card">
            <div className="entry-topbar">
              <div className="entry-search-bar">
                <SearchIcon size={16} />
                <input
                  id="product-search-input"
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search item (e.g. Cookies, Soap, Keys)"
                  autoComplete="off"
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                    <CloseIcon size={14} />
                  </button>
                )}
              </div>

              <select
                id="map-selector"
                className="entry-route-select"
                value={activeRoute.id}
                onChange={(e) => handleRouteSwitch(e.target.value)}
                aria-label="Choose location"
              >
                {allRoutes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedItem && (
              <div className="found-status-banner">
                <span className="green-dot" />
                <span>
                  <strong>FOUND:</strong> {selectedItem.name} — {selectedItem.zone}, {selectedItem.spot}
                </span>
              </div>
            )}

            {/* Clean Light Floorplan with Green Route Line */}
            <RoutePlan route={activeRoute} path={activePath} currentNodeId={activeRoute.nodes[0]?.id} />

            {/* Quick item chips */}
            <div className="entry-items-row" role="listbox" aria-label="Items">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  id={`product-${item.id}`}
                  type="button"
                  role="option"
                  aria-selected={selectedItem?.id === item.id}
                  className={`entry-item-pill ${selectedItem?.id === item.id ? 'active' : ''}`}
                  onClick={() => setSelectedItemId(item.id)}
                >
                  <span>{item.name}</span>
                  <small>{item.spot}</small>
                </button>
              ))}
            </div>

            <div className="entry-cta-row">
              <button
                id="btn-record-route"
                type="button"
                className="light-btn-secondary"
                onClick={() => setScreen('record')}
              >
                <PlusIcon size={15} />
                <span>Record Path</span>
              </button>
              <button
                id="btn-find-in-store"
                type="button"
                className="green-btn-primary"
                disabled={!selectedItem}
                onClick={handleStartNav}
              >
                <span>Start AR Nav</span>
                <ChevronRightIcon size={17} />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* =========================================
          SCREEN 2: VISUAL LIVE CAMERA NAVIGATION
          ========================================= */}
      {screen === 'nav' && selectedItem && (
        <section className="screen-ar-nav" aria-label="Live camera navigation">
          {/* Top Centered Dark Translucent Direction Pill */}
          <div className="ar-top-bar">
            <button
              type="button"
              className="ar-circle-btn"
              onClick={() => setScreen('search')}
              aria-label="Back"
            >
              <ChevronLeftIcon size={18} />
            </button>

            <div className="ar-nav-pill">
              <strong>{stepInfo.title}</strong>
              <span>{stepInfo.subtitle}</span>
            </div>

            <span className="ar-cam-badge" title="Camera status">
              {camStatus === 'live' ? 'LIVE' : 'DEMO'}
            </span>
          </div>

          {/* Glowing Green 3D-Perspective Floor Chevrons */}
          <div
            className={`ar-floor-chevrons turn-${stepInfo.turn}`}
            onClick={handleNextStep}
            role="button"
            tabIndex={0}
            aria-label="Tap to step forward"
          >
            <div className="chevron-stack">
              <span className="ar-chev c3" />
              <span className="ar-chev c2" />
              <span className="ar-chev c1" />
            </div>
          </div>

          {/* Bottom Controls + Light Corner Minimap */}
          <div className="ar-bottom-bar">
            <div className="ar-step-controls">
              <button
                id="btn-prev-step"
                type="button"
                className="ar-circle-btn"
                disabled={pathIndex === 0}
                onClick={handlePrevStep}
                aria-label="Previous step"
              >
                <ChevronLeftIcon size={18} />
              </button>
              <button
                id="btn-next-step"
                type="button"
                className="ar-step-next-btn"
                onClick={handleNextStep}
              >
                <span>{stepInfo.isLast ? 'Arrived' : 'Next Step'}</span>
                <ChevronRightIcon size={16} />
              </button>
            </div>

            <RoutePlan
              route={activeRoute}
              path={activePath}
              currentNodeId={currentNodeId}
              compact
              onSelectNode={(nId) => {
                const idx = activePath.indexOf(nId);
                if (idx >= 0) {
                  setPathIndex(idx);
                  setCurrentNodeId(nId);
                  if (idx >= activePath.length - 1) setScreen('approach');
                }
              }}
            />
          </div>
        </section>
      )}

      {/* =========================================
          SCREEN 3: APPROACHING TARGET RACK / SPOT
          ========================================= */}
      {screen === 'approach' && selectedItem && (
        <section className="screen-ar-approach" aria-label="Approaching target shelf">
          <div className="ar-top-bar">
            <button
              type="button"
              className="ar-circle-btn"
              onClick={() => setScreen('nav')}
              aria-label="Back"
            >
              <ChevronLeftIcon size={18} />
            </button>

            <div className="ar-scan-pill">
              <CheckCircleIcon size={16} />
              <span>Arrived at {selectedItem.spot} — Scanning...</span>
            </div>

            <div style={{ width: 38 }} />
          </div>

          {/* Center Green Target Reticle + Shelf Callout */}
          <div
            className="approach-center-wrap"
            onClick={() => setScreen('found')}
            role="button"
            tabIndex={0}
            aria-label="Tap when shelf is in view"
          >
            <div className="approach-reticle">
              <span className="reticle-ring outer" />
              <span className="reticle-ring inner" />
              <span className="reticle-core" />
            </div>

            <div className="approach-callout">
              <span>Look at {selectedItem.shelf}</span>
            </div>
          </div>

          {/* Upward Green Guiding Chevrons */}
          <div className="approach-floor-guide" aria-hidden="true">
            <span className="ar-chev-up u3" />
            <span className="ar-chev-up u2" />
            <span className="ar-chev-up u1" />
            <span className="approach-anchor-dot" />
          </div>
        </section>
      )}

      {/* =========================================
          SCREEN 4: AR SHELF DISCOVERY & MATCH
          ========================================= */}
      {screen === 'found' && selectedItem && (
        <section className="screen-ar-found" aria-label="Item detected and matched">
          <div className="ar-top-bar">
            <button
              type="button"
              className="ar-circle-btn"
              onClick={() => setScreen('search')}
              aria-label="Back to search"
            >
              <ChevronLeftIcon size={18} />
            </button>
            <span className="ar-cam-badge">
              {camStatus === 'live' ? 'AR MATCH' : 'DEMO MATCH'}
            </span>
            <button
              type="button"
              className="ar-circle-btn"
              onClick={() => setScreen('search')}
              aria-label="Close"
            >
              <CloseIcon size={17} />
            </button>
          </div>

          {/* Subtle Neighboring Ghost Boxes + Draggable Green Target Box */}
          <div className="discovery-stage">
            <div className="ghost-box left" aria-hidden="true" />
            <div className="ghost-box right" aria-hidden="true" />

            <div
              className="target-match-group"
              style={{ transform: `translate(${boxOffset.x}px, ${boxOffset.y}px)` }}
              onPointerDown={onBoxPointerDown}
              onPointerMove={onBoxPointerMove}
              onPointerUp={onBoxPointerUp}
              onPointerCancel={onBoxPointerUp}
            >
              <div className="target-match-box">
                <span className="tb-corner tl" />
                <span className="tb-corner tr" />
                <span className="tb-corner bl" />
                <span className="tb-corner br" />
              </div>

              <div className="target-match-badge">
                <strong>{selectedItem.name}</strong>
                <div className="target-match-meta">
                  {selectedItem.price > 0 && <span>₹{selectedItem.price.toFixed(2)}</span>}
                  <span className="badge-found-txt">Found!</span>
                </div>
                <div className="target-match-slot">
                  <CheckCircleIcon size={13} />
                  <span>{selectedItem.slot}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Dark Verification Pill */}
          <div className="discovery-bottom">
            <div className="match-status-pill">
              <div className="match-status-dot" />
              <div className="match-status-text">
                <strong>HyperVision Core</strong>
                <span>Target Matched · Confidence {selectedItem.confidence}%</span>
              </div>
              <button
                id="btn-found-it"
                type="button"
                className="match-done-btn"
                onClick={() => setScreen('search')}
              >
                Done
              </button>
            </div>
          </div>
        </section>
      )}

      {/* =========================================
          OPTIONAL: WALK & RECORD ROUTE (No Photos!)
          ========================================= */}
      {screen === 'record' && (
        <QuickRecordOverlay
          onSave={handleSaveRecordedRoute}
          onCancel={() => setScreen('search')}
        />
      )}
    </main>
  );
}
