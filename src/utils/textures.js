import * as THREE from 'three';

/**
 * Generates crisp procedural CanvasTexture assets so the demo has
 * zero external image dependencies and stays ultra-lightweight.
 */

export function createAisleSignTexture(aisleLabel, category, accentHex = '#22d3ee') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  // Deep slate backing
  ctx.fillStyle = 'rgba(7, 17, 29, 0.94)';
  roundRect(ctx, 8, 8, 496, 144, 22);
  ctx.fill();

  // Accent bar
  ctx.fillStyle = accentHex;
  roundRect(ctx, 24, 30, 10, 100, 5);
  ctx.fill();

  // Subtle rim stroke
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3;
  roundRect(ctx, 8, 8, 496, 144, 22);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Aisle title
  ctx.fillStyle = accentHex;
  ctx.font = '700 30px Inter, system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(aisleLabel, 54, 34, 430);

  // Category subtitle
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 36px Inter, system-ui, sans-serif';
  ctx.fillText(category, 54, 78, 430);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProductLabelTexture(product) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  // Base package color
  ctx.fillStyle = product.color || '#f1f5f9';
  ctx.fillRect(0, 0, 256, 192);

  // Top & bottom brand bands
  ctx.fillStyle = product.bandColor || '#0e7490';
  ctx.fillRect(0, 0, 256, 46);
  ctx.fillRect(0, 152, 256, 40);

  // Brand name
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((product.brand || '').toUpperCase(), 128, 24);

  // Product title (wrapped lightly)
  const isDarkBg = ['#451a03', '#0f172a', '#1e293b'].includes(product.color);
  ctx.fillStyle = isDarkBg ? '#f8fafc' : '#0f172a';
  ctx.font = '700 21px Inter, system-ui, sans-serif';
  const shortName = product.name.replace(product.brand, '').trim() || product.name;
  const words = shortName.split(' ');
  if (words.length <= 2) {
    ctx.fillText(shortName, 128, 92);
  } else {
    const mid = Math.ceil(words.length / 2);
    ctx.fillText(words.slice(0, mid).join(' '), 128, 78);
    ctx.fillText(words.slice(mid).join(' '), 128, 108);
  }

  // Unit & price pill
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(`₹${product.price} · ${product.unit}`, 128, 172);

  // Subtle side borders
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 188);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createRackCodeTexture(code, accentHex = '#22d3ee') {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#09131e';
  roundRect(ctx, 4, 4, 152, 88, 14);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  roundRect(ctx, 4, 4, 152, 88, 14);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 42px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 80, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createFloorTileTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0d1a28';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle grid cross lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);

  // Minor subdivision
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  // Corner anchor crosshairs
  ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
  ctx.fillRect(0, 0, 6, 2);
  ctx.fillRect(0, 0, 2, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
