// Keep every card in the model, search index and minimap. On large boards
// only mount the editors around the visible part of the canvas.
export const largeBoard = 48;
export function boardWindow(pan, scale, size) {
  const pad = 144;
  return {
    left: (-pan.x - pad) / scale,
    top: (-pan.y - pad) / scale,
    right: (size.w - pan.x + pad) / scale,
    bottom: (size.h - pan.y + pad) / scale,
  };
}
export function inWindow(area, x, y, width, height) {
  return x <= area.right && y <= area.bottom && x + width >= area.left && y + height >= area.top;
}
export function dragPositions(origins, dx, dy) {
  const end = new Map();
  const clamp = (n) => Math.max(-100000, Math.min(100000, Math.round(n)));
  for (const [id, p] of Object.entries(origins)) end.set(id, { x: clamp(p.x + dx), y: clamp(p.y + dy) });
  return end;
}

// During a drag, a teammate may have deleted or moved one of these cards.
// Refuse a stale gesture in full. Otherwise preserve concurrent text, links
// and fields on every card and submit the drag as a single reversible edit.
export function placeCards(plan, board, origins, end) {
  const page = plan.boards.find((b) => b.id === board);
  if (!page) return;
  const current = new Map(page.cards.map((c) => [c.id, c]));
  let changed = false;
  for (const [id, target] of end) {
    const original = origins[id];
    const card = current.get(id);
    if (!card || !original || card.x !== original.x || card.y !== original.y) return;
    if (card.x !== target.x || card.y !== target.y) changed = true;
  }
  if (!changed) return plan;
  const cards = page.cards.map((card) => (end.has(card.id) ? { ...card, ...end.get(card.id) } : card));
  return { ...plan, boards: plan.boards.map((b) => (b === page ? { ...b, cards } : b)) };
}
