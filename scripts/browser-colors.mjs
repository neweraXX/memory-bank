// Executed in the page: Canvas resolves the browser's actual CSS colour space
// (including OKLCH) to displayed sRGB. Parsing OKLCH as rgb would be incorrect.
export function browserColorAudit({ controls = true, focus = false } = {}) {
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  ctx.canvas.width = ctx.canvas.height = 1;
  const cache = new Map();
  const rgba = css => {
    if (!cache.has(css)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const bytes = [...ctx.getImageData(0, 0, 1, 1).data];
      cache.set(css, [...bytes.slice(0, 3), bytes[3] / 255]);
    }
    return cache.get(css);
  };
  const composite = (fg, bg) => fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3]));
  const backdrop = el => {
    if (!el) return [255, 255, 255];
    const fg = rgba(getComputedStyle(el).backgroundColor);
    return composite(fg, fg[3] < 1 ? backdrop(el.parentElement) : [0, 0, 0]);
  };
  const lum = rgb => rgb.slice(0, 3).map(n => { const s = n / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; }).reduce((s, n, i) => s + n * [.2126, .7152, .0722][i], 0);
  const contrast = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
  const text = [], components = [];
  const label = el => `${el.tagName.toLowerCase()}.${typeof el.className === "string" ? el.className : "svg"}: ${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 70)}`;
  const visible = el => el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) && !el.closest(".sr-only,:disabled,script,style");
  const add = (list, el, role, fg, bg, threshold) => {
    const ratio = contrast(fg, bg);
    list.push({ element: label(el), role, foreground: fg, background: bg, ratio: +ratio.toFixed(3), pass: ratio >= threshold });
  };
  for (const el of document.querySelectorAll("body *")) {
    if (!visible(el)) continue;
    const style = getComputedStyle(el), bg = backdrop(el);
    const ownText = [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
    if (ownText || el.matches("input,textarea,select")) {
      const color = rgba(style.color);
      add(text, el, "text", composite(color, bg), bg, 4.5);
      if (el.matches("input,textarea") && el.getAttribute("placeholder")) {
        add(text, el, "placeholder", composite(rgba(getComputedStyle(el, "::placeholder").color), bg), bg, 4.5);
      }
    }
    for (const pseudo of ["::before", "::after"]) {
      const p = getComputedStyle(el, pseudo);
      if (p.content && !["none", "normal", '""'].includes(p.content)) {
        add(text, el, pseudo, composite(rgba(p.color), bg), bg, 4.5);
      }
    }
    if (!controls) continue;
    if (el.matches("textarea,input,select,.chip")) add(components, el, "control border", rgba(style.borderTopColor), bg, 3);
    if (el.matches(".chart-bar")) add(components, el, "chart fill / track", rgba(style.backgroundColor), backdrop(el.parentElement), 3);
    if (el.matches(".selected-dot")) add(components, el, "state marker", rgba(style.backgroundColor), backdrop(el.parentElement), 3);
    if (el.matches(".btn:not(:disabled)")) add(components, el, "primary action", rgba(style.backgroundColor), backdrop(el.parentElement), 3);
  }
  if (focus) {
    const active = document.activeElement;
    for (const el of document.querySelectorAll("a,button:not(:disabled),input,textarea,select,summary")) {
      if (!visible(el)) continue;
      el.focus({ preventScroll: true });
      const s = getComputedStyle(el);
      if (s.outlineStyle !== "none" && parseFloat(s.outlineWidth)) add(components, el, "focus ring", rgba(s.outlineColor), backdrop(el.parentElement), 3);
    }
    active?.focus({ preventScroll: true });
  }
  return {
    text, components, minimumText: Math.min(...text.map(p => p.ratio)),
    minimumComponent: Math.min(...components.map(p => p.ratio)),
    failures: [...text, ...components].filter(p => !p.pass),
  };
}
