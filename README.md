# HyperVision Store Nav Demo

Lightweight, mobile-first spatial visual supermarket navigation prototype built with **React**, **Vite**, and **Three.js** (zero backend, no WebXR required).

## Features

- **Welcome & Search**: Dark-glass mobile UI with search bar, category filters, and 6 mapped supermarket products (`aisle`, `rack`, `shelf`, `slot`, `nodeId`, `price`, `stock`).
- **Room Scan Phase**: Requests rear camera via `getUserMedia` with automatic/manual **Demo Room Feed** fallback, spatial scan reticle, `0% → 100%` progress (~3s), and a **Complete Scan** skip button.
- **Virtual Room & Street-View Navigation**: Interactive Three.js supermarket with wireframe/translucent racks, procedural Canvas textures, optional **AR Overlay** toggle, BFS shortest-path routing, animated floor chevron arrows, clickable 2D top-down minimap with heading cone, and drag-to-look / step-by-step navigation.
- **Arrived & Shelf Discovery**: 3D-to-2D projected bounding box locked onto the target product's shelf slot, **I Found It** flow, and **Inventory Check** simulation with unit markers and quick confirm/edit count controls.

## Project Structure

- `src/storeData.js` — Single-source store layout, waypoint graph (`Entrance → Main Aisle → Aisle 1 → Aisle 2 → Aisle 3`), racks, products, and BFS routing helpers.
- `src/components/VirtualStoreScene.jsx` — Lightweight Three.js virtual supermarket renderer, AR mode toggle, glowing arrows, and 3D-to-2D bounding-box projection.
- `src/components/CameraBackdrop.jsx` — `getUserMedia` camera stream + procedural Demo Room fallback.
- `src/components/MiniMap.jsx` — Compact 2D SVG top-down floor map with live heading cone and clickable nodes.
- `src/utils/textures.js` — Procedural Canvas textures for aisle signs, rack codes, product boxes, and floor tiles.

## Run Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```