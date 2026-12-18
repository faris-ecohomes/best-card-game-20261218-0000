// input.js — mouse and keyboard. Hit-testing uses the rects render.js
// registered last frame (buttons, hand cards), so what you see is
// exactly what you can click. All decisions go through main.js actions.

import { VIEW_H, VIEW_W } from './render.js';

export function attachInput(canvas, ui, actions) {
  function toView(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function hitButton(x, y) {
    for (let i = ui.buttons.length - 1; i >= 0; i--) {
      const b = ui.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  }

  function hitCard(x, y) {
    for (let i = ui.cardRects.length - 1; i >= 0; i--) {
      const c = ui.cardRects[i];
      if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return c;
    }
    return null;
  }

  canvas.addEventListener('mousemove', (event) => {
    const { x, y } = toView(event);
    ui.mouseX = x;
    ui.mouseY = y;
    const card = hitCard(x, y);
    const nextHover = card ? card.uid : null;
    if (nextHover !== ui.hoverUid) {
      ui.hoverUid = nextHover;
      if (nextHover) actions.onHoverCard(nextHover);
    }
    const btn = hitButton(x, y);
    ui.hoverButton = btn ? btn.id : null;
    canvas.style.cursor = (card || btn) ? 'pointer' : 'default';
  });

  canvas.addEventListener('mouseleave', () => {
    ui.hoverUid = null;
    ui.hoverButton = null;
  });

  canvas.addEventListener('click', (event) => {
    const { x, y } = toView(event);
    actions.onGesture();
    const card = hitCard(x, y);
    if (card) {
      actions.onCard(card.uid);
      return;
    }
    const btn = hitButton(x, y);
    if (btn) actions.onButton(btn.id);
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
    actions.onGesture();
    actions.onKey(key, event);
  });
}

// Hotkey map, documented on the title screen and the duel side panel:
// 1-7 play hand cards, S seal, F feed mode, A ash to energy, E/Space
// end turn, C codex, M mute, Enter start/again, Esc close/cancel.
export const HOTKEYS = {
  seal: ['s'],
  feed: ['f'],
  ash: ['a'],
  end: ['e', ' '],
  codex: ['c'],
  mute: ['m'],
  confirm: ['enter'],
  cancel: ['escape'],
};
