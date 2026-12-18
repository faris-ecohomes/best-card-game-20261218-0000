// fx.js — particles, floating text, screen shake and card-flight
// ghosts. Pure presentation: nothing here can change a game outcome,
// and shot mode seeds it deterministically so screenshots are stable.

export function makeFx() {
  return {
    particles: [],
    floaters: [],
    ghosts: [],
    shake: 0,
    flash: 0,
    flashColor: '#ffffff',
    time: 0,
  };
}

export function burst(fx, x, y, color, count, speed, life, size) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * (speed || 160);
    fx.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 40,
      life: (life || 0.7) * (0.5 + Math.random() * 0.8),
      age: 0,
      size: (size || 4) * (0.5 + Math.random()),
      color,
      gravity: 260,
    });
  }
}

export function embers(fx, x, y, count) {
  for (let i = 0; i < count; i++) {
    fx.particles.push({
      x: x + (Math.random() - 0.5) * 90,
      y: y + (Math.random() - 0.5) * 30,
      vx: (Math.random() - 0.5) * 30,
      vy: -60 - Math.random() * 90,
      life: 0.6 + Math.random() * 0.9,
      age: Math.random() * 0.4,
      size: 2 + Math.random() * 4,
      color: ['#ffb347', '#ff7a3c', '#ffd23c', '#e63c2e'][i % 4],
      gravity: -60,
    });
  }
}

export function floater(fx, x, y, text, color, big) {
  fx.floaters.push({
    x, y, text, color: color || '#ffffff',
    age: 0, life: big ? 1.5 : 1.05, big: !!big,
  });
}

export function ghostCard(fx, from, to, suitColor) {
  fx.ghosts.push({
    x0: from.x, y0: from.y, x1: to.x, y1: to.y,
    age: 0, life: 0.38, color: suitColor,
  });
}

export function shake(fx, amount) {
  fx.shake = Math.max(fx.shake, amount);
}

export function flash(fx, color, strength) {
  fx.flashColor = color;
  fx.flash = Math.max(fx.flash, strength || 0.25);
}

export function updateFx(fx, dt) {
  fx.time += dt;
  for (const p of fx.particles) {
    p.age += dt;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  fx.particles = fx.particles.filter((p) => p.age < p.life);
  for (const f of fx.floaters) {
    f.age += dt;
    f.y -= 42 * dt;
  }
  fx.floaters = fx.floaters.filter((f) => f.age < f.life);
  for (const g of fx.ghosts) g.age += dt;
  fx.ghosts = fx.ghosts.filter((g) => g.age < g.life);
  fx.shake = Math.max(0, fx.shake - dt * 26);
  fx.flash = Math.max(0, fx.flash - dt * 1.6);
}

export function drawFx(ctx, fx, width, height) {
  for (const g of fx.ghosts) {
    const t = g.age / g.life;
    const e = 1 - (1 - t) * (1 - t);
    const x = g.x0 + (g.x1 - g.x0) * e;
    const y = g.y0 + (g.y1 - g.y0) * e - Math.sin(t * Math.PI) * 70;
    ctx.save();
    ctx.globalAlpha = 0.85 * (1 - t * 0.4);
    ctx.translate(x, y);
    ctx.rotate((t - 0.5) * 0.5);
    roundRect(ctx, -42, -60, 84, 120, 10);
    ctx.fillStyle = '#f7ecd4';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = g.color;
    ctx.stroke();
    ctx.restore();
  }
  for (const p of fx.particles) {
    const t = 1 - p.age / p.life;
    ctx.save();
    ctx.globalAlpha = Math.max(0, t);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * t + 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const f of fx.floaters) {
    const t = f.age / f.life;
    ctx.save();
    ctx.globalAlpha = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
    ctx.font = `900 ${f.big ? 40 : 26}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(20,8,4,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
  if (fx.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.5, fx.flash);
    ctx.fillStyle = fx.flashColor;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

// Ambient drifting ash for the table background. Seeded positions so a
// screenshot always shows the same pleasant density of motes.
export function ambientAsh(ctx, time, width, height) {
  ctx.save();
  for (let i = 0; i < 70; i++) {
    const seed = i * 137.5;
    const x = ((seed * 7.3) % width + Math.sin(time * 0.4 + i) * 14 + width) % width;
    const y = ((seed * 3.1 + time * (9 + (i % 5) * 3)) % height + height) % height;
    const r = 1 + (i % 3);
    ctx.globalAlpha = 0.10 + (i % 4) * 0.05;
    ctx.fillStyle = i % 6 === 0 ? '#ffb347' : '#e8dcc4';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
