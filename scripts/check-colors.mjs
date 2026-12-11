import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const publicTokens = "canvas surface surface-subtle surface-strong on-strong on-strong-muted text text-secondary text-muted border border-strong brand brand-hover on-brand brand-subtle link focus chart-current chart-actual chart-planned chart-track danger danger-subtle warning warning-subtle success success-subtle ai ai-subtle evidence evidence-subtle reaction-start reaction-end".split(" ");

// Transparent/none and currentColor express absence/inheritance, not palette
// choices. All absolute colours (including named CSS colours) are forbidden.
const named = "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen";
const absolute = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|device-cmyk)\s*\(\s*(?=[\d.+-])|\bcolor\s*\(\s*(?:srgb|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz)/gi;
const colourProperty = "color|background(?:Color|Image)?|background-(?:color|image)|fill|stroke|border(?:Color|TopColor|RightColor|BottomColor|LeftColor)?|border-(?:(?:top|right|bottom|left)(?:-color)?|color)|outline(?:Color)?|outline-color|(?:box|text)-shadow|boxShadow|textShadow|(?:stop|flood|lighting)-color|(?:stop|flood|lighting)Color|caret-color|caretColor|accent-color|accentColor|text-decoration-color|textDecorationColor";
const namedValue = new RegExp(`(?:\\b(?:${colourProperty})\\b\\s*[:=]\\s*["'\x60]?[^;{}\\n]*?)(?<![\\w-])(?:${named.split(" ").join("|")})(?![\\w-])`, "gi");

export function findHardcodedColors(source) {
  // Ignore comments so colour names in explanations do not trip the guard.
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "));
  return [...clean.matchAll(absolute), ...clean.matchAll(namedValue)].map(m => ({
    line: clean.slice(0, m.index).split("\n").length, value: m[0],
  }));
}

export function checkColors(root = ".") {
  const errors = [];
  function scan(folder) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (["node_modules", ".next", ".git", ".drun", ".v0ref", "shots", "data", "tests"].includes(entry.name)) continue;
      const path = `${folder}/${entry.name}`;
      if (entry.isDirectory()) { scan(path); continue; }
      if (!/\.(css|scss|sass|less|[cm]?[jt]sx?|svg|html)$/.test(path) || path.endsWith("/check-colors.mjs")) continue;
      let source = readFileSync(path, "utf8");
      if (path === `${root}/app/globals.css`) {
        const tokenRegion = source.match(/\/\* theme-tokens:start \*\/([\s\S]*?)\/\* theme-tokens:end \*\//);
        if (!tokenRegion) errors.push(`${path}: missing colour contract`);
        else {
          const blocks = [...tokenRegion[1].matchAll(/([^{}]+)\{([^{}]+)\}/g)];
          for (const theme of ["ink"]) {
            const block = blocks.find(m => m[1].trim() === ":root");
            if (!block) { errors.push(`${path}: missing Ink tokens`); continue; }
            const names = [...block[2].matchAll(/--([\w-]+)\s*:/g)].map(m => m[1]);
            const roles = names.filter(n => !n.startsWith("legacy-"));
            if (roles.length !== 33 || publicTokens.some(t => !roles.includes(t))) errors.push(`${theme}: requires exactly 33 public roles`);
            if (names.length !== 33) errors.push(`${theme}: private colours forbidden`);
            if (block[2].split(";").some(s => s.trim() && !/^\s*(?:--[\w-]+|color-scheme)\s*:/.test(s))) errors.push(`${theme}: non-token rule inside token block`);
          }
          if (blocks.length !== 1) errors.push(`${path}: expected the single Ink palette`);
          source = source.replace(tokenRegion[0], m => m.replace(/[^\n]/g, " "));
        }
      }
      for (const match of findHardcodedColors(source)) errors.push(`${path}:${match.line}: ${match.value}`);
    }
  }
  scan(root);
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = checkColors();
  if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; }
  else console.log("Colour contract passed: Ink, 33 roles; no absolute colours outside token block.");
}
