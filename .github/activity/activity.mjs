// Zero-dependency generator for "What's cooking" (The Pot) in the README (GitHub Actions + local).
// Usage:
//   GH_STATS_TOKEN=... GITHUB_REPOSITORY_OWNER=... node activity.mjs --out <dir>
//   node activity.mjs --input <fixture.json> --out <dir>   (for local state/streak testing)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GLYPHS_PATH = path.join(__dirname, 'activity-glyphs.json');
const GLYPHS = JSON.parse(fs.readFileSync(GLYPHS_PATH, 'utf8'));

const THEMES = {
  dark: {
    orange: '#f97316',
    flameInner: '#fed7aa',
    ink: '#f0f6fc',
    muted: '#9198a1',
  },
  light: {
    orange: '#ea580c',
    flameInner: '#fed7aa',
    ink: '#1f2328',
    muted: '#656d76',
  },
};

const LAYOUTS = {
  desktop: {
    w: 846,
    h: 356,
    cx: 423,
    strokeW: 2.8,
    stoveY: 252,
    scale: 1.0,
    captionY: 336,
    captionNumSize: 18,
    captionTextSize: 15.5,
  },
  mobile: {
    w: 380,
    h: 314,
    cx: 190,
    strokeW: 2.15,
    stoveY: 218,
    scale: 0.87,
    captionY: 294,
    captionNumSize: 17.5,
    captionTextSize: 15.8, // 15.8 * (340/380) = 14.14px displayed at 340px (>= 14px!)
  },
};

const fmt = (n) => {
  const s = Number(n).toFixed(2);
  return s.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
};

function parseArgs(argv) {
  let outDir = null;
  let inputFile = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) outDir = path.resolve(argv[++i]);
    else if (argv[i] === '--input' && argv[i + 1]) inputFile = path.resolve(argv[++i]);
  }
  if (!outDir) {
    throw new Error('Missing required --out <dir> argument.');
  }
  return { outDir, inputFile };
}

function measureText(table, text, fontSize, tracking = 0) {
  const scale = fontSize / table.units;
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const g = table.glyphs[ch];
    if (!g) throw new Error(`Missing glyph in table for ${JSON.stringify(ch)}`);
    w += g.adv * scale;
    if (i < text.length - 1) {
      w += (table.kerning[ch + text[i + 1]] ?? 0) * scale + tracking;
    }
  }
  return w;
}

function renderTextPaths(table, text, x, baselineY, fontSize, fill, tracking = 0) {
  const scale = fontSize / table.units;
  let cursor = x;
  const parts = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const g = table.glyphs[ch];
    if (!g) throw new Error(`Missing glyph in table for ${JSON.stringify(ch)}`);
    if (g.d) {
      parts.push(`<path transform="translate(${fmt(cursor)} ${fmt(baselineY)}) scale(${scale.toFixed(5)})" d="${g.d}"/>`);
    }
    cursor += g.adv * scale;
    if (i < text.length - 1) {
      cursor += (table.kerning[ch + text[i + 1]] ?? 0) * scale + tracking;
    }
  }
  return `<g fill="${fill}">${parts.join('')}</g>`;
}

function formatInt(n) {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

// ---------------------------------------------------------------------------
// Heat state derivation from last 7 days vs average week of past year
// ---------------------------------------------------------------------------
function resolveHeat(data) {
  if (data.heat && ['pilot', 'simmer', 'cooking', 'boiling', 'boiling-over'].includes(data.heat)) {
    return data.heat;
  }
  const last7 = Math.max(0, data.last7Days ?? 0);
  const avgWeek = Math.max(0, data.avgWeek ?? 0);
  if (last7 === 0) return 'pilot';
  if (avgWeek === 0) return 'boiling-over';
  const ratio = last7 / avgWeek;
  if (ratio < 0.75) return 'simmer';
  if (ratio < 1.35) return 'cooking';
  if (ratio < 2.2) return 'boiling';
  return 'boiling-over';
}

// ---------------------------------------------------------------------------
// Hand-shaped asymmetrical flame tongues (each tongue rises UP toward pot base)
// Coordinates relative to (cx, stoveY), scaled by cfg.scale:
// baseY = +48..+44 (below pot bottom), tipY = +1..-7 (licking the rounded bottom!)
// ---------------------------------------------------------------------------
function buildFlamePath(xCenter, baseY, halfW, height, leanTip, bellyShift = 0, s = 1, cx = 0, stoveY = 0) {
  const X = (v) => fmt(cx + v * s);
  const Y = (v) => fmt(stoveY + v * s);
  // Hand-drawn flame tongue with a soft rounded gas-burner bowl at bottom (NO flat
  // shark-tooth corners!), swelling warmly mid-height into an organic S-wave crest.
  const bBotY = baseY;
  const swellY = baseY - height * 0.34;
  const tipX = xCenter + leanTip;
  const tipY = baseY - height;
  const lxMax = xCenter - halfW + bellyShift * 0.6;
  const rxMax = xCenter + halfW + bellyShift * 0.6;
  return [
    `M${X(xCenter)} ${Y(bBotY)}`,
    // Rounded bottom-left bowl swelling smoothly up left flank
    `C${X(xCenter - halfW * 0.82)} ${Y(bBotY)} ${X(lxMax - halfW * 0.14)} ${Y(swellY + height * 0.14)} ${X(lxMax)} ${Y(swellY)}`,
    // Left flank curling gracefully in an S-flick to the tip
    `C${X(lxMax + halfW * 0.16)} ${Y(baseY - height * 0.66)} ${X(tipX - halfW * 0.32 - leanTip * 0.18)} ${Y(baseY - height * 0.80)} ${X(tipX)} ${Y(tipY)}`,
    // Right flank descending softly back down to the rounded right bowl
    `C${X(tipX + halfW * 0.28 + leanTip * 0.12)} ${Y(baseY - height * 0.78)} ${X(rxMax - halfW * 0.08)} ${Y(baseY - height * 0.64)} ${X(rxMax)} ${Y(swellY + height * 0.04)}`,
    `C${X(rxMax + halfW * 0.12)} ${Y(swellY + height * 0.18)} ${X(xCenter + halfW * 0.82)} ${Y(bBotY)} ${X(xCenter)} ${Y(bBotY)}`,
    'Z',
  ].join('');
}

function buildFlames(heat, cfg, theme) {
  const s = cfg.scale;
  const cx = cfg.cx;
  const stoveY = cfg.stoveY;
  // Every flame tip stops cleanly at stoveY + 3..6 (hugging BELOW the pot base — never piercing it!)
  const specsByHeat = {
    pilot: [
      { x: 0, base: 23, hw: 7.5, h: 17, lean: 1.4, belly: -0.4, dur: 1.9, delay: 0.0 },
    ],
    simmer: [
      { x: -34, base: 31, hw: 10.5, h: 24, lean: -2.2, belly: 0.8,  dur: 1.75, delay: 0.2 },
      { x: 0,   base: 33, hw: 12.5, h: 28, lean: 2.0,  belly: -1.0, dur: 1.55, delay: 0.0 },
      { x: 34,  base: 31, hw: 10.5, h: 23, lean: 2.6,  belly: 0.8,  dur: 1.85, delay: 0.45 },
    ],
    cooking: [
      { x: -64, base: 37, hw: 12.5, h: 30, lean: -3.8, belly: -1.0, dur: 1.65, delay: 0.3 },
      { x: -31, base: 40, hw: 14.0, h: 35, lean: -1.8, belly: 1.2,  dur: 1.45, delay: 0.0 },
      { x: 1,   base: 41, hw: 15.0, h: 37, lean: 2.2,  belly: -1.3, dur: 1.35, delay: 0.22 },
      { x: 33,  base: 40, hw: 14.0, h: 34, lean: 1.4,  belly: 1.1,  dur: 1.55, delay: 0.5 },
      { x: 65,  base: 37, hw: 12.5, h: 29, lean: 4.0,  belly: 0.9,  dur: 1.72, delay: 0.14 },
    ],
    boiling: [
      { x: -96, base: 36, hw: 11.2, h: 28, lean: -6.5, belly: -1.4, dur: 1.52, delay: 0.1 },
      { x: -63, base: 42, hw: 13.0, h: 35, lean: -3.0, belly: 1.2,  dur: 1.36, delay: 0.42 },
      { x: -30, base: 45, hw: 14.0, h: 39, lean: 1.8,  belly: -1.1, dur: 1.28, delay: 0.18 },
      { x: 2,   base: 46, hw: 14.8, h: 41, lean: -2.2, belly: 1.3,  dur: 1.22, delay: 0.0 },
      { x: 33,  base: 45, hw: 14.0, h: 39, lean: 2.8,  belly: -1.2, dur: 1.34, delay: 0.34 },
      { x: 65,  base: 42, hw: 13.0, h: 35, lean: 3.4,  belly: 1.1,  dur: 1.48, delay: 0.26 },
      { x: 97,  base: 36, hw: 11.2, h: 28, lean: 6.4,  belly: 1.4,  dur: 1.58, delay: 0.05 },
    ],
    'boiling-over': [
      { x: -106, base: 38, hw: 11.8, h: 32, lean: -9.0, belly: -1.8, dur: 1.42, delay: 0.12 },
      { x: -71,  base: 45, hw: 13.8, h: 40, lean: -4.0, belly: 1.5,  dur: 1.28, delay: 0.38 },
      { x: -36,  base: 47, hw: 14.5, h: 43, lean: 2.0,  belly: -1.4, dur: 1.22, delay: 0.08 },
      { x: 0,    base: 48, hw: 15.2, h: 44, lean: -2.4, belly: 1.6,  dur: 1.18, delay: 0.25 },
      { x: 36,   base: 47, hw: 14.5, h: 43, lean: 2.8,  belly: -1.4, dur: 1.26, delay: 0.48 },
      { x: 71,   base: 45, hw: 13.8, h: 39, lean: 4.2,  belly: 1.4,  dur: 1.35, delay: 0.16 },
      { x: 106,  base: 38, hw: 11.8, h: 31, lean: 9.2,  belly: 1.8,  dur: 1.46, delay: 0.0 },
    ],
  };

  const specs = specsByHeat[heat];
  const elems = [];
  const css = [];
  specs.forEach((f, idx) => {
    const outerD = buildFlamePath(f.x, f.base, f.hw, f.h, f.lean, f.belly, s, cx, stoveY);
    const innerD = buildFlamePath(
      f.x + f.lean * 0.10,
      f.base - 3.0,
      f.hw * 0.50,
      f.h * 0.56,
      f.lean * 0.58,
      -f.belly * 0.30,
      s,
      cx,
      stoveY
    );
    const originX = fmt(cx + f.x * s);
    const originY = fmt(stoveY + f.base * s);
    css.push(
      `.fl-${idx}{transform-box:view-box;transform-origin:${originX}px ${originY}px;animation:flicker${idx % 3} ${f.dur}s ease-in-out -${f.delay}s infinite}`
    );
    elems.push(
      `<g class="fl-${idx}"><path d="${outerD}" fill="${theme.orange}"/><path d="${innerD}" fill="${theme.flameInner}"/></g>`
    );
  });

  return { markup: elems.join('\n'), css: css.join('\n') };
}

// ---------------------------------------------------------------------------
// Flowing single-line steam curls + playful bubbles escaping under lifted lid
// ---------------------------------------------------------------------------
function buildSteamAndBubbles(heat, cfg, theme) {
  const s = cfg.scale;
  const cx = cfg.cx;
  const rimY = cfg.stoveY - 128 * s;
  const X = (v) => fmt(cx + v * s);
  const Y = (v) => fmt(rimY + v * s);

  // Single continuous, graceful, seamless steam curls positioned cleanly ABOVE
  // the dome/knob and lifted right edge (no harsh mid-curl opacity seam!).
  const steamSpecs = {
    pilot: [],
    simmer: [
      { pts: [[28, -56], [46, -70], [18, -84], [34, -100]], dur: 5.4, delay: 0.0, op: 0.72 },
    ],
    cooking: [
      { pts: [[-36, -54], [-56, -70], [-24, -84], [-40, -102]], dur: 4.8, delay: 0.4, op: 0.70 },
      { pts: [[48, -54],  [68, -68],  [38, -84],  [56, -100]],  dur: 5.6, delay: 1.8, op: 0.76 },
    ],
    boiling: [
      { pts: [[-70, -52], [-92, -68], [-58, -84], [-76, -102]], dur: 4.6, delay: 0.2, op: 0.66 },
      { pts: [[34, -62],  [14, -78],  [44, -92],  [26, -108]],  dur: 5.2, delay: 1.4, op: 0.82 },
      { pts: [[108, -52], [130, -68], [100, -86], [120, -102]], dur: 4.3, delay: 2.3, op: 0.74 },
    ],
    'boiling-over': [
      { pts: [[-74, -56], [-98, -72], [-64, -88], [-82, -104]], dur: 4.4, delay: 0.1, op: 0.66 },
      { pts: [[-28, -68], [-48, -82], [-18, -94], [-34, -108]], dur: 5.0, delay: 1.2, op: 0.82 },
      { pts: [[56, -64],  [80, -78],  [50, -92],  [70, -106]],  dur: 4.2, delay: 2.1, op: 0.80 },
      { pts: [[120, -54], [144, -70], [116, -86], [136, -102]], dur: 4.8, delay: 0.7, op: 0.72 },
    ],
  };

  // Bubbles escape cleanly out into open air from underneath the lifted right rim
  const bubbleSpecs = {
    pilot: [],
    simmer: [],
    cooking: [],
    boiling: [
      { x: 112, y: -6,  r: 4.0, dur: 3.4, delay: 0.2 },
      { x: 146, y: -16, r: 5.0, dur: 4.0, delay: 1.7 },
    ],
    'boiling-over': [
      { x: 108, y: -12, r: 3.8, dur: 3.1, delay: 0.1 },
      { x: 144, y: -15, r: 5.4, dur: 3.8, delay: 1.3 },
      { x: 158, y: -3,  r: 3.3, dur: 2.9, delay: 2.2 },
      { x: 154, y: -31, r: 4.4, dur: 4.2, delay: 0.6 },
    ],
  };

  const steamElems = [];
  const css = [];
  steamSpecs[heat].forEach((st, idx) => {
    const [p0, p1, p2, p3] = st.pts;
    const d = `M${X(p0[0])} ${Y(p0[1])}C${X(p1[0])} ${Y(p1[1])} ${X(p2[0])} ${Y(p2[1])} ${X(p3[0])} ${Y(p3[1])}`;
    css.push(
      `.st-${idx}{opacity:${st.op};animation:steamDrift ${st.dur}s ease-in-out -${st.delay}s infinite}`
    );
    steamElems.push(`<path class="st-${idx}" d="${d}"/>`);
  });

  const bubbleElems = [];
  bubbleSpecs[heat].forEach((b, idx) => {
    css.push(
      `.bb-${idx}{animation:bubbleRise ${b.dur}s ease-in-out -${b.delay}s infinite}`
    );
    bubbleElems.push(`<circle class="bb-${idx}" cx="${X(b.x)}" cy="${Y(b.y)}" r="${fmt(b.r * s)}"/>`);
  });

  return {
    steamMarkup: `<g stroke="${theme.orange}" stroke-width="${fmt(cfg.strokeW * 0.85)}" stroke-linecap="round" stroke-linejoin="round" fill="none">${steamElems.join('')}</g>`,
    bubbleMarkup: bubbleElems.length
      ? `<g stroke="${theme.orange}" stroke-width="${fmt(cfg.strokeW * 0.85)}" fill="none">${bubbleElems.join('')}</g>`
      : '',
    css: css.join('\n'),
  };
}

// ---------------------------------------------------------------------------
// Complete SVG composition: thread -> cocotte pot -> flames -> steam -> copy
// ---------------------------------------------------------------------------
function renderSvg(data, variant, themeName) {
  const cfg = LAYOUTS[variant];
  const theme = THEMES[themeName];
  const s = cfg.scale;
  const cx = cfg.cx;
  const stoveY = cfg.stoveY;
  const heat = resolveHeat(data);

  const X = (v) => fmt(cx + v * s);
  const Y = (v) => fmt(stoveY + v * s);

  // Pot silhouette (generous French cast-iron cocotte, juicy rounded belly)
  const rimY = -128;
  const rimHalfW = 132;
  const bellyHalfW = 142;
  const baseHalfW = 94;

  const potBodyD = [
    `M${fmt(-4)} ${fmt(stoveY)}L${fmt(cfg.w + 4)} ${fmt(stoveY)}`,
    `M${X(-baseHalfW)} ${Y(0)}`,
    `C${X(-138)} ${Y(-4)} ${X(-bellyHalfW - 5)} ${Y(-52)} ${X(-rimHalfW)} ${Y(rimY + 12)}`,
    `C${X(-rimHalfW - 8)} ${Y(rimY + 10)} ${X(-rimHalfW - 9)} ${Y(rimY)} ${X(-rimHalfW + 1)} ${Y(rimY)}`,
    `L${X(rimHalfW - 1)} ${Y(rimY)}`,
    `C${X(rimHalfW + 9)} ${Y(rimY)} ${X(rimHalfW + 8)} ${Y(rimY + 10)} ${X(rimHalfW)} ${Y(rimY + 12)}`,
    `C${X(bellyHalfW + 5)} ${Y(-52)} ${X(138)} ${Y(-4)} ${X(baseHalfW)} ${Y(0)}`,
  ].join('');

  // Ear handles joined cleanly flush onto the belly wall (zero 1px floating seams!)
  const hTopY = -104;
  const hBotY = -74;
  const handlesD = [
    `M${X(-135)} ${Y(hTopY)}`,
    `C${X(-172)} ${Y(hTopY - 12)} ${X(-182)} ${Y(hBotY + 4)} ${X(-138)} ${Y(hBotY)}`,
    `M${X(-136)} ${Y(hTopY + 9)}`,
    `C${X(-159)} ${Y(hTopY + 3)} ${X(-164)} ${Y(hBotY - 3)} ${X(-138)} ${Y(hBotY - 8)}`,
    `M${X(135)} ${Y(hTopY)}`,
    `C${X(172)} ${Y(hTopY - 12)} ${X(182)} ${Y(hBotY + 4)} ${X(138)} ${Y(hBotY)}`,
    `M${X(136)} ${Y(hTopY + 9)}`,
    `C${X(159)} ${Y(hTopY + 3)} ${X(164)} ${Y(hBotY - 3)} ${X(138)} ${Y(hBotY - 8)}`,
  ].join('');

  const lidY = rimY - 2;
  const lidHalfW = 140;
  const domeTopY = lidY - 28;
  const lidD = [
    // Flared rim flange resting cleanly over pot lip
    `M${X(-lidHalfW)} ${Y(lidY)}`,
    `C${X(-lidHalfW + 8)} ${Y(lidY - 16)} ${X(-56)} ${Y(domeTopY)} ${X(0)} ${Y(domeTopY)}`,
    `C${X(56)} ${Y(domeTopY)} ${X(lidHalfW - 8)} ${Y(lidY - 16)} ${X(lidHalfW)} ${Y(lidY)}`,
    `Z`,
    // Charming knob on a short tapered stem
    `M${X(-8)} ${Y(domeTopY + 1)}`,
    `L${X(-7)} ${Y(domeTopY - 6)}`,
    `C${X(-17)} ${Y(domeTopY - 7)} ${X(-18)} ${Y(domeTopY - 19)} ${X(0)} ${Y(domeTopY - 19)}`,
    `C${X(18)} ${Y(domeTopY - 19)} ${X(17)} ${Y(domeTopY - 7)} ${X(7)} ${Y(domeTopY - 6)}`,
    `L${X(8)} ${Y(domeTopY + 1)}`,
  ].join('');

  // Lid tilt & rattle depend on heat state!
  const lidTransforms = {
    pilot: { base: 'translate(0, 0) rotate(0)', anim: false },
    simmer: { base: 'translate(0, 0) rotate(0)', anim: false },
    cooking: { base: 'translate(0, -1) rotate(-1.2deg)', anim: false },
    boiling: { base: 'translate(0, -2) rotate(-3.4deg)', anim: true, rattlePeak: -4.8 },
    'boiling-over': { base: 'translate(1, -5) rotate(-5.8deg)', anim: true, rattlePeak: -7.8 },
  };
  const lt = lidTransforms[heat];
  const pivotX = fmt(cx - rimHalfW * s);
  const pivotY = fmt(stoveY + rimY * s);

  const lidBaseDeg = heat === 'boiling-over' ? -5.8 : heat === 'boiling' ? -3.4 : heat === 'cooking' ? -1.2 : 0;
  const lidBaseTy = heat === 'boiling-over' ? -5 : heat === 'boiling' ? -2 : heat === 'cooking' ? -1 : 0;
  const lidBaseTx = heat === 'boiling-over' ? 1 : 0;
  const lidCss = lt.anim
    ? `.lid{transform-box:view-box;transform-origin:${pivotX}px ${pivotY}px;transform:translate(${lidBaseTx}px,${lidBaseTy}px) rotate(${lidBaseDeg}deg);animation:lidRattle 5.2s ease-in-out infinite}
@keyframes lidRattle{0%,72%,100%{transform:translate(${lidBaseTx}px,${lidBaseTy}px) rotate(${lidBaseDeg}deg)}76%{transform:translate(${lidBaseTx}px,${lidBaseTy - 2.5}px) rotate(${lt.rattlePeak}deg)}80%{transform:translate(${lidBaseTx}px,${lidBaseTy}px) rotate(${lidBaseDeg + 1.0}deg)}84%{transform:translate(${lidBaseTx}px,${lidBaseTy - 1.5}px) rotate(${lt.rattlePeak + 0.8}deg)}88%{transform:translate(${lidBaseTx}px,${lidBaseTy}px) rotate(${lidBaseDeg}deg)}}`
    : `.lid{transform-box:view-box;transform-origin:${pivotX}px ${pivotY}px;transform:translate(${lidBaseTx}px,${lidBaseTy}px) rotate(${lidBaseDeg}deg)}`;

  // Streak text INSIDE the pot (optically centred across 1..4 digits!)
  const showCurrent = data.currentStreak >= 7;
  const streakVal = showCurrent ? data.currentStreak : data.longestStreak;
  const streakText = formatInt(streakVal);
  const streakLabel = showCurrent
    ? 'days in a row'
    : streakVal === 1
      ? 'day, my longest streak'
      : 'days, my longest streak';

  // Fit 1..4 digits generously inside the rounded pot belly
  const numTracking = -1.2 * s;
  const streakNumSize = (streakText.length >= 5 ? 58 : streakText.length === 4 ? 66 : 74) * s;
  const streakLblSize = (showCurrent ? 16 : 14.5) * s;
  const wStreakNum = measureText(GLYPHS.bold, streakText, streakNumSize, numTracking);
  const wStreakLbl = measureText(GLYPHS.medium, streakLabel, streakLblSize);

  const numBaseY = 6 * s + stoveY - 62 * s;
  const lblBaseY = 6 * s + stoveY - 31 * s;

  const insideText = [
    renderTextPaths(GLYPHS.bold, streakText, cx - wStreakNum / 2, numBaseY, streakNumSize, theme.ink, numTracking),
    renderTextPaths(GLYPHS.medium, streakLabel, cx - wStreakLbl / 2, lblBaseY, streakLblSize, theme.muted),
  ].join('\n');

  // Flames + Steam + Bubbles
  const flames = buildFlames(heat, cfg, theme);
  const sb = buildSteamAndBubbles(heat, cfg, theme);

  // Caption BELOW the flames: "<total> contributions and counting"
  const totalText = formatInt(data.totalContributions);
  const capTail = ' contributions and counting';
  const wCapNum = measureText(GLYPHS.bold, totalText, cfg.captionNumSize, -0.3);
  const wCapTail = measureText(GLYPHS.medium, capTail, cfg.captionTextSize);
  const capTotalW = wCapNum + wCapTail;
  const capX = cx - capTotalW / 2;
  const caption = [
    renderTextPaths(GLYPHS.bold, totalText, capX, cfg.captionY, cfg.captionNumSize, theme.ink, -0.3),
    renderTextPaths(GLYPHS.medium, capTail, capX + wCapNum, cfg.captionY, cfg.captionTextSize, theme.muted),
  ].join('\n');

  const styleBlock = `<style>
${flames.css}
${sb.css}
${lidCss}
@keyframes flicker0{0%,100%{transform:scaleY(1) skewX(0deg)}35%{transform:scaleY(1.07) skewX(-2.2deg)}70%{transform:scaleY(0.89) skewX(2.0deg)}}
@keyframes flicker1{0%,100%{transform:scaleY(0.95) skewX(1.2deg)}45%{transform:scaleY(1.08) skewX(-1.8deg)}80%{transform:scaleY(0.88) skewX(2.4deg)}}
@keyframes flicker2{0%,100%{transform:scaleY(1.02) skewX(-1.0deg)}30%{transform:scaleY(0.87) skewX(2.1deg)}65%{transform:scaleY(1.06) skewX(-2.0deg)}}
@keyframes steamDrift{0%{transform:translateY(4px);opacity:0.56}50%{transform:translateY(-8px);opacity:0.95}100%{transform:translateY(4px);opacity:0.56}}
@keyframes bubbleRise{0%,100%{transform:translateY(0) scale(1);opacity:0.85}50%{transform:translateY(-8px) scale(1.08);opacity:0.55}}
@media (prefers-reduced-motion: reduce){
  .fl-0,.fl-1,.fl-2,.fl-3,.fl-4,.fl-5,.fl-6,.st-0,.st-1,.st-2,.st-3,.bb-0,.bb-1,.bb-2,.bb-3,.lid{animation:none !important}
}
</style>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cfg.w} ${cfg.h}" width="${cfg.w}" height="${cfg.h}" fill="none" role="img" aria-label="A pot boiling on the stove, showing my current daily streak and total contributions">
${styleBlock}
${sb.steamMarkup}
${sb.bubbleMarkup}
<g class="lid" stroke="${theme.orange}" stroke-width="${cfg.strokeW}" stroke-linecap="round" stroke-linejoin="round" fill="none">
<path d="${lidD}"/>
</g>
<g stroke="${theme.orange}" stroke-width="${cfg.strokeW}" stroke-linecap="round" stroke-linejoin="round" fill="none">
<path d="${handlesD}"/>
<path d="${potBodyD}"/>
</g>
${insideText}
<g class="flames" aria-hidden="true">
${flames.markup}
</g>
${caption}
</svg>
`;
}

// ---------------------------------------------------------------------------
// Date & streak helpers (UTC ISO YYYY-MM-DD) — preserved from previous version
// ---------------------------------------------------------------------------
function addDays(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function dayOfWeekUTC(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function computeStatsFromCalendar(dayMap, totalFromCalendars, todayIso) {
  const dow = dayOfWeekUTC(todayIso);
  const lastSat = dow === 6 ? todayIso : addDays(todayIso, -(dow + 1));
  const weeklyTotals = [];
  for (let w = 51; w >= 0; w--) {
    const sat = addDays(lastSat, -w * 7);
    let sum = 0;
    for (let d = 6; d >= 0; d--) sum += dayMap.get(addDays(sat, -d)) ?? 0;
    weeklyTotals.push(sum);
  }

  // Last 7 days (ending todayIso, inclusive) vs average week of past 52 full weeks
  let last7Days = 0;
  for (let i = 0; i < 7; i++) last7Days += dayMap.get(addDays(todayIso, -i)) ?? 0;
  const avgWeek = weeklyTotals.reduce((a, b) => a + b, 0) / 52;

  const todayCount = dayMap.get(todayIso) ?? 0;
  let cursor = todayCount > 0 ? todayIso : addDays(todayIso, -1);
  let currentStreak = 0;
  let currentStart = null;
  let currentEnd = null;
  while ((dayMap.get(cursor) ?? 0) > 0) {
    currentStreak++;
    if (!currentEnd) currentEnd = cursor;
    currentStart = cursor;
    cursor = addDays(cursor, -1);
  }

  const sortedDates = [...dayMap.keys()].sort();
  let longestStreak = 0;
  let run = 0;
  let prev = null;
  let longestRange = null;
  let runStart = null;
  for (const iso of sortedDates) {
    const c = dayMap.get(iso) ?? 0;
    if (c > 0) {
      if (prev && addDays(prev, 1) === iso) run++;
      else { run = 1; runStart = iso; }
      if (run > longestStreak) { longestStreak = run; longestRange = [runStart, iso]; }
      prev = iso;
    } else {
      run = 0;
      prev = null;
    }
  }

  return {
    totalContributions: totalFromCalendars,
    weeklyTotals,
    last7Days,
    avgWeek,
    currentStreak,
    currentRange: currentStart ? [currentStart, currentEnd] : null,
    longestStreak,
    longestRange,
    lastFullWeekEnd: lastSat,
  };
}

// ---------------------------------------------------------------------------
// GitHub GraphQL fetching (fail closed: any error exits non-zero, writes nothing)
// ---------------------------------------------------------------------------
async function graphql(token, query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'activity-svg',
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub GraphQL HTTP ${res.status} ${res.statusText}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(`GitHub GraphQL error: ${json.errors.map((e) => e.message).join('; ')}`);
  if (!json.data) throw new Error('GitHub GraphQL response missing data field.');
  return json.data;
}

async function fetchGitHubData(token, login) {
  const meta = await graphql(token, `query($login: String!) { user(login: $login) { createdAt } }`, { login });
  const createdAt = meta?.user?.createdAt;
  if (!createdAt || Number.isNaN(Date.parse(createdAt))) throw new Error(`Could not resolve createdAt for user ${login}`);

  const startYear = new Date(createdAt).getUTCFullYear();
  const now = new Date();
  const endYear = now.getUTCFullYear();
  const todayIso = now.toISOString().slice(0, 10);

  const yearQuery = `query($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount } }
        }
      }
    }
  }`;

  const dayMap = new Map();
  let sumCalendarTotals = 0;
  const yearBreakdown = [];

  for (let year = startYear; year <= endYear; year++) {
    const from = `${year}-01-01T00:00:00Z`;
    const to = year === endYear ? now.toISOString() : `${year}-12-31T23:59:59Z`;
    const data = await graphql(token, yearQuery, { login, from, to });
    const cal = data?.user?.contributionsCollection?.contributionCalendar;
    if (!cal || typeof cal.totalContributions !== 'number' || !Array.isArray(cal.weeks)) {
      throw new Error(`Missing contributionCalendar for year ${year}`);
    }
    sumCalendarTotals += cal.totalContributions;
    let daySum = 0;
    for (const w of cal.weeks) {
      for (const day of w.contributionDays || []) {
        if (typeof day.date !== 'string' || typeof day.contributionCount !== 'number') {
          throw new Error(`Malformed contributionDay in year ${year}`);
        }
        daySum += day.contributionCount;
        const prev = dayMap.get(day.date);
        if (prev === undefined || day.contributionCount > prev) dayMap.set(day.date, day.contributionCount);
      }
    }
    yearBreakdown.push({ year, calTotal: cal.totalContributions, daySum });
  }

  const dailySumAll = [...dayMap.values()].reduce((a, b) => a + b, 0);
  const stats = computeStatsFromCalendar(dayMap, sumCalendarTotals, todayIso);
  const heat = resolveHeat(stats);
  console.log(
    JSON.stringify(
      {
        login,
        todayIso,
        totalContributions: stats.totalContributions,
        dailySumAll,
        currentStreak: stats.currentStreak,
        currentRange: stats.currentRange,
        longestStreak: stats.longestStreak,
        last7Days: stats.last7Days,
        avgWeek: Math.round(stats.avgWeek * 10) / 10,
        heatRatio: stats.avgWeek ? Math.round((stats.last7Days / stats.avgWeek) * 100) / 100 : null,
        heat,
        years: yearBreakdown,
      },
      null,
      2
    )
  );
  return stats;
}

async function main() {
  const { outDir, inputFile } = parseArgs(process.argv.slice(2));
  let stats;

  if (inputFile) {
    const raw = JSON.parse(fs.readFileSync(inputFile, 'utf8'));
    if (
      typeof raw.totalContributions !== 'number' ||
      typeof raw.currentStreak !== 'number' ||
      typeof raw.longestStreak !== 'number'
    ) {
      throw new Error(`Invalid fixture file: ${inputFile}`);
    }
    stats = raw;
  } else {
    const token = process.env.GH_STATS_TOKEN;
    const owner = process.env.GITHUB_REPOSITORY_OWNER;
    if (!token) throw new Error('GH_STATS_TOKEN environment variable is required.');
    if (!owner) throw new Error('GITHUB_REPOSITORY_OWNER environment variable is required.');
    stats = await fetchGitHubData(token, owner);
  }

  const files = [
    ['activity-dark.svg', renderSvg(stats, 'desktop', 'dark')],
    ['activity-light.svg', renderSvg(stats, 'desktop', 'light')],
    ['activity-mobile-dark.svg', renderSvg(stats, 'mobile', 'dark')],
    ['activity-mobile-light.svg', renderSvg(stats, 'mobile', 'light')],
  ];
  for (const [name, content] of files) {
    const bytes = Buffer.byteLength(content, 'utf8');
    if (bytes > 80 * 1024) throw new Error(`${name} exceeded 80KB limit (${bytes} bytes)`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  for (const [name, content] of files) {
    fs.writeFileSync(path.join(outDir, name), content, 'utf8');
  }
  console.log(
    `Wrote 4 SVGs (${resolveHeat(stats)}) to ${outDir}: ` +
      files.map(([n, c]) => `${n} (${(Buffer.byteLength(c) / 1024).toFixed(1)} KB)`).join(', ')
  );
}

main().catch((err) => {
  console.error(`ERROR: ${err.message}`);
  process.exitCode = 1;
});
