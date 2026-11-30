/** 2D canvas fallback for the tile scene: same items, same screen positions. */
export function createTileScene2D({ canvas, background = '#f0c79a' }) {
  const ctx = canvas.getContext('2d');
  let W = 1, H = 1, DPR = 1;
  let items = [];

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function setItems(list) { items = list; }
  function setSize(w, h, dpr) {
    W = w; H = h; DPR = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, W, H);
    for (const it of items) {
      if (it.visible === false) continue;
      const lift = it.lift || 0;
      const w = it.w * (it.sx ?? 1);
      const h = it.h * (it.sy ?? 1);
      const x = it.x - w / 2;
      const y = it.y - lift - h / 2;
      if (it.shadow !== false && it.kind !== 'ramp') {
        ctx.fillStyle = 'rgba(60,30,15,0.18)';
        ctx.beginPath();
        ctx.ellipse(it.x + 6, it.y + h * 0.42 + 6, w * 0.55, h * 0.14 + 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = it.color;
      if (it.kind === 'token') {
        ctx.beginPath();
        ctx.arc(it.x, it.y - lift, w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (it.kind === 'tray') {
        const wall = Math.max(8, Math.min(w, h) * 0.09);
        rr(x, y, w, h, Math.min(w, h) * 0.18);
        ctx.fill();
        ctx.fillStyle = 'rgba(20,18,16,0.10)';
        rr(x + wall, y + wall, w - wall * 2, h - wall * 2, Math.min(w, h) * 0.12);
        ctx.fill();
      } else {
        rr(x, y, w, h, Math.min(w, h) * 0.2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        rr(x + 4, y + 4, w - 8, h * 0.35, Math.min(w, h) * 0.16);
        ctx.fill();
      }
    }
  }
  return { setItems, setSize, render, info: () => ({ calls: 0, triangles: 0 }), kind: '2d' };
}
