import React from 'react';

/**
 * Clean light-themed architectural floorplan (matching Screen 1 & Screen 2 corner minimap).
 * Soft gray room/rack blocks with a glowing green route line.
 */
export default function RoutePlan({
  route,
  path = [],
  currentNodeId,
  compact = false,
  onSelectNode,
}) {
  const nodes = route?.nodes || [];
  const blocks = route?.blocks || [];

  const getNode = (id) => nodes.find((n) => n.id === id);

  const pathPoints = path
    .map(getNode)
    .filter(Boolean)
    .map((n) => `${n.x},${n.y}`)
    .join(' ');

  const destId = path.length > 0 ? path[path.length - 1] : null;
  const startId = path.length > 0 ? path[0] : nodes[0]?.id;

  return (
    <div className={compact ? 'mini-plan-card' : 'main-plan-card'}>
      <svg viewBox="0 0 100 100" className="plan-svg" role="img" aria-label="Floorplan route">
        {/* Clean light background */}
        <rect x="0" y="0" width="100" height="100" rx="8" fill="#f3f4f6" />

        {/* Subtle wall frame */}
        <rect
          x="5"
          y="5"
          width="90"
          height="90"
          rx="5"
          fill="#ffffff"
          stroke="#d1d5db"
          strokeWidth="1.2"
        />

        {/* Room / Rack soft gray blocks */}
        {blocks.map((b, idx) => (
          <rect
            key={idx}
            x={b.x}
            y={b.y}
            width={b.w}
            height={b.h}
            rx="1.8"
            fill="#e5e7eb"
            stroke="#cbd5e1"
            strokeWidth="0.8"
          />
        ))}

        {/* Soft background edges */}
        {(route?.edges || []).map(([aId, bId]) => {
          const a = getNode(aId);
          const b = getNode(bId);
          if (!a || !b) return null;
          return (
            <line
              key={`${aId}-${bId}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke="#e5e7eb"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          );
        })}

        {/* Glowing green active route line */}
        {path.length > 1 && (
          <>
            <polyline
              points={pathPoints}
              fill="none"
              stroke="rgba(34, 197, 94, 0.28)"
              strokeWidth={compact ? 6.5 : 5.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={pathPoints}
              fill="none"
              stroke="#22c55e"
              strokeWidth={compact ? 3 : 2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* Waypoint nodes */}
        {nodes.map((node) => {
          const isCurr = node.id === currentNodeId;
          const isDest = node.id === destId;
          const isStart = node.id === startId;

          return (
            <g
              key={node.id}
              onClick={() => onSelectNode && onSelectNode(node.id)}
              style={{ cursor: onSelectNode ? 'pointer' : 'default' }}
            >
              {isDest && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={compact ? 6.5 : 5.2}
                  fill="rgba(34, 197, 94, 0.24)"
                  stroke="#16a34a"
                  strokeWidth="1"
                  className="plan-pulse"
                />
              )}
              <circle
                cx={node.x}
                cy={node.y}
                r={isCurr ? (compact ? 4.2 : 3.2) : isDest ? (compact ? 3.5 : 2.8) : isStart ? 2.4 : 1.7}
                fill={isCurr ? '#111827' : isDest ? '#16a34a' : isStart ? '#22c55e' : '#9ca3af'}
                stroke="#ffffff"
                strokeWidth="1"
              />
              {!compact && (isStart || isDest) && (
                <text
                  x={node.x}
                  y={isDest ? node.y - 6 : node.y + 7}
                  textAnchor="middle"
                  fontSize="4.6"
                  fontWeight="700"
                  fill={isDest ? '#15803d' : '#4b5563'}
                  fontFamily="Inter, system-ui, sans-serif"
                >
                  {node.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
