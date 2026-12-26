// Runs in the page: what a player can read there now, line by line, as shown (a word in bold does not break its
// line), and what the pointer or a screen reader tells: titles, labels, a field's hint, what is in it.
// Of the elements `selector` finds (or the whole page), but not those `without` finds.
// (Self-contained: it is sent to the page as text.)
export function readScreen({ selector, without }) {
  const out = [], INLINE = /^(inline|contents)$/;
  const roots = document.querySelectorAll(selector ?? 'body');
  if (!roots.length) return [`(no ${selector})`];
  let line = '';
  const flush = () => { const text = line.replace(/\s+/g, ' ').trim(); if (text) out.push(text); line = ''; };
  const tell = (kind, text) => { if (text?.trim()) out.push(`[${kind}] ${text.replace(/\s+/g, ' ').trim()}`); };
  const seen = element => element.tagName === 'OPTION' || element.checkVisibility({ visibilityProperty: true });
  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) { line += node.nodeValue; return; }
    if (node.nodeType !== Node.ELEMENT_NODE || /^(STYLE|SCRIPT|DEFS)$/i.test(node.tagName) || !seen(node) || (without && node.matches(without))) return;
    const block = !INLINE.test(getComputedStyle(node).display) || /^(text|option|td|th)$/i.test(node.tagName);
    if (block) flush();
    for (const kind of ['title', 'aria-label', 'placeholder', 'alt', 'data-label']) if (node.hasAttribute(kind)) { flush(); tell(kind, node.getAttribute(kind)); }
    if (/^INPUT$/.test(node.tagName) && !/radio|checkbox|file/.test(node.type)) tell('value', node.value);
    if (node.disabled && node.tagName === 'BUTTON') line += '(off) ';
    for (const child of node.childNodes) walk(child);
    if (block) flush();
  }
  for (const root of roots) { walk(root); flush(); }
  return out;
}
