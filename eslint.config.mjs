// ESLint, only for names: one that is used but is nowhere defined or imported (a mistake that shows itself only when that
// line runs), and one that is defined or imported but never used. No rules of style. Run by test/tidy.test.js, or: npx eslint
//
// What a browser (or Node) gives by itself is listed here by name, rather than allowed all at once: a browser has a `name`,
// an `event`, a `status` and a `Text` of its own, for which one of ours forgotten would pass. Something new is added here.
const names = list => Object.fromEntries(list.trim().split(/\s+/).map(name => [name, 'readonly']));

const BOTH = names('console performance setTimeout clearTimeout structuredClone atob btoa URL URLSearchParams AbortController Blob Response TextEncoder TextDecoder CompressionStream DecompressionStream');
const BROWSER = names(`window document location history navigator screen localStorage innerWidth innerHeight devicePixelRatio matchMedia getComputedStyle
  addEventListener removeEventListener requestAnimationFrame ResizeObserver HTMLCanvasElement NodeFilter`);
const NODE = names('process Buffer');
// (the browser tests and the screenshot scripts run some of their code in the page)
const IN_PAGE = names('Event ErrorEvent EventTarget Storage Navigator Node Image OffscreenCanvas createImageBitmap MutationObserver PointerEvent HTMLScriptElement fetch');

export default [
  { ignores: ['dist/', 'dist-standalone/', 'node_modules/'] },
  { rules: { 'no-undef': 'error', 'no-unused-vars': ['error', { ignoreRestSiblings: true }] } }, // (const { left, out, ...rest }: to leave some out)
  { files: ['src/**/*.js'], languageOptions: { globals: { ...BOTH, ...BROWSER, __BUILD__: 'readonly' } } }, // (__BUILD__: build.mjs)
  { files: ['test/**/*.{js,mjs}', 'scripts/**/*.{js,mjs}', '*.mjs'], languageOptions: { globals: { ...BOTH, ...BROWSER, ...NODE, ...IN_PAGE } } },
];
