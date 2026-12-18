// art.js — all of the game's pictures, drawn with canvas paths at
// runtime: suit shapes (never text alone), per-card procedural art,
// warden portraits, the furnace-lit table, card backs and flames.

import { SUITS } from './catalog.js';
import { roundRect } from './fx.js';

// A suit is a shape first: triangle, circle, diamond, star. Colour
// backs the shape up, so the four suits read at thumbnail size and
// for colour-blind players alike.
export function drawSuitShape(ctx, suitId, x, y, size, color) {
  const suit = SUITS[suitId];
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color || suit.color;
  ctx.beginPath();
  if (suit.shape === 'triangle') {
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.92, size * 0.78);
    ctx.lineTo(-size * 0.92, size * 0.78);
    ctx.closePath();
  } else if (suit.shape === 'circle') {
    ctx.arc(0, 0, size * 0.88, 0, Math.PI * 2);
  } else if (suit.shape === 'diamond') {
    ctx.moveTo(0, -size);
    ctx.lineTo(size * 0.72, 0);
    ctx.lineTo(0, size);
    ctx.lineTo(-size * 0.72, 0);
    ctx.closePath();
  } else {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size : size * 0.45;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

function seededRand(seed) {
  let s = (seed * 2654435761) >>> 0 || 7;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Procedural art window for a card face. The composition is seeded by
// base+modifier so every one of the 432 cards has its own picture,
// built from its suit's vocabulary: flames, waves, thorns, prisms.
export function drawCardArt(ctx, card, x, y, w, h, time) {
  const suit = SUITS[card.suit];
  const rand = seededRand(card.baseIndex * 31 + card.modIndex * 7 + 11);
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.clip();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, suit.deep);
  grad.addColorStop(1, '#160b06');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  if (card.suit === 'ember') {
    for (let i = 0; i < 7; i++) {
      const fx = x + (0.12 + rand() * 0.76) * w;
      const fh = h * (0.35 + rand() * 0.55);
      const sway = Math.sin(time * 3 + i * 1.7) * 4;
      drawFlame(ctx, fx + sway, y + h, w * 0.10 + rand() * w * 0.06, fh);
    }
    drawSuitShape(ctx, 'ember', x + w / 2, y + h * 0.34, h * 0.20, '#ffd23c');
  } else if (card.suit === 'tide') {
    for (let row = 0; row < 4; row++) {
      ctx.strokeStyle = row % 2 ? '#7fd4ea' : '#39b6d9';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.55 + row * 0.12;
      ctx.beginPath();
      for (let px = 0; px <= w; px += 6) {
        const py = y + h * (0.30 + row * 0.18)
          + Math.sin(px * 0.09 + row * 1.4 + time * 1.6) * 5;
        if (px === 0) ctx.moveTo(x + px, py);
        else ctx.lineTo(x + px, py);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    drawSuitShape(ctx, 'tide', x + w / 2, y + h * 0.26, h * 0.17, '#eaf9ff');
  } else if (card.suit === 'thorn') {
    ctx.strokeStyle = '#4d8f2f';
    ctx.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      const bx = x + (0.15 + rand() * 0.7) * w;
      ctx.beginPath();
      ctx.moveTo(bx, y + h);
      ctx.quadraticCurveTo(bx + (rand() - 0.5) * 40, y + h * 0.5, bx + (rand() - 0.5) * 60, y + h * (0.1 + rand() * 0.3));
      ctx.stroke();
      for (let t = 0; t < 4; t++) {
        const ty = y + h * (0.25 + t * 0.18);
        drawSuitShape(ctx, 'thorn', bx + (t % 2 ? 9 : -9), ty, 6, '#a8e063');
      }
    }
    drawSuitShape(ctx, 'thorn', x + w / 2, y + h * 0.30, h * 0.19, '#d9ffb8');
  } else {
    for (let i = 0; i < 9; i++) {
      const px = x + rand() * w;
      const py = y + rand() * h;
      const r = 8 + rand() * 26;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rand() * Math.PI);
      ctx.globalAlpha = 0.30 + rand() * 0.4;
      ctx.fillStyle = ['#c07df0', '#efdcff', '#8f4fd0', '#ffd23c'][i % 4];
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.6, r * 0.7);
      ctx.lineTo(-r * 0.6, r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    drawSuitShape(ctx, 'glass', x + w / 2, y + h * 0.32, h * 0.21, '#ffffff');
  }

  // Modifier tells: a gold rim for Gilded, cracks for Cracked, a wax
  // blob for Sealed — the variant reads before the name does.
  if (card.modId === 'gilded' || card.modId === 'bright') {
    ctx.strokeStyle = '#ffd23c';
    ctx.lineWidth = 4;
    roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 7);
    ctx.stroke();
  }
  if (card.modId === 'cracked' || card.modId === 'swift') {
    ctx.strokeStyle = 'rgba(10,6,4,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let cx = x + w * 0.3;
    let cy = y;
    ctx.moveTo(cx, cy);
    for (let i = 0; i < 5; i++) {
      cx += (rand() - 0.4) * 22;
      cy += h / 5;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  if (card.modId === 'sealed') {
    ctx.fillStyle = '#b03030';
    ctx.beginPath();
    ctx.arc(x + w - 16, y + 16, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e88a8a';
    ctx.beginPath();
    ctx.arc(x + w - 19, y + 13, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawFlame(ctx, x, baseY, w, h) {
  const layers = [
    ['#e63c2e', 1], ['#ff7a3c', 0.72], ['#ffb347', 0.46], ['#ffe9a8', 0.24],
  ];
  for (const [color, scale] of layers) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(x - w * scale, baseY);
    ctx.quadraticCurveTo(x - w * scale, baseY - h * scale * 0.55, x, baseY - h * scale);
    ctx.quadraticCurveTo(x + w * scale, baseY - h * scale * 0.55, x + w * scale, baseY);
    ctx.quadraticCurveTo(x, baseY - h * scale * 0.18, x - w * scale, baseY);
    ctx.fill();
    ctx.restore();
  }
}

// The card back: a ledger cover with a brass clasp and four suit pips.
export function drawCardBack(ctx, x, y, w, h, angle) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle || 0);
  ctx.translate(-w / 2, -h / 2);
  roundRect(ctx, 0, 0, w, h, 10);
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#4a2410');
  grad.addColorStop(0.5, '#2c1508');
  grad.addColorStop(1, '#1c0d05');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#c9973f';
  ctx.stroke();
  roundRect(ctx, 7, 7, w - 14, h - 14, 7);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(201,151,63,0.55)';
  ctx.stroke();
  const suits = ['ember', 'tide', 'thorn', 'glass'];
  suits.forEach((s, i) => {
    drawSuitShape(ctx, s, w * (0.30 + (i % 2) * 0.40), h * (0.34 + Math.floor(i / 2) * 0.30), w * 0.11);
  });
  ctx.fillStyle = '#c9973f';
  roundRect(ctx, w / 2 - 13, h / 2 - 8, 26, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#2c1508';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// A warden portrait: hooded auditor with a furnace glow, hue-shifted
// per warden, boss crowns and double flames for the double-markers.
export function drawWarden(ctx, warden, x, y, w, h, time, hurt) {
  const hue = warden.hue;
  ctx.save();
  roundRect(ctx, x, y, w, h, 14);
  ctx.clip();
  const bg = ctx.createRadialGradient(x + w / 2, y + h * 0.75, 10, x + w / 2, y + h / 2, w * 0.9);
  bg.addColorStop(0, `hsl(${hue} 65% 26%)`);
  bg.addColorStop(1, '#120806');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  const cx = x + w / 2;
  const bob = Math.sin(time * 1.4) * 3;
  const cy = y + h * 0.46 + bob + (hurt ? 6 : 0);

  // Cloak
  ctx.fillStyle = `hsl(${hue} 45% 16%)`;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.42, y + h);
  ctx.quadraticCurveTo(cx - w * 0.40, cy + h * 0.10, cx - w * 0.20, cy - h * 0.06);
  ctx.lineTo(cx + w * 0.20, cy - h * 0.06);
  ctx.quadraticCurveTo(cx + w * 0.40, cy + h * 0.10, cx + w * 0.42, y + h);
  ctx.closePath();
  ctx.fill();
  // Hood
  ctx.fillStyle = `hsl(${hue} 55% 22%)`;
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.27, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(cx + w * 0.24, cy + h * 0.22, cx, cy + h * 0.24);
  ctx.quadraticCurveTo(cx - w * 0.24, cy + h * 0.22, cx - w * 0.27, cy);
  ctx.fill();
  // Face shadow
  ctx.fillStyle = '#0d0503';
  ctx.beginPath();
  ctx.ellipse(cx, cy + h * 0.03, w * 0.165, h * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  // Eyes: two furnace slits, wider when hurt
  const eyeW = w * (hurt ? 0.055 : 0.042);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.ellipse(cx + side * w * 0.075, cy + h * 0.01, eyeW, h * 0.016, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Ledger book held open, pages glowing
  const bookY = y + h * 0.78 + bob * 0.5;
  ctx.fillStyle = '#f3e2bc';
  ctx.beginPath();
  ctx.moveTo(cx, bookY);
  ctx.quadraticCurveTo(cx - w * 0.30, bookY - h * 0.07, cx - w * 0.34, bookY + h * 0.02);
  ctx.lineTo(cx - w * 0.34, bookY + h * 0.16);
  ctx.quadraticCurveTo(cx - w * 0.16, bookY + h * 0.10, cx, bookY + h * 0.15);
  ctx.quadraticCurveTo(cx + w * 0.16, bookY + h * 0.10, cx + w * 0.34, bookY + h * 0.16);
  ctx.lineTo(cx + w * 0.34, bookY + h * 0.02);
  ctx.quadraticCurveTo(cx + w * 0.30, bookY - h * 0.07, cx, bookY);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,30,0.7)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.28, bookY + h * (0.045 + i * 0.04));
    ctx.lineTo(cx - w * 0.05, bookY + h * (0.03 + i * 0.04));
    ctx.moveTo(cx + w * 0.05, bookY + h * (0.03 + i * 0.04));
    ctx.lineTo(cx + w * 0.28, bookY + h * (0.045 + i * 0.04));
    ctx.stroke();
  }
  // Flames at the shoulders; bosses burn twice as tall
  const flameH = h * (warden.boss ? 0.34 : 0.22);
  drawFlame(ctx, x + w * 0.13, y + h * 0.98, w * 0.07, flameH * (0.9 + Math.sin(time * 5) * 0.08));
  drawFlame(ctx, x + w * 0.87, y + h * 0.98, w * 0.07, flameH * (0.9 + Math.cos(time * 4.4) * 0.08));
  if (warden.boss) {
    // Crown of quills
    ctx.fillStyle = '#ffd23c';
    for (let i = -2; i <= 2; i++) {
      const px = cx + i * w * 0.09;
      ctx.beginPath();
      ctx.moveTo(px - w * 0.035, cy - h * 0.20);
      ctx.lineTo(px, cy - h * (0.34 - Math.abs(i) * 0.035));
      ctx.lineTo(px + w * 0.035, cy - h * 0.20);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.save();
  roundRect(ctx, x, y, w, h, 14);
  ctx.lineWidth = 3;
  ctx.strokeStyle = warden.boss ? '#ffd23c' : 'rgba(201,151,63,0.8)';
  ctx.stroke();
  ctx.restore();
}

// The table: dark wood, a green-black felt oval, furnace glow at the
// edges, ruled ledger lines under the play area.
export function drawTable(ctx, width, height, time) {
  const wood = ctx.createLinearGradient(0, 0, 0, height);
  wood.addColorStop(0, '#241207');
  wood.addColorStop(0.5, '#180c05');
  wood.addColorStop(1, '#0f0703');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.strokeStyle = 'rgba(120,72,36,0.20)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const y = (height / 9) * i + Math.sin(i * 2.3) * 6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(width * 0.3, y + 10, width * 0.7, y - 10, width, y + 4);
    ctx.stroke();
  }
  ctx.restore();
  // Felt
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.52, width * 0.46, height * 0.44, 0, 0, Math.PI * 2);
  const felt = ctx.createRadialGradient(width / 2, height * 0.48, 60, width / 2, height * 0.52, width * 0.5);
  felt.addColorStop(0, '#274435');
  felt.addColorStop(0.75, '#182b20');
  felt.addColorStop(1, '#0e1a13');
  ctx.fillStyle = felt;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#5a3a1a';
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(201,151,63,0.5)';
  ctx.beginPath();
  ctx.ellipse(width / 2, height * 0.52, width * 0.445, height * 0.425, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  // Furnace glow breathing at the corners
  const glow = 0.10 + Math.sin(time * 1.8) * 0.025;
  for (const [gx, gy] of [[0, height], [width, height], [0, 0], [width, 0]]) {
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, width * 0.42);
    g.addColorStop(0, `rgba(255,110,40,${glow})`);
    g.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }
}

export function drawSealWax(ctx, x, y, r) {
  ctx.save();
  ctx.fillStyle = '#a52828';
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const rr = r * (0.86 + ((i * 37) % 10) / 55);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d94f4f';
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f7d9d9';
  ctx.font = `900 ${Math.round(r * 0.9)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S', x, y + 1);
  ctx.restore();
}

export function drawEnergyOrb(ctx, x, y, r, filled, time) {
  ctx.save();
  if (filled) {
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 12 + Math.sin(time * 4 + x) * 4;
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
    g.addColorStop(0, '#ffe9a8');
    g.addColorStop(0.6, '#ffb347');
    g.addColorStop(1, '#e63c2e');
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = 'rgba(60,40,26,0.9)';
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2;
  ctx.strokeStyle = filled ? '#ffd23c' : 'rgba(201,151,63,0.5)';
  ctx.stroke();
  ctx.restore();
}
