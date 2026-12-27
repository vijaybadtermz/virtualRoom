import React, { useState } from 'react';
import { QUICK_ITEMS } from '../storeData';
import {
  CloseIcon,
  CheckCircleIcon,
  ArrowUpIcon,
  ArrowLeftTurnIcon,
  ArrowRightTurnIcon,
  PlusIcon,
} from './Icons';

/**
 * Ultra-simple invisible breadcrumb recorder over live camera.
 * No photos, no 2D drawing, no 3D walls — just tap your steps as you walk!
 */
export default function QuickRecordOverlay({ onSave, onCancel }) {
  const [routeName, setRouteName] = useState('My House');
  const [startLabel, setStartLabel] = useState('Main Door');
  const [steps, setSteps] = useState([
    { id: 'n0', label: 'Main Door', x: 50, y: 86, heading: 0, distance: 3, turn: 'straight' },
  ]);
  const [heading, setHeading] = useState(0); // 0=Up, 90=Right, 180=Down, 270=Left
  const [itemName, setItemName] = useState('House Keys');
  const [shelfLabel, setShelfLabel] = useState('Middle Shelf');
  const [showFinish, setShowFinish] = useState(false);

  const addStep = (turn) => {
    const newHeading =
      turn === 'left' ? (heading + 270) % 360 : turn === 'right' ? (heading + 90) % 360 : heading;
    const prev = steps[steps.length - 1];
    const rad = (newHeading * Math.PI) / 180;
    const distUnits = 20;
    const nx = Math.max(12, Math.min(88, Math.round(prev.x + Math.sin(rad) * distUnits)));
    const ny = Math.max(12, Math.min(88, Math.round(prev.y - Math.cos(rad) * distUnits)));

    setHeading(newHeading);
    setSteps((old) => [
      ...old,
      {
        id: `n${old.length}`,
        label: `Step ${old.length}`,
        x: nx,
        y: ny,
        heading: newHeading,
        distance: 3,
        turn,
      },
    ]);
  };

  const handleComplete = () => {
    const finalSteps = steps.map((s, idx) =>
      idx === 0
        ? { ...s, label: startLabel.trim() || 'Start' }
        : idx === steps.length - 1
        ? { ...s, label: itemName.trim() ? `${itemName.trim()} Spot` : 'Destination' }
        : s
    );

    const edges = [];
    for (let i = 0; i < finalSteps.length - 1; i++) {
      edges.push([finalSteps[i].id, finalSteps[i + 1].id]);
    }

    const lastNode = finalSteps[finalSteps.length - 1];
    const preset = QUICK_ITEMS.find((q) => q.name.toLowerCase() === itemName.trim().toLowerCase());

    const newRoute = {
      id: `custom_${Date.now().toString(36)}`,
      name: routeName.trim() || 'My House',
      type: 'home',
      nodes: finalSteps,
      edges,
      blocks: finalSteps.map((s) => ({ x: Math.max(4, s.x - 8), y: Math.max(4, s.y - 6), w: 16, h: 12 })),
      items: [
        {
          id: `item_${Date.now().toString(36)}`,
          name: itemName.trim() || 'My Item',
          zone: lastNode.label,
          spot: lastNode.label,
          shelf: shelfLabel.trim() || 'Middle Shelf',
          slot: preset?.slot || 'Slot 1',
          price: preset?.price ?? 0,
          confidence: 94,
          stock: 1,
          nodeId: lastNode.id,
        },
      ],
    };

    onSave(newRoute);
  };

  return (
    <section className="record-overlay" aria-label="Record walking route">
      <div className="record-top">
        <div className="ar-dark-pill">
          <span className="rec-dot" />
          <span>Recording · {steps.length} {steps.length === 1 ? 'spot' : 'spots'}</span>
        </div>
        <button type="button" className="ar-circle-btn" onClick={onCancel} aria-label="Cancel">
          <CloseIcon size={18} />
        </button>
      </div>

      {/* Tiny live breadcrumb preview */}
      <div className="record-mini-card">
        <svg viewBox="0 0 100 100" className="plan-svg">
          <rect x="0" y="0" width="100" height="100" rx="10" fill="#ffffff" />
          {steps.length > 1 && (
            <polyline
              points={steps.map((s) => `${s.x},${s.y}`).join(' ')}
              fill="none"
              stroke="#22c55e"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {steps.map((s, idx) => (
            <circle
              key={s.id}
              cx={s.x}
              cy={s.y}
              r={idx === steps.length - 1 ? 4.2 : 2.8}
              fill={idx === 0 ? '#111827' : '#16a34a'}
            />
          ))}
        </svg>
      </div>

      {!showFinish ? (
        <div className="record-bottom-card">
          <div className="record-hint">Walk from <strong>{startLabel}</strong> and tap each move:</div>
          <div className="record-btn-grid">
            <button type="button" className="record-dir-btn" onClick={() => addStep('left')}>
              <ArrowLeftTurnIcon size={20} />
              <span>Left</span>
            </button>
            <button type="button" className="record-dir-btn straight" onClick={() => addStep('straight')}>
              <ArrowUpIcon size={20} />
              <span>Forward</span>
            </button>
            <button type="button" className="record-dir-btn" onClick={() => addStep('right')}>
              <ArrowRightTurnIcon size={20} />
              <span>Right</span>
            </button>
          </div>
          <div className="record-action-row">
            <button
              type="button"
              className="light-btn-secondary"
              disabled={steps.length <= 1}
              onClick={() => setSteps((old) => old.slice(0, -1))}
            >
              Undo
            </button>
            <button
              type="button"
              className="green-btn-primary"
              disabled={steps.length < 2}
              onClick={() => setShowFinish(true)}
            >
              <PlusIcon size={16} />
              <span>Pin Item Here</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="record-bottom-card">
          <strong className="record-sheet-title">Save Route & Item</strong>
          <div className="record-field-grid">
            <input
              type="text"
              className="light-input"
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              placeholder="Place name (My House)"
            />
            <input
              type="text"
              className="light-input"
              value={startLabel}
              onChange={(e) => setStartLabel(e.target.value)}
              placeholder="Start (Main Door)"
            />
          </div>
          <div className="quick-chip-row">
            {QUICK_ITEMS.map((q) => (
              <button
                key={q.name}
                type="button"
                className={`light-chip ${itemName === q.name ? 'active' : ''}`}
                onClick={() => {
                  setItemName(q.name);
                  setShelfLabel(q.shelf);
                }}
              >
                {q.name}
              </button>
            ))}
          </div>
          <div className="record-field-grid">
            <input
              type="text"
              className="light-input"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Item name"
            />
            <input
              type="text"
              className="light-input"
              value={shelfLabel}
              onChange={(e) => setShelfLabel(e.target.value)}
              placeholder="Shelf / Spot"
            />
          </div>
          <div className="record-action-row">
            <button type="button" className="light-btn-secondary" onClick={() => setShowFinish(false)}>
              Back
            </button>
            <button type="button" className="green-btn-primary" onClick={handleComplete}>
              <CheckCircleIcon size={17} />
              <span>Save & Navigate</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
