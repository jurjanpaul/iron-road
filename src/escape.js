// Text put into HTML, so that nothing in it (a name the player typed, say) is taken for HTML.
export const esc = text => String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
