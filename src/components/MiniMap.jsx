import React, { useMemo } from 'react';
import { computeMapBounds, getNodeById, getFurnitureById } from '../storeData';

/**
 * Dynamic 2D top-down SVG minimap rendering any user-mapped house or store layout.
 */
export default function MiniMap({
  mapData,
  currentNodeId,
  path = [],
  headingYaw = 0,
  targetProduct,
  onSelectNode,
}) {
  const bounds = useMemo(() => computeMapBounds(mapData), [mapData]);
  const { minX, maxX, minZ, maxZ } = bounds;
  const spanX = Math.max(4, maxX - minX);
  const spanZ = Math.max(4, maxZ - minZ);

  const width = 140;
  const height = 140;
  const pad = 12;

  const mapX = (x) => pad + ((x - minX) / spanX) * (width - pad * 2);
  const mapY = (z) => pad + ((z - minZ) / spanZ) * (height - pad * 2);
  const scaleX = (w) => (w / spanX) * (width - pad * 2);
  const scaleY = (d) => (d / spanZ) * (height - pad * 2);

  const pathPoints = path
    .map((id) => getNodeById(mapData, id))
    .filter(Boolean)
    .map((n) => `${mapX(n.x).toFixed(1)},${mapY(n.z).toFixed(1)}`)
    .join(' ');

  const destId = path.length > 0 ? path[path.length - 1] : null;
  const currNode = getNodeById(mapData, currentNodeId);
  const targetFurn = getFurnitureById(mapData, targetProduct?.furnitureId);
  const coneRotationDeg = (-headingYaw * 180) / Math.PI;

  return (
    <div className="minimap-card" aria-label="2D top-down map">
      <div className="minimap-header">
        <span className="minimap-title">Map</span>
        <span className="minimap-code">
          {targetFurn ? targetFurn.label.slice(0, 8) : mapData?.type === 'home' ? 'HOME' : 'LIVE'}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="minimap-svg" role="img" aria-label="Route map">
        <rect
          x="5"
          y="5"
          width={width - 10}
          height={height - 10}
          rx="10"
          fill="rgba(7, 17, 29, 0.78)"
          stroke="rgba(148, 163, 184, 0.2)"
          strokeWidth="1"
        />

        {/* Room zones */}
        {(mapData?.rooms || []).map((room) => {
          const rw = scaleX(room.width);
          const rh = scaleY(room.depth);
          return (
            <rect
              key={room.id}
              x={mapX(room.x) - rw / 2}
              y={mapY(room.z) - rh / 2}
              width={rw}
              height={rh}
              rx="4"
              fill={`${room.color || '#22d3ee'}18`}
              stroke={`${room.color || '#22d3ee'}55`}
              strokeWidth="0.9"
            />
          );
        })}

        {/* Furniture / racks */}
        {(mapData?.furniture || []).map((furn) => {
          const isZLen = furn.facing === '+x' || furn.facing === '-x';
          const fw = scaleX(isZLen ? furn.depth : furn.length);
          const fh = scaleY(isZLen ? furn.length : furn.depth);
          const isTarget = targetProduct?.furnitureId === furn.id;
          return (
            <rect
              key={furn.id}
              x={mapX(furn.x) - fw / 2}
              y={mapY(furn.z) - fh / 2}
              width={Math.max(4, fw)}
              height={Math.max(4, fh)}
              rx="2"
              fill={isTarget ? 'rgba(16, 185, 129, 0.48)' : 'rgba(100, 116, 139, 0.34)'}
              stroke={isTarget ? '#10b981' : furn.accentColor || '#64748b'}
              strokeWidth={isTarget ? 1.4 : 0.7}
            />
          );
        })}

        {/* Base walkable edges */}
        {(mapData?.edges || []).map(([aId, bId]) => {
          const a = getNodeById(mapData, aId);
          const b = getNodeById(mapData, bId);
          if (!a || !b) return null;
          return (
            <line
              key={`${aId}-${bId}`}
              x1={mapX(a.x)}
              y1={mapY(a.z)}
              x2={mapX(b.x)}
              y2={mapY(b.z)}
              stroke="rgba(148, 163, 184, 0.28)"
              strokeWidth="1.4"
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Active BFS path */}
        {path.length > 1 && (
          <>
            <polyline
              points={pathPoints}
              fill="none"
              stroke="rgba(34, 211, 238, 0.32)"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={pathPoints}
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* Heading cone */}
        {currNode && (
          <g transform={`translate(${mapX(currNode.x)}, ${mapY(currNode.z)}) rotate(${coneRotationDeg})`}>
            <path d="M 0 0 L -8 -18 A 20 20 0 0 1 8 -18 Z" fill="rgba(34, 211, 238, 0.28)" />
          </g>
        )}

        {/* Waypoint nodes */}
        {(mapData?.nodes || []).map((node) => {
          const cx = mapX(node.x);
          const cy = mapY(node.z);
          const isCurrent = node.id === currentNodeId;
          const isDest = node.id === destId;
          const inPath = path.includes(node.id);
          return (
            <g
              key={node.id}
              onClick={() => onSelectNode && onSelectNode(node.id)}
              style={{ cursor: onSelectNode ? 'pointer' : 'default' }}
            >
              {isDest && (
                <circle
                  cx={cx}
                  cy={cy}
                  r="7.5"
                  fill="rgba(16, 185, 129, 0.22)"
                  stroke="#10b981"
                  strokeWidth="1.2"
                  className="minimap-pulse"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isCurrent ? 4.6 : isDest ? 4.0 : 3.0}
                fill={isCurrent ? '#ffffff' : isDest ? '#10b981' : inPath ? '#22d3ee' : '#64748b'}
                stroke="#071019"
                strokeWidth="1.3"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
