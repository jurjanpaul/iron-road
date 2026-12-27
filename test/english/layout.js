// Runs in the page: the texts that do not fit where they stand, now: cut off (an ellipsis, a hidden overflow), sticking
// out of their button, cell, dialog or panel, or beyond the screen; a table wider than its page; and a table's headings that a phone shows in its cells
// (data-label) wider than the cell. Not the name in focus, which is meant to end in …, nor what is being dragged. (Self-contained: it is sent to the page as text.)
export function misfits(selector) {
  const out = new Set(), HOLDERS = 'button, td, th, .chip, .imp, .pick-pop, .sheet, #side, .clock, #over-banner, #stop-press, #help';
  for (const root of document.querySelectorAll(selector)) {
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      const element = node.parentElement, words = node.nodeValue.replace(/\s+/g, ' ').trim();
      if (!words || element.closest('svg, option, select, script, style, [hidden], #focus b, .release, .wagon-drag') || !element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter(rect => rect.width);
      if (!rects.length) continue;
      const left = Math.min(...rects.map(rect => rect.left)), right = Math.max(...rects.map(rect => rect.right)), say = why => out.add(`${why}: ${words.slice(0, 70)}`);
      if (right > innerWidth + 1 || left < -1) say('off the screen');
      const holder = element.closest(HOLDERS)?.getBoundingClientRect();
      if (holder && (right > holder.right + 1.5 || left < holder.left - 1.5)) say(`out of its ${element.closest(HOLDERS).tagName.toLowerCase()}`);
      for (let at = element; at && at !== document.body; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (style.overflowX !== 'visible' && at.scrollWidth > at.clientWidth + 1 && right > at.getBoundingClientRect().right + 1) { say('cut off'); break; }
        if (style.position === 'fixed') break;
      }
    }
    for (const table of root.querySelectorAll('table')) {
      const page = table.parentElement.getBoundingClientRect(), style = getComputedStyle(table.parentElement);
      if (table.checkVisibility() && table.getBoundingClientRect().right > page.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth) + 1) out.add(`wider than its page: the table with ${table.textContent.replace(/\s+/g, ' ').trim().slice(0, 40)}`);
    }
    for (const cell of root.querySelectorAll('td[data-label]')) {
      const style = getComputedStyle(cell, '::before');
      if (style.content === 'none' || !cell.checkVisibility()) continue;
      const copy = document.createElement('span'); copy.textContent = cell.dataset.label;
      copy.style.cssText = `position:absolute;white-space:nowrap;font:${style.font};letter-spacing:${style.letterSpacing};text-transform:${style.textTransform}`;
      document.body.append(copy);
      if (copy.offsetWidth > cell.clientWidth + 1) out.add(`wider than its cell: ${cell.dataset.label}`);
      copy.remove();
    }
  }
  return [...out];
}
