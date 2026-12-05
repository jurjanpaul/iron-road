// How the game is bundled (esbuild): shared by the build and by the list of licences, which reads what went in.
export const BUNDLE = {
  entryPoints: ['src/main.js'], bundle: true, format: 'esm', write: false,
  outdir: 'dist', target: 'es2022', loader: { '.woff2': 'dataurl', '.woff': 'empty' }, logLevel: 'warning',
  alias: { 'tiny-lru': './src/lru.js' }, // (PixiJS's text-measurement cache: our own, see src/lru.js)
};
