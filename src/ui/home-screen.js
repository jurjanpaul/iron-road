// An iPhone page saved to the Home Screen draws below the status bar, yet tells a frame inside it (such as the one the
// game runs in) that it starts at the screen's top: the frame's bottom then lies the status bar's height below the
// screen. Nothing inside a frame can measure the status bar, so it is known here per screen size (in points, portrait):
// the top safe area, the larger where phones of one size differ.
const TOP = {
  '320×568': 20, '375×667': 20, '414×736': 20, // a home button
  '375×812': 50, // X, XS, 11 Pro 44; 12 and 13 mini 50
  '414×896': 48, // XR, 11 48; XS Max, 11 Pro Max 44
  '390×844': 47, '428×926': 47,
  '393×852': 59, '430×932': 59,
  '402×874': 62, '440×956': 62,
};
const LARGEST = Math.max(...Object.values(TOP));

export function homeScreenCut({ framed, standalone, width, height, portrait }) {
  if (!framed || !standalone || !portrait) return 0;
  const w = Math.min(width, height), h = Math.max(width, height);
  return TOP[`${w}×${h}`] ?? (h / w < 2 ? 20 : LARGEST); // (unknown: a phone shaped like those with a home button, or not)
}

// the same, asked of the browser
export function homeScreenCutHere() {
  let framed;
  try { framed = window.top !== window; } catch { framed = true; }
  return homeScreenCut({
    framed,
    standalone: navigator.standalone === true, // (iPhone and iPad only)
    width: screen.width, height: screen.height,
    portrait: window.innerHeight > window.innerWidth,
  });
}
