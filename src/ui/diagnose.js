// TEMPORARY (one version): what the page can measure of the screen, and a ruler counting up from the page's bottom,
// to find out how much of the page the Claude app hides on a phone. Remove once settled.
export function diagnose(sig) {
  if (!matchMedia('(max-width: 820px)').matches) return;
  const box = document.createElement('pre');
  box.id = 'diagnose';
  box.style.cssText = 'position:fixed;z-index:50;left:8px;top:78px;margin:0;padding:6px 8px;font:10px/1.35 ui-monospace,Menlo,monospace;color:#fff;background:rgba(0,0,0,0.78);border:1px solid #c9a24a;border-radius:6px;pointer-events:none;white-space:pre';
  const ruler = document.createElement('div');
  ruler.style.cssText = 'position:fixed;z-index:50;right:0;bottom:0;width:46px;height:80px;pointer-events:none';
  for (let y = 0; y <= 80; y += 2) {
    const t = document.createElement('div'), big = y % 10 === 0;
    t.style.cssText = `position:absolute;right:0;bottom:${y}px;height:1px;width:${big ? 20 : y % 2 === 0 && y % 4 === 0 ? 10 : 6}px;background:${big ? '#ff3b30' : '#ffd60a'}`;
    ruler.append(t);
    if (big && y) { const l = document.createElement('div'); l.textContent = y; l.style.cssText = `position:absolute;right:22px;bottom:${y - 5}px;font:bold 10px ui-monospace,Menlo,monospace;color:#ff3b30;text-shadow:0 0 2px #000,0 0 2px #000`; ruler.append(l); }
  }
  const probe = h => { const el = document.createElement('div'); el.style.cssText = `position:fixed;top:0;left:0;width:0;visibility:hidden;height:${h}`; document.body.append(el); return el; };
  const probes = Object.fromEntries(['100svh', '100lvh', '100dvh', '100vh', '-webkit-fill-available'].map(h => [h, probe(h)]));
  const safe = probe('0'); safe.style.cssText += ';padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
  document.body.append(box, ruler);
  const r = n => Math.round(n * 10) / 10;
  let framed; try { framed = window.top !== window; } catch { framed = 'yes (cross-origin)'; }
  // where a touch lands on the page and on the screen: the difference would be where the page starts on the screen
  let touch = 'touch the map once';
  const seen = (kind, e) => { touch = `${kind} client ${r(e.clientY)} screen ${r(e.screenY)} → top ${r(e.screenY - e.clientY)}`; show(); };
  window.addEventListener('touchstart', e => seen('touch', e.touches[0]), { capture: true, passive: true, signal: sig });
  let pointer = '';
  window.addEventListener('pointerdown', e => { pointer = `pointer client ${r(e.clientY)} screen ${r(e.screenY)} → top ${r(e.screenY - e.clientY)}`; show(); }, { capture: true, signal: sig });
  const show = () => {
    const vv = window.visualViewport, cs = getComputedStyle(safe);
    box.textContent = [
      `inner ${innerWidth}×${innerHeight}  outer ${outerWidth}×${outerHeight}`,
      `client ${document.documentElement.clientWidth}×${document.documentElement.clientHeight}`,
      `screen ${screen.width}×${screen.height}  avail ${screen.availWidth}×${screen.availHeight}`,
      `vv ${vv ? `${r(vv.width)}×${r(vv.height)} top ${r(vv.offsetTop)} scale ${r(vv.scale)}` : 'none'}`,
      ...Object.entries(probes).map(([k, el]) => `${k.padEnd(23)} ${el.offsetHeight}`),
      `safe top ${cs.paddingTop} bottom ${cs.paddingBottom}`,
      `dpr ${devicePixelRatio}  framed ${framed}  screenY ${window.screenY}`,
      `sheet ${getComputedStyle(document.documentElement).getPropertyValue('--sheet-h')}`,
      `standalone ${navigator.standalone}  display-mode ${['standalone', 'fullscreen', 'minimal-ui', 'browser'].find(m => matchMedia(`(display-mode: ${m})`).matches) ?? '?'}`,
      `ancestors ${location.ancestorOrigins ? [...location.ancestorOrigins].join(' ') || '-' : '?'}`,
      touch, pointer,
    ].join('\n');
  };
  show();
  const t = setInterval(show, 1000);
  sig.addEventListener('abort', () => { clearInterval(t); box.remove(); ruler.remove(); safe.remove(); Object.values(probes).forEach(e => e.remove()); });
}
