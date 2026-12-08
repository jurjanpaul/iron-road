// A house (or shed, or mill building) from above: a roof of two halves, the lit one up or left, with its shadow; and
// the roof colours of the towns.
export const ROOFS = ['#a4472f', '#8c3b2e', '#6e4a3c', '#5b6470', '#9a5a36'];

export function house(ctx, x, y, hw, hh, roof, horizontal) {
  ctx.fillStyle = 'rgba(30,25,15,0.35)';
  ctx.fillRect(x - hw / 2 + 2, y - hh / 2 + 2, hw, hh);
  ctx.fillStyle = roof;
  ctx.fillRect(x - hw / 2, y - hh / 2, hw, hh);
  ctx.fillStyle = 'rgba(255,240,220,0.22)';
  if (horizontal) ctx.fillRect(x - hw / 2, y - hh / 2, hw, hh / 2);
  else ctx.fillRect(x - hw / 2, y - hh / 2, hw / 2, hh);
  ctx.strokeStyle = 'rgba(40,20,10,0.5)'; ctx.lineWidth = 0.6;
  ctx.beginPath();
  if (horizontal) { ctx.moveTo(x - hw / 2, y); ctx.lineTo(x + hw / 2, y); } else { ctx.moveTo(x, y - hh / 2); ctx.lineTo(x, y + hh / 2); }
  ctx.stroke();
}
