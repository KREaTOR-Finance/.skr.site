// Canvas needs the real family names that next/font generated. Reads them from the CSS variables
// set in app/layout.tsx. Syne 800 is for headlines only, Outfit for text, JetBrains Mono for numbers.
function family(variable, fallback) {
  if (typeof document === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return raw || fallback;
}

export function canvasFonts() {
  return {
    display: family("--font-syne", "Syne, sans-serif"),
    sans: family("--font-outfit", "Outfit, system-ui, sans-serif"),
    mono: family("--font-jbmono", '"JetBrains Mono", ui-monospace, monospace'),
  };
}

export function loadCanvasFonts(specs) {
  const f = canvasFonts();
  const tag = { display: f.display, sans: f.sans, mono: f.mono };
  return Promise.all(specs.map(([weight, size, kind]) => document.fonts.load(`${weight} ${size}px ${tag[kind]}`))).catch(() => {});
}
