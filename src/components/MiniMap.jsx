import React from 'react';
import { NODES, EDGES, RACKS, STORE_META } from '../storeData';

/**
 * Compact 2D top-down minimap showing store racks, graph edges,
 * active BFS route, live user heading cone, and clickable nodes.
 */
export default function MiniMap({
  currentNodeId,
  path = [],
  headingYaw = 0,
  targetProduct,
  onSelectNode,
}) {
  const { minX, maxX, minZ, maxZ } = STORE_META.bounds;
  const width = 140;
  const height = 148;
  const pad = 12;

  const mapX = (x) => pad + ((x - minX) / (maxX - minX)) * (width - pad * 2);
  const mapY = (z) => pad + ((z - minZ) / (maxZ - minZ)) * (height - pad * 2);

  const scaleX = (w) => (w / (maxX - minX)) * (width - pad * 2);
  const scaleY = (d) => (d / (maxZ - minZ)) * (height - pad * 2);

  const pathPoints = path
    .map((id) => NODES[id])
    .filter(Boolean)
    .map((n) => `${mapX(n.x).toFixed(1)},${mapY(n.z).toFixed(1)}`)
    .join(' ');

  const destId = path.length > 0 ? path[path.length - 1] : null;
  const currNode = NODES[currentNodeId];

  // Three.js yaw=0 faces North (-Z, which is UP on minimap => -90deg in SVG)
  // Positive yaw rotates CCW (West = -X), so SVG angle in degrees is (-yaw * 180/PI)
  const coneRotationDeg = (-headingYaw * 180) / Math.PI;

  return (
    <div className="minimap-card" aria-label="2D top-down store minimap">
      <div className="minimap-header">
        <span className="minimap-title">Map</span>
        <span className="minimap-code">{targetProduct?.rack || 'LIVE'}</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="minimap-svg"
        role="img"
        aria-label="Store layout showing route to product"
      >
        {/* Floor perimeter */}
        <rect
          x="6"
          y="6"
          width={width - 12}
          height={height - 12}
          rx="10"
          fill="rgba(7, 17, 29, 0.72)"
          stroke="rgba(148, 163, 184, 0.22)"
          strokeWidth="1"
        />

        {/* Racks */}
        {RACKS.map((rack) => {
          const isZLen = rack.facing === '+x' || rack.facing === '-x';
          const rw = scaleX(isZLen ? rack.depth : rack.length);
          const rh = scaleY(isZLen ? rack.length : rack.depth);
          const rx = mapX(rack.x) - rw / 2;
          const ry = mapY(rack.z) - rh / 2;
          const isTargetRack = targetProduct?.rackId === rack.id;

          return (
            <g key={rack.id}>
              <rect
                x={rx}
                y={ry}
                width={rw}
                height={rh}
                rx="2"
                fill={
                  isTargetRack
                    ? 'rgba(16, 185, 129, 0.38)'
                    : rack.interactive
                    ? 'rgba(34, 211, 238, 0.18)'
                    : 'rgba(100, 116, 139, 0.18)'
                }
                stroke={
                  isTargetRack
                    ? '#10b981'
                    : rack.interactive
                    ? 'rgba(34, 211, 238, 0.55)'
                    : 'rgba(100, 116, 139, 0.32)'
                }
                strokeWidth={isTargetRack ? '1.5' : '0.8'}
              />
            </g>
          );
        })}

        {/* Base graph connections */}
        {EDGES.map(([aId, bId]) => {
          const a = NODES[aId];
          const b = NODES[bId];
          if (!a || !b) return null;
          return (
            <line
              key={`${aId}-${bId}`}
              x1={mapX(a.x)}
              y1={mapY(a.z)}
              x2={mapX(b.x)}
              y2={mapY(b.z)}
              stroke="rgba(148, 163, 184, 0.28)"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Active BFS path polyline */}
        {path.length > 1 && (
          <>
            <polyline
              points={pathPoints}
              fill="none"
              stroke="rgba(34, 211, 238, 0.35)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={pathPoints}
              fill="none"
              stroke="#22d3ee"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* User live heading cone */}
        {currNode && (
          <g
            transform={`translate(${mapX(currNode.x)}, ${mapY(currNode.z)}) rotate(${coneRotationDeg})`}
          >
            <path
              d="M 0 0 L -9 -19 A 21 21 0 0 1 9 -19 Z"
              fill="rgba(34, 211, 238, 0.26)"
            />
          </g>
        )}

        {/* Waypoint nodes */}
        {Object.values(NODES).map((node) => {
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
                  r="8"
                  fill="rgba(16, 185, 129, 0.22)"
                  stroke="#10b981"
                  strokeWidth="1.2"
                  className="minimap-pulse"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isCurrent ? 4.8 : isDest ? 4.2 : 3.2}
                fill={isCurrent ? '#ffffff' : isDest ? '#10b981' : inPath ? '#22d3ee' : '#64748b'}
                stroke="#071019"
                strokeWidth="1.4"
              />
            </g>
          );
        })}

        {/* Compact Entrance / Rack labels */}
        <text
          x={mapX(NODES.entrance.x)}
          y={mapY(NODES.entrance.z) + 12}
          textAnchor="middle"
          fontSize="6.5"
          fill="#94a3b8"
          fontFamily="JetBrains Mono, monospace"
        >
          ENT
        </text>
        <text
          x={mapX(NODES.aisle_1.x) - 10}
          y={mapY(NODES.aisle_1.z) + 2}
          textAnchor="end"
          fontSize="6.5"
          fill="#67e8f9"
          fontFamily="JetBrains Mono, monospace"
        >
          1A
        </text>
        <text
          x={mapX(NODES.aisle_2.x) - 10}
          y={mapY(NODES.aisle_2.z) + 2}
          textAnchor="end"
          fontSize="6.5"
          fill="#7dd3fc"
          fontFamily="JetBrains Mono, monospace"
        >
          2B
        </text>
        <text
          x={mapX(NODES.aisle_3.x)}
          y={mapY(NODES.aisle_3.z) - 12}
          textAnchor="middle"
          fontSize="6.5"
          fill="#6ee7b7"
          fontFamily="JetBrains Mono, monospace"
        >
          3A
        </text>
      </svg>
    </div>
  );
}
