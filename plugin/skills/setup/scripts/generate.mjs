#!/usr/bin/env node
// Builds a design system folder from two files: tokens.css (values) and brand.js (words and rules).
// No packages needed. Node 18 or later. Chrome is optional, and only used to print PDFs.
//
//   node generate.mjs --foundations ./my-foundations --out ./my-design-system
//   node generate.mjs --out ./my-design-system --only slides,one-page      (add outputs later)
//   node generate.mjs --list
//   node generate.mjs --sample dhanak                                 (build a sample brand)
//
// Options
//   --foundations <dir>  folder with tokens.css, brand.js and logo/ (default: <out>/foundations)
//   --out <dir>          where the design system goes (default: ./my-design-system)
//   --sample <name>      build one of the sample brands in examples/
//   --only <a,b>         outputs to make (default: all). Foundations are always included.
//   --no-pdf             skip printing PDFs
//   --check              run the checks only, write nothing
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const KIT = resolve(HERE, '../kit');

export const OUTPUTS = {
  home: { file: 'index.html', pdf: false, what: 'Design system home: one site with a side menu to every part, the files and the changelog' },
  guidelines: { file: 'guidelines/guidelines.html', pdf: true, what: 'Brand guidelines: identity, voice, logo, colour, type, components, accessibility' },
  playbook: { file: 'guidelines/playbook.html', pdf: true, what: 'Brand playbook: website, social, product, email, documents, print' },
  decisions: { file: 'guidelines/decisions.html', pdf: true, what: 'Design decisions: every choice, why it was made, and the token and code to use it' },
  components: { file: 'components/components.html', pdf: false, what: 'Component sheet: buttons, fields, tags, cards, notes, nav, dialog, with states and when to use each' },
  'one-page': { file: 'quick/one-page.html', pdf: true, what: 'The brand on one printable page' },
  slides: { file: 'quick/slides.html', pdf: true, what: 'The brand in six slides' },
  onboarding: { file: 'quick/onboarding.html', pdf: false, what: 'A first-day page for someone new' },
  ai: { file: 'ai/agent-brief.md', pdf: false, what: 'Agent brief and voice file, for any AI making an asset' },
  figma: { file: 'figma/build-library.js', pdf: false, what: 'Figma library: a script Claude runs through the Figma connection to make variables, text and shadow styles, and Button, Tag, Input and Card with their variants' }
};

// ---------- arguments ----------
const args = process.argv.slice(2);
const flag = (n) => args.includes('--' + n);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d; };

if (flag('list')) {
  console.log('Outputs you can choose (foundations are always included):\n');
  for (const [k, v] of Object.entries(OUTPUTS)) console.log('  ' + k.padEnd(12) + v.what);
  const ex = resolve(HERE, '../examples');
  if (existsSync(ex)) console.log('\nSample brands (--sample <name>): ' + readdirSync(ex).filter((d) => existsSync(join(ex, d, 'foundations/brand.js'))).join(', '));
  process.exit(0);
}

const EXAMPLES = resolve(HERE, '../examples');
const SAMPLES = existsSync(EXAMPLES) ? readdirSync(EXAMPLES).filter((d) => existsSync(join(EXAMPLES, d, 'foundations/brand.js'))) : [];
const sample = opt('sample', '');
if (sample && !SAMPLES.includes(sample)) { console.error('Unknown sample: ' + sample + '. Samples: ' + SAMPLES.join(', ')); process.exit(2); }
const OUT = resolve(opt('out', sample ? './sample-' + sample : './my-design-system'));
const FOUND = resolve(opt('foundations', sample ? join(EXAMPLES, sample, 'foundations') : join(OUT, 'foundations')));
const only = opt('only', '') ? opt('only').split(',').map((s) => s.trim()).filter(Boolean) : Object.keys(OUTPUTS);
// The home page is always made, so the folder opens as one design system site.
if (!only.includes('home')) only.unshift('home');
const bad = only.filter((o) => !OUTPUTS[o]);
if (bad.length) { console.error('Unknown output: ' + bad.join(', ') + '. Run with --list to see the choices.'); process.exit(2); }

// ---------- read the two files ----------
const fail = [], find = [], passed = [];
const need = (cond, msg) => (cond ? passed.push(msg) : fail.push(msg));
const tokensPath = join(FOUND, 'tokens.css'), brandPath = join(FOUND, 'brand.js');
if (!existsSync(tokensPath) || !existsSync(brandPath)) {
  console.error('Missing ' + (!existsSync(tokensPath) ? 'tokens.css' : 'brand.js') + ' in ' + FOUND);
  process.exit(1);
}
// The generator keeps a block of status shades at the end of tokens.css (see "status shades" below).
// It is rewritten on every run, so it is left out here: anything the brand sets itself wins.
const GEN_START = '/* status shades: worked out by the generator from the status colours. Set any of these above to override. */';
const GEN_END = '/* end of status shades */';
// A second block holds foundation defaults the brand has not set: shadows (elevation) and breakpoints (2 Dec 2026).
const DEF_START = '/* foundation defaults: shadows and breakpoints the brand has not set. Set any of these above to override. */';
const DEF_END = '/* end of foundation defaults */';
const cut = (s, a, b) => (s.includes(a) ? s.slice(0, s.indexOf(a)).trimEnd() + '\n' + (s.includes(b) ? s.slice(s.indexOf(b) + b.length).trimStart() : '') : s);
const cssAll = readFileSync(tokensPath, 'utf8');
// Dark theme and component tokens (2 Dec 2026) get their own generated blocks too.
const DARK_START = '/* dark theme: worked out by the generator from the light values. Set any of these in your own [data-theme="dark"] block to override. */';
const DARK_END = '/* end of dark theme */';
const LAYER_START = '/* component tokens: each points at a role above, so a component can change without touching the brand. Set any above to override. */';
const LAYER_END = '/* end of component tokens */';
const css = cut(cut(cut(cut(cssAll, GEN_START, GEN_END), DEF_START, DEF_END), DARK_START, DARK_END), LAYER_START, LAYER_END);
// Light values come from :root blocks; a brand's own dark values from [data-theme="dark"] blocks.
const tokens = {}, darkOwn = {};
for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const target = /data-theme\s*=\s*["']?dark/.test(m[1]) ? darkOwn : tokens;
  for (const d of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) target[d[1]] = d[2].trim();
}
const sandbox = { window: {} };
try { vm.runInNewContext(readFileSync(brandPath, 'utf8'), sandbox, { timeout: 1000 }); } catch (e) { console.error('brand.js has an error: ' + e.message); process.exit(1); }
const DS = sandbox.window.DS;
if (!DS) { console.error('brand.js must set window.DS = { ... }'); process.exit(1); }

// ---------- a sample's words in a real brand (2 Dec 2026) ----------
// The wizard copies an example's shape, and its words must never come along (a café once got a payment app's
// "No money left your account"). Any run of six words that matches a sample's own wording stops the build.
// Shared toolkit rules (voice.rules, banned words) are left out: those are meant to be the same.
const sampleWords = [];
if (!resolve(FOUND).startsWith(resolve(EXAMPLES) + '/')) {
  const SECT = ['identity', 'traits', 'pillars', 'voice', 'copy', 'playbook', 'graphics'];
  const texts = (d) => {
    const out = [];
    const walk = (v, k) => {
      if (['rules', 'banned', 'src', 'whySrc', 'token', 'file'].includes(k)) return;
      if (typeof v === 'string') out.push(v);
      else if (Array.isArray(v)) v.forEach((x) => walk(x));
      else if (v && typeof v === 'object') for (const [kk, vv] of Object.entries(v)) walk(vv, kk);
    };
    SECT.forEach((s) => walk(d[s]));
    return out;
  };
  const grams = (s, n = 6) => { const w = s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean), g = []; for (let i = 0; i + n <= w.length; i++) g.push(w.slice(i, i + n).join(' ')); return g; };
  const mine = texts(DS), per = {}, seen = {};
  for (const ex of SAMPLES) {
    const box = { window: {} };
    try { vm.runInNewContext(readFileSync(join(EXAMPLES, ex, 'foundations/brand.js'), 'utf8'), box, { timeout: 1000 }); } catch (e) { continue; }
    if (!box.window.DS || (DS.meta && box.window.DS.meta && DS.meta.name === box.window.DS.meta.name)) continue;
    per[ex] = new Set(texts(box.window.DS).flatMap((t) => grams(t)));
    for (const g of per[ex]) seen[g] = (seen[g] || 0) + 1;
  }
  // A phrase two or more samples share is the toolkit's own way of putting things, not a brand's words.
  for (const [ex, theirs] of Object.entries(per)) for (const t of mine) if (grams(t).some((g) => theirs.has(g) && seen[g] === 1)) sampleWords.push([ex, t]);
}
for (const [ex, t] of sampleWords) fail.push('brand.js repeats words from the ' + ex + ' sample: "' + t.slice(0, 90) + (t.length > 90 ? '...' : '') + '". Rewrite it for this brand');
if (!sampleWords.length) passed.push('brand.js uses no sample brand\'s words');

// ---------- colour maths ----------
const toHex = (v) => {
  if (!v) return null;
  v = v.trim();
  if (v.startsWith('var(')) return toHex(tokens[v.slice(4, -1).split(',')[0].trim()]);
  if (/^#[0-9a-f]{3}$/i.test(v)) return '#' + v.slice(1).split('').map((c) => c + c).join('').toUpperCase();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toUpperCase();
  return null;
};
const val = (t) => (t.startsWith('--') ? toHex(tokens[t]) : toHex(t));
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// ---------- status shades (19 Nov 2026) ----------
// Each status colour is the brand's own. From it the generator works out a light background, text that reads on that
// background, a border, and the text colour on the full status colour. A brand can set any of these itself in tokens.css.
const mixHex = (a, b, p) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * p + parseInt(b.slice(i, i + 2), 16) * (1 - p)).toString(16).padStart(2, '0')).join('').toUpperCase();
const STATUS = [['ok', 'success'], ['warn', 'warning'], ['error', 'error'], ['info', 'info']];
const shades = {};
for (const [s] of STATUS) {
  const base = val('--ds-' + s), canvas = val('--ds-canvas') || '#FFFFFF', ink = val('--ds-ink') || '#000000';
  if (!base) continue;
  const set = (k, v) => { if (!tokens[k]) { shades[k] = v; tokens[k] = v; } };
  set('--ds-' + s + '-bg', mixHex(base, canvas, s === 'warn' ? 0.16 : 0.12));
  set('--ds-' + s + '-border', mixHex(base, canvas, 0.4));
  let text = base;
  for (let p = 1; p >= 0 && ratio(text, val('--ds-' + s + '-bg')) < 4.5; p -= 0.05) text = mixHex(base, ink, Math.max(p, 0));
  set('--ds-' + s + '-text', text);
  // Warning always carries dark text, like a road sign. The others take whichever reads better.
  set('--ds-on-' + s, s === 'warn' ? ink : (ratio('#FFFFFF', base) >= ratio(ink, base) ? '#FFFFFF' : ink));
}

// ---------- foundation defaults (2 Dec 2026) ----------
// Three shadow levels tinted with the brand's ink, and three breakpoints. Each is only added when the brand has not set it.
const defaults = {};
{
  const ink = val('--ds-ink') || '#000000';
  const rgb = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16)).join(', ');
  const a = (n) => 'rgba(' + rgb + ', ' + n + ')';
  const add = (k, v) => { if (!tokens[k]) { defaults[k] = v; tokens[k] = v; } };
  add('--ds-shadow-1', '0 1px 2px ' + a(0.08) + ', 0 1px 1px ' + a(0.06));
  add('--ds-shadow-2', '0 6px 16px ' + a(0.12) + ', 0 2px 4px ' + a(0.06));
  add('--ds-shadow-3', '0 24px 48px ' + a(0.2) + ', 0 6px 12px ' + a(0.08));
  add('--ds-bp-phone', '390px');
  add('--ds-bp-tablet', '768px');
  add('--ds-bp-desktop', '1280px');
}

// ---------- dark theme (2 Dec 2026) ----------
// Worked out from the light values: the ink becomes the ground, the canvas becomes the text, and every pair is
// checked again. The brand colour and palette keep their hues. A brand's own [data-theme="dark"] values win.
const dark = {};
const darkVal = (t) => toHex(darkOwn[t]) || toHex(dark[t]) || val(t);
// Dark mode is off in this version (Pradeep, 2 Dec 2026: contrast needs more work). It comes back with --dark,
// or when a brand writes its own [data-theme="dark"] block.
const DARK_ON = flag('dark') || Object.keys(darkOwn).length > 0;
if (DARK_ON) {
  const ink = val('--ds-ink') || '#111111', canvas = val('--ds-canvas') || '#FFFFFF';
  const put = (k, v) => { if (!darkOwn[k] && v) dark[k] = v; };
  const ground = lum(ink) < 0.03 ? ink : mixHex(ink, '#000000', 0.55);
  put('--ds-canvas', ground);
  const g = darkVal('--ds-canvas');
  put('--ds-surface', mixHex('#FFFFFF', g, 0.06));
  put('--ds-line', mixHex('#FFFFFF', g, 0.14));
  put('--ds-line-strong', mixHex('#FFFFFF', g, 0.26));
  const text = lum(canvas) > 0.8 ? canvas : '#F5F5F7';
  put('--ds-ink', text);
  let ink2 = mixHex(text, g, 0.74); for (let p = 0.74; p <= 1 && ratio(ink2, g) < 4.5; p += 0.02) ink2 = mixHex(text, g, p);
  put('--ds-ink-2', ink2);
  put('--ds-ink-3', mixHex(text, g, 0.56));
  // The accent must still stand out on the dark ground (3:1 for buttons and large text); lighten it if not.
  let acc = val('--ds-accent');
  if (acc) {
    let a2 = acc; for (let p = 0.95; p >= 0 && ratio(a2, g) < 3; p -= 0.05) a2 = mixHex(acc, '#FFFFFF', p);
    if (a2 !== acc) { put('--ds-accent', a2); put('--ds-accent-deep', acc); }
    const a = darkVal('--ds-accent');
    put('--ds-on-accent', ratio('#FFFFFF', a) >= ratio(g, a) ? '#FFFFFF' : g);
  }
  for (const [st] of STATUS) {
    const base = val('--ds-' + st); if (!base) continue;
    const bg = mixHex(base, g, 0.2);
    put('--ds-' + st + '-bg', bg);
    put('--ds-' + st + '-border', mixHex(base, g, 0.5));
    let tx = base; for (let p = 0.95; p >= 0 && ratio(tx, bg) < 4.5; p -= 0.05) tx = mixHex(base, '#FFFFFF', p);
    put('--ds-' + st + '-text', tx);
  }
  put('--ds-shadow-1', '0 1px 2px rgba(0, 0, 0, 0.4)');
  put('--ds-shadow-2', '0 6px 16px rgba(0, 0, 0, 0.45), 0 2px 4px rgba(0, 0, 0, 0.3)');
  put('--ds-shadow-3', '0 24px 48px rgba(0, 0, 0, 0.55), 0 6px 12px rgba(0, 0, 0, 0.35)');
  const r1 = ratio(darkVal('--ds-ink'), darkVal('--ds-canvas'));
  if (r1 < 4.5) find.push('Dark theme: text on the dark ground is ' + r1.toFixed(2) + ':1. Set --ds-ink in your [data-theme="dark"] block');
  const r2 = ratio(darkVal('--ds-accent'), darkVal('--ds-canvas'));
  if (r2 < 3) find.push('Dark theme: the accent on the dark ground is ' + r2.toFixed(2) + ':1. Set a lighter --ds-accent in your [data-theme="dark"] block');
  else if (r2 < 4.5) find.push('Dark theme: the accent on the dark ground is ' + r2.toFixed(2) + ':1, enough for buttons but not for small link text. The site lightens accent words as it draws them; in your own product, use a lighter accent for links in dark mode, or set --ds-accent-on-dark');
}

// ---------- component tokens: the third token layer (2 Dec 2026) ----------
// Primitives (the named colours) -> roles (--ds-accent, --ds-canvas...) -> component tokens (--ds-button-bg...).
// Component tokens point at roles, so they follow the dark theme and any rebrand by themselves.
export const LAYERS = [
  ['--ds-button-bg', '--ds-accent', 'Main button background'], ['--ds-button-text', '--ds-on-accent', 'Main button text'], ['--ds-button-bg-hover', '--ds-accent-deep', 'Main button on hover'],
  ['--ds-button-radius', '--ds-radius-button', 'Button corners'], ['--ds-focus-ring', '--ds-accent', 'Keyboard focus ring'], ['--ds-danger-bg', '--ds-error', 'Destructive button'],
  ['--ds-input-bg', '--ds-canvas', 'Field background'], ['--ds-input-border', '--ds-line-strong', 'Field border'], ['--ds-input-border-focus', '--ds-accent', 'Field border on focus'], ['--ds-input-radius', '--ds-radius-input', 'Field corners'],
  ['--ds-card-bg', '--ds-canvas', 'Card background'], ['--ds-card-border', '--ds-line', 'Card border'], ['--ds-card-radius', '--ds-radius-card', 'Card corners'],
  ['--ds-tag-radius', '--ds-radius-tag', 'Tag corners'], ['--ds-dialog-shadow', '--ds-shadow-3', 'Dialog shadow'], ['--ds-toast-shadow', '--ds-shadow-2', 'Toast shadow']
];
const layers = {};
for (const [k, role] of LAYERS) if (!tokens[k] && tokens[role]) { layers[k] = 'var(' + role + ')'; tokens[k] = 'var(' + role + ')'; }

// ---------- checks ----------
const REQUIRED = ['--ds-canvas', '--ds-surface', '--ds-line', '--ds-ink', '--ds-ink-2', '--ds-brand', '--ds-accent', '--ds-font-display', '--ds-font-body', '--ds-font-label'];
for (const t of REQUIRED) need(tokens[t], 'tokens.css has ' + t);
for (const c of DS.colors || []) {
  if (!tokens[c.token]) fail.push('brand.js names ' + c.token + ' but tokens.css does not set it');
  else if (!val(c.token)) find.push(c.token + ' is not a hex colour, so its contrast is not checked');
}
{
  const noWhy = (DS.colors || []).filter((c) => (c.group === 'brand' || c.group === 'palette') && c.src !== 'default' && !c.why).map((c) => c.name);
  if (noWhy.length) find.push('No reason recorded for ' + [...new Set(noWhy)].join(', ') + '. Add a one-line "why" to each in brand.js, so "why this colour?" has an answer');
}
need(DS.meta && DS.meta.name, 'brand.js has a brand name');
const logoFile = DS.logo && DS.logo.file ? join(FOUND, DS.logo.file) : '';
need(logoFile && existsSync(logoFile), 'the logo file is in foundations/' + ((DS.logo && DS.logo.file) || 'logo/'));
const conf = DS.confirmations || {};
need(conf.ownsLogo === true, 'the owner confirmed they own the logo or have permission to use it');
need(conf.fontLicencesChecked === true, 'the font licences were checked');
// A number, or true when an AI recorded a yes instead of a count.
need(conf.voiceLinesRewritten === true || (Number(conf.voiceLinesRewritten) || 0) >= 3, 'at least three voice lines were rewritten by the owner');
if (val('--ds-ink') && val('--ds-canvas')) {
  const r = ratio(val('--ds-ink'), val('--ds-canvas'));
  need(r >= 4.5, 'body text (ink on canvas) reaches 4.5:1, now ' + r.toFixed(2) + ':1');
}
for (const [a, b] of (DS.contrast || []).concat(tokens['--ds-on-accent'] ? [['--ds-on-accent', '--ds-accent']] : [], tokens['--ds-on-brand'] ? [['--ds-on-brand', '--ds-brand']] : [])) {
  const fa = val(a), fb = val(b);
  if (!fa || !fb) continue;
  const r = ratio(fa, fb);
  // Accent text on a dark ground is covered when the brand's --ds-accent-on-dark passes there
  if (r < 4.5 && a === '--ds-accent' && val('--ds-accent-on-dark') && ratio(val('--ds-accent-on-dark'), fb) >= 4.5) continue;
  if (r < 4.5) find.push(a + ' on ' + b + ' is ' + r.toFixed(2) + ':1' + (r >= 3 ? ', large text only' : ', fails for text'));
}
// Readability rule: the accent is often used as text. Say where it falls short, so assets made outside the templates get it right.
// --ds-accent-on-dark (optional) is the brand's own colour for accent text on dark grounds; the templates use it first.
const aod = val('--ds-accent-on-dark');
for (const [fgT, bgT, where] of [['--ds-accent', '--ds-canvas', 'the page'], ['--ds-accent', '--ds-brand', 'the brand colour']]) {
  const a = val(fgT), b = val(bgT);
  if (!a || !b) continue;
  const r = ratio(a, b);
  if (r < 3 && aod && bgT === '--ds-brand' && ratio(a, b) < ratio(aod, b)) {
    const ra = ratio(aod, b);
    if (ra < 4.5) find.push('--ds-accent-on-dark on the brand colour is ' + ra.toFixed(2) + ':1. It is meant for accent text on dark grounds, so it should reach 4.5:1');
    continue;
  }
  if (r < 3) find.push('Accent text on ' + where + ' is ' + r.toFixed(2) + ':1, too low even for large text. The documents adjust it automatically. In other assets, darken or lighten the accent, or use it as a highlight behind dark text');
}
// Status colours must work with their text, and a brand colour must not be mistaken for a status.
for (const [s, word] of STATUS) {
  const base = val('--ds-' + s), on = val('--ds-on-' + s);
  if (base && on && ratio(on, base) < 4.5) find.push('Text on the ' + word + ' colour is ' + ratio(on, base).toFixed(2) + ':1. ' + (s === 'warn' ? 'Warning carries dark text, so make the warning colour a brighter amber' : 'Make the ' + word + ' colour deeper, or set --ds-on-' + s));
}
const lab = (h) => {
  const f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const [x, y, z] = [(r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, r * 0.2126 + g * 0.7152 + b * 0.0722, (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883].map(f);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
const deltaE = (a, b) => { const [p, q] = [lab(a), lab(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
{
  const close = [];
  // The accent is a button colour by design, so for it the status colour has to move. Other brand and palette colours stay off buttons.
  const accent = val('--ds-accent');
  for (const c of (DS.colors || []).filter((c) => (c.group === 'brand' || c.group === 'palette') && c.src !== 'default')) {
    const v = val(c.token);
    if (!v) continue;
    for (const [s, word] of STATUS.filter(([s]) => s !== 'info')) {
      const sv = val('--ds-' + s);
      if (!sv || deltaE(v, sv) >= 25) continue;
      close.push(v === accent
        ? c.name + ' (the accent) looks like the ' + word + ' colour. Make the ' + word + ' colour clearly different, so the main button is never read as a ' + word
        : c.name + ' looks like the ' + word + ' colour. Keep it for marketing and charts, off buttons and status messages, or move the ' + word + ' colour further away');
    }
  }
  for (const m of [...new Set(close)]) find.push(m);
}
const copyText = [];
const walk = (o, path) => {
  if (typeof o === 'string') copyText.push([path, o]);
  else if (Array.isArray(o)) o.forEach((x, i) => walk(x, path + '[' + i + ']'));
  else if (o && typeof o === 'object') for (const k of Object.keys(o)) walk(o[k], path ? path + '.' + k : k);
};
walk({ copy: DS.copy, samples: (DS.voice || {}).samples, tone: (DS.voice || {}).tone }, '');
const banned = ((DS.voice || {}).banned || []).map((w) => w.toLowerCase());
for (const [path, s] of copyText) {
  if (/[\u2013\u2014]/.test(s)) find.push('"' + s + '" (' + path + ') has an en or em dash. Use a hyphen');
  for (const w of banned) if (new RegExp('(^|[^a-z])' + w.replace(/[-]/g, '\\-') + '([^a-z]|$)', 'i').test(s)) find.push('"' + s + '" (' + path + ') uses the banned word "' + w + '"');
}
let unconfirmed = 0;
const srcs = JSON.stringify(DS).match(/"src":"(extracted|assumption|proposed)"/g) || [];
unconfirmed = srcs.length;
if (unconfirmed) find.push(unconfirmed + ' values are still tagged "Extracted", "Assumption" or "Proposed", not yet chosen by you. The documents show them with a tag');

const report = () => {
  console.log('\nChecks');
  for (const p of passed) console.log('  ok    ' + p);
  for (const f of fail) console.log('  FAIL  ' + f);
  for (const f of find) console.log('  note  ' + f);
};
report();
if (fail.length) {
  console.log('\nStopped: ' + fail.length + ' hard fail' + (fail.length > 1 ? 's' : '') + '. Fix ' + (fail.length > 1 ? 'them' : 'it') + ' in tokens.css or brand.js, then run again.');
  process.exit(1);
}
if (flag('check')) process.exit(0);

// ---------- W3C design tokens (2 Dec 2026) ----------
// tokens.dtcg.json: the same values in the W3C Design Tokens format ($type and $value), which Figma plugins,
// Tokens Studio and Style Dictionary read. Each colour carries its job and its reason as $description.
function dtcg() {
  const out = { $description: (DS.meta && DS.meta.name ? DS.meta.name + ' design tokens. ' : '') + 'Generated from tokens.css; edit that file, then run the generator again. Values in em (letter spacing) stay in tokens.css and tokens.json, because this format takes px or rem only.' };
  const put = (path, tok) => { let o = out; path.slice(0, -1).forEach((p) => { o = o[p] = o[p] || {}; }); o[path[path.length - 1]] = tok; };
  // Colours in the stable format (2025.10): a colour space, components from 0 to 1, and the hex as a fallback.
  const colorOf = (h) => { const c = [1, 3, 5].map((i) => +(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4)); const o = { colorSpace: 'srgb', components: c, hex: h.slice(0, 7).toUpperCase() }; if (h.length === 9) o.alpha = +(parseInt(h.slice(7, 9), 16) / 255).toFixed(3); return o; };
  const dim = (v) => { const m = String(v).trim().match(/^(-?[\d.]+)(px|rem)$/); return m ? { value: +m[1], unit: m[2] } : null; };
  const named = Object.fromEntries((DS.colors || []).map((c) => [c.token, c]));
  const R = DS.rationale || {};
  // Layer 1, primitives: each named colour once, by its name (indigo, marigold...).
  const slug = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const prim = {};
  for (const c of DS.colors || []) { const h = val(c.token); if (h && c.name && !Object.values(prim).includes(h)) prim[slug(c.name)] = h; }
  for (const [n, h] of Object.entries(prim)) put(['primitive', 'color', n], { $type: 'color', $value: colorOf(h) });
  const primOf = (h) => Object.keys(prim).find((n) => prim[n] === h);
  // Layer 3, component tokens: aliases of the roles they point at.
  const layerKeys = new Set(LAYERS.map((l) => l[0]));
  for (const [k, role, what] of LAYERS) {
    if (!tokens[k]) continue;
    const m = String(tokens[k]).match(/^var\((--ds-[\w-]+)\)$/);
    const target = m ? m[1].replace(/^--ds-/, '') : null;
    const grp = /^(radius)-/.test(target || '') ? 'radius' : /^shadow-/.test(target || '') ? 'shadow' : 'color';
    const ref = target ? '{' + (grp === 'color' ? 'color.' + target : grp + '.' + target.slice(grp.length + 1)) + '}' : null;
    const typ = grp === 'radius' ? 'dimension' : grp === 'shadow' ? 'shadow' : 'color';
    if (ref) put(['component', k.replace(/^--ds-/, '')], { $type: typ, $value: ref, $description: what });
  }
  for (const [k, v] of Object.entries(tokens)) {
    const n = k.replace(/^--ds-/, '');
    if (layerKeys.has(k)) continue;
    const hx = toHex(v);
    if (hx) {
      // Layer 2, roles: a role whose colour is a named primitive points at it.
      const c = named[k], p = primOf(hx);
      put(['color', n], { $type: 'color', $value: p ? '{primitive.color.' + p + '}' : colorOf(hx), ...(c ? { $description: [c.name, c.role, c.why].filter(Boolean).join('. ') } : {}) });
    } else if (/^font-/.test(n)) {
      // One name, not a list: Figma's variables import takes a single family
      // (as a text variable) and skips a list. The fallbacks go in the note.
      const fams = v.split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, ''));
      put(['font', 'family', n.slice(5)], { $type: 'fontFamily', $value: fams[0], ...(fams.length > 1 ? { $description: 'Fallback: ' + fams.slice(1).join(', ') } : {}) });
    } else if (/^weight-/.test(n) && /^\d+$/.test(v)) {
      // Typed as number: Figma's import skips fontWeight in every form (tested 2 Dec 2026).
      put(['font', 'weight', n.slice(7)], { $type: 'number', $value: +v, $description: 'Font weight' });
    } else if (/^(size|tracking|space|radius|bp)-/.test(n) || /^(container|gutter)$/.test(n)) {
      const d = dim(v), grp = n.split('-')[0];
      const group = { size: ['font', 'size'], tracking: ['font', 'letterSpacing'], space: ['space'], radius: ['radius'], bp: ['breakpoint'] }[grp] || ['layout'];
      const key = grp === n ? n : n.slice(grp.length + 1);
      if (d) put(group.concat(key), { $type: 'dimension', $value: d, ...(R[group[0]] && R[group[0]].text ? { $description: R[group[0]].text } : {}) });
    } else if (/^duration-/.test(n)) {
      const m = v.match(/^([\d.]+)(ms|s)$/);
      if (m) put(['motion', 'duration', n.slice(9)], { $type: 'duration', $value: { value: +m[1], unit: m[2] } });
    } else if (n === 'ease') {
      const m = v.match(/cubic-bezier\(([^)]+)\)/);
      if (m) put(['motion', 'ease'], { $type: 'cubicBezier', $value: m[1].split(',').map(Number) });
    } else if (/^shadow-/.test(n)) {
      const layers = v.split(/,(?![^(]*\))/).map((s) => {
        const m = s.trim().replace(/(^|\s)0(?=\s)/g, '$10px').match(/^(-?[\d.]+px)\s+(-?[\d.]+px)\s+([\d.]+px)(?:\s+(-?[\d.]+px))?\s+(.+)$/);
        if (!m) return null;
        const col = m[5].trim(), rg = col.match(/rgba?\(([^)]+)\)/);
        let colour = toHex(col);
        if (!colour && rg) { const p = rg[1].split(',').map((x) => +x); colour = '#' + p.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase() + (p.length > 3 ? Math.round(p[3] * 255).toString(16).padStart(2, '0').toUpperCase() : ''); }
        return colour ? { color: colorOf(colour), offsetX: dim(m[1]), offsetY: dim(m[2]), blur: dim(m[3]), spread: dim(m[4] || '0px') } : null;
      });
      if (layers.every(Boolean)) put(['shadow', n.slice(7)], { $type: 'shadow', $value: layers.length > 1 ? layers : layers[0] });
    }
  }
  return out;
}

// ---------- build the folder ----------
mkdirSync(OUT, { recursive: true });
if (resolve(FOUND) !== resolve(OUT, 'foundations')) cpSync(FOUND, join(OUT, 'foundations'), { recursive: true });
// Write the status shades into the output tokens.css, so every page and asset can use them.
{
  const blockOf = (a, b, o, sel) => (Object.keys(o).length ? a + '\n' + (sel || ':root') + ' {\n' + Object.entries(o).map(([k, v]) => '  ' + k + ': ' + v + ';').join('\n') + '\n}\n' + b + '\n' : '');
  // A matching [data-theme="light"] block lets any part of a dark page show the light values again.
  const lightBack = Object.keys(dark).filter((k) => tokens[k]).map((k) => '  ' + k + ': ' + tokens[k] + ';').join('\n');
  const darkBlock = Object.keys(dark).length ? DARK_START + '\n[data-theme="dark"] {\n' + Object.entries(dark).map(([k, v]) => '  ' + k + ': ' + v + ';').join('\n') + '\n}\n' + (lightBack ? '[data-theme="light"] {\n' + lightBack + '\n}\n' : '') + DARK_END + '\n' : '';
  const blocks = blockOf(GEN_START, GEN_END, shades) + blockOf(DEF_START, DEF_END, defaults) + blockOf(LAYER_START, LAYER_END, layers, ':root, [data-theme]') + darkBlock;
  if (blocks) writeFileSync(join(OUT, 'foundations/tokens.css'), css.trimEnd() + '\n\n' + blocks);
}
const tj = {};
for (const [k, v] of Object.entries(tokens)) tj[k.replace(/^--ds-/, '')] = v;
writeFileSync(join(OUT, 'foundations/tokens.json'), JSON.stringify({ $comment: 'Generated from tokens.css. Edit tokens.css, then run the generator again.', ...tj }, null, 2) + '\n');
writeFileSync(join(OUT, 'foundations/tokens.dtcg.json'), JSON.stringify(dtcg(), null, 2) + '\n');
// The Figma library builder (2 Dec 2026): one script Claude runs through the Figma connection (use_figma).
// It carries the W3C tokens plus what Figma styles and components need: the type scale, status names and wording.
if (only.includes('figma') && existsSync(join(KIT, 'figma/build-library.js'))) {
  const C = DS.copy || {}, tk = dtcg();
  const sizePath = (t) => 'font/size/' + String(t || '').replace(/^--ds-size-/, '');
  const scale = (DS.typeScale || []).map((s) => ({ name: s.name, size: sizePath(s.token), font: s.font || 'body', line: s.line || 1.4, ...(s.weight ? { weight: s.weight } : {}) }));
  const sizes = Object.keys((tk.font && tk.font.size) || {});
  if (!scale.some((s) => s.name === 'Small') && sizes.includes('small')) scale.splice(scale.findIndex((s) => s.name === 'Body') + 1 || scale.length, 0, { name: 'Small', size: 'font/size/small', font: 'body', line: 1.5 });
  if (!scale.some((s) => s.name === 'Label') && sizes.includes('label')) scale.push({ name: 'Label', size: 'font/size/label', font: 'label', line: 1.2 });
  const KEYS = { '--ds-ok': 'ok', '--ds-warn': 'warn', '--ds-error': 'error', '--ds-info': 'info' }, DEF = { ok: 'Success', warn: 'Warning', error: 'Error', info: 'Info' };
  const status = Object.entries(KEYS).filter(([t]) => tokens[t]).map(([t, k]) => { const c = (DS.colors || []).find((x) => x.token === t); return [k, (c && c.name) || DEF[k]]; });
  const card = (C.cards && C.cards[0]) || [];
  const data = {
    name: (DS.meta && DS.meta.name) || 'Design system', tokens: tk, typeScale: scale, status,
    labels: { primary: C.primaryAction || C.formAction || 'Continue', field: 'Email', placeholder: 'name@example.com', error: 'Add the part after the @, like name@example.com', cardTitle: card[0] || 'Card title', cardBody: card[1] || 'One idea per card, in a line or two.' }
  };
  mkdirSync(join(OUT, 'figma'), { recursive: true });
  writeFileSync(join(OUT, 'figma/build-library.js'), '// ' + data.name + ': Figma library builder. Generated; run it with the Figma connection (use_figma), do not edit.\nconst DATA = ' + JSON.stringify(data) + ';\n\n' + readFileSync(join(KIT, 'figma/build-library.js'), 'utf8'));
}
// The dark theme as its own token set: the same names, the dark values (load it after the main set).
if (DARK_ON) {
  const dk = { $description: 'Dark theme for ' + ((DS.meta && DS.meta.name) || 'the brand') + '. Same names as tokens.dtcg.json; apply after it.' };
  for (const k of Object.keys(Object.assign({}, dark, darkOwn))) { const h = darkVal(k); if (h) (dk.color = dk.color || {})[k.replace(/^--ds-/, '')] = { $type: 'color', $value: { colorSpace: 'srgb', components: [1, 3, 5].map((i) => +(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4)), hex: h } }; }
  writeFileSync(join(OUT, 'foundations/tokens.dark.dtcg.json'), JSON.stringify(dk, null, 2) + '\n');
  tj.dark = Object.fromEntries(Object.keys(Object.assign({}, dark, darkOwn)).map((k) => [k.replace(/^--ds-/, ''), darkOwn[k] || dark[k]]));
  writeFileSync(join(OUT, 'foundations/tokens.json'), JSON.stringify({ $comment: 'Generated from tokens.css. Edit tokens.css, then run the generator again.', ...tj }, null, 2) + '\n');
}
cpSync(join(KIT, 'system'), join(OUT, 'system'), { recursive: true });
mkdirSync(join(OUT, 'components'), { recursive: true });
cpSync(join(KIT, 'components/components.css'), join(OUT, 'components/components.css'));

const made = [];
for (const o of only) {
  if (o === 'ai') continue;
  if (o === 'figma') { if (existsSync(join(OUT, OUTPUTS[o].file))) made.push(o); continue; } // written with the tokens, above
  const f = OUTPUTS[o].file;
  mkdirSync(dirname(join(OUT, f)), { recursive: true });
  cpSync(join(KIT, f), join(OUT, f));
  made.push(o);
}

// ---------- AI files ----------
const V = DS.voice || {}, M = DS.meta || {}, L = DS.logo || {}, C = DS.copy || {};
const bullet = (a) => (a || []).map((x) => '- ' + x).join('\n');
if (only.includes('ai')) {
  mkdirSync(join(OUT, 'ai'), { recursive: true });
  const colourLines = (DS.colors || []).map((c) => '| ' + c.name + ' | `' + c.token + '` | ' + (tokens[c.token] || '') + ' | ' + (c.role || '') + ' | ' + (c.why || '') + ' |').join('\n');
  writeFileSync(join(OUT, 'ai/agent-brief.md'), `# Agent brief: ${M.name}

Read this before making any asset for ${M.name}. Then check the result against \`checks/CHECKLIST.md\`.

## The brand in one line
${(DS.identity || {}).positioning || ''}

## Use only these files
- Values: \`foundations/tokens.css\` (or \`tokens.json\`). Never invent a colour, font or size.
- Logo: \`foundations/${L.file || 'logo/'}\`. Use it as it is. Never redraw, trace, recolour or stretch it.
- Components: \`components/components.css\` for buttons, fields, cards and tags.
- Voice: \`ai/voice.md\`.

## Colours
| Name | Token | Value | Job | Why |
|---|---|---|---|---|
${colourLines}

${(DS.colorRules || {}).ratio || ''}

Status and danger:
- Status messages use the status shades (\`--ds-error-bg\`, \`--ds-error-text\`, \`--ds-error-border\`, and the same for ok, warn, info) and always say the status in words.
- Only the error colour marks danger. Delete and other destructive actions use \`ds-btn ds-btn--danger\` with a clear label. Brand colours never go on those buttons, and the error colour never appears in marketing.
- Warning always carries dark text.

## Type
${(DS.type || []).map((f) => '- ' + f.role + ': ' + f.family + ' (`' + f.token + '`), ' + f.use).join('\n')}

## Voice
${V.oneLine || ''}

${bullet(V.rules)}

Never use: ${(V.banned || []).join(', ')}.

## Logo rules
${bullet(L.rules)}

## Before you hand anything back
- Every colour is a token from tokens.css.
- Readability rule: every piece of text passes 4.5:1 against what is behind it (3:1 for large text: 24px, or 19px bold). This includes accent phrases, coloured words, labels and text on brand colours. If a coloured word falls short, darken it on light grounds or lighten it on dark grounds until it passes, or put a light accent behind dark text as a highlight.${aod ? '\n- Accent words on dark grounds use var(--ds-accent-on-dark) (' + aod + '), the brand\'s own choice, not a brightened accent.' : ''}
- Copy uses hyphens only, sentence case, no banned words.
- It works on desktop and at 390px wide, with no sideways scroll.
- Say which values you were unsure about. Do not hide a gap.
`);
  writeFileSync(join(OUT, 'ai/voice.md'), `# Voice and tone: ${M.name}

${V.oneLine || ''}

## Traits
| Trait | It means | It is not | Example |
|---|---|---|---|
${(DS.traits || []).map((t) => '| ' + [t.name, t.means, t.isNot, t.example].join(' | ') + ' |').join('\n')}

## We are, we are not
| We are | We are not |
|---|---|
${(V.weAre || []).map((r) => '| ' + r[0] + ' | ' + r[1] + ' |').join('\n')}

## Tone by context
| Context | Tone | Example |
|---|---|---|
${(V.tone || []).map((r) => '| ' + r.join(' | ') + ' |').join('\n')}

## Rules
${bullet(V.rules)}

## Banned words
${(V.banned || []).map((w) => '`' + w + '`').join(', ')}${(V.bannedOnCurrentPages || []).length ? '\n\nAlso kept off current pages: ' + V.bannedOnCurrentPages.map((w) => '`' + w + '`').join(', ') : ''}

## Sample copy
| Channel | Copy |
|---|---|
${(V.samples || []).map((s) => '| ' + s.channel + ' | ' + s.copy + ' |').join('\n')}
`);
  made.push('ai');
}

// ---------- icons: the starter set as SVG files, drawn in the brand's ink (2 Dec 2026) ----------
{
  const box = { window: {} };
  try { vm.runInNewContext(readFileSync(join(KIT, 'system/icons.js'), 'utf8'), box, { timeout: 1000 }); } catch (e) { /* no icons, no files */ }
  const set = box.window.DS_ICONS || {};
  if (Object.keys(set).length) {
    mkdirSync(join(OUT, 'icons'), { recursive: true });
    const ink = val('--ds-ink') || '#000000';
    for (const [n, paths] of Object.entries(set)) writeFileSync(join(OUT, 'icons', n + '.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="' + ink + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>\n');
  }
}

// ---------- manifest: which outputs exist, so the home page and its links only point to real pages ----------
{
  // The named colours with their light values, so the site can name them in either theme.
  const prims = []; const seenP = new Set();
  for (const c of DS.colors || []) { const h = val(c.token); if (h && c.name && !seenP.has(h)) { seenP.add(h); prims.push([c.name, h]); } }
  writeFileSync(join(OUT, 'system/manifest.js'), 'window.DS_MADE = ' + JSON.stringify(Object.keys(OUTPUTS).filter((o) => existsSync(join(OUT, OUTPUTS[o].file)))) + ';\nwindow.DS_PRIMS = ' + JSON.stringify(prims) + ';\n');
}

// ---------- artifact.html: the same site as one page for a Claude artifact (2 Dec 2026) ----------
// A Claude artifact loads styles only when they sit inside the page, wraps the page in its own <body>, and reserves
// names that start with "_". So this page carries all the CSS itself, moves it into <head> before the site draws,
// and is published with every other file at its own path (see the setup skill's Finish step).
{
  const rd = (f) => (existsSync(join(OUT, f)) ? readFileSync(join(OUT, f), 'utf8') : '');
  const rx = /@import\s+url\((['"]?)[^)]*\1\)\s*;/g;
  const tk = rd('foundations/tokens.css');
  const imports = tk.match(rx) || [];
  const styles = imports.join('\n') + '\n' + tk.replace(rx, '') + '\n' + rd('components/components.css') + '\n' + rd('system/doc.css');
  writeFileSync(join(OUT, 'artifact.html'), '<title>' + String(M.name || 'Design system').replace(/[<&]/g, '') + ' design system</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n<style>\n' + styles.replace(/<\/style/gi, '<\\/style') + '\n</style>\n' +
    '<script>/* The page draws itself into <body>, so keep the styles safe in <head> first. */ document.querySelectorAll(\'body > style\').forEach((el) => document.head.appendChild(el)); document.body.dataset.doc = \'home\'; document.body.dataset.root = \'.\';</script>\n' +
    ['foundations/brand.js', 'system/icons.js', 'system/manifest.js', 'system/render.js'].map((f) => '<script src="' + f + '"></script>').join('\n') + '\n');
}

// ---------- checklist and start page ----------
mkdirSync(join(OUT, 'checks'), { recursive: true });
writeFileSync(join(OUT, 'checks/CHECKLIST.md'), `# Checks: ${M.name}

Run before anything is published. Hard fails stop the build. Notes are for the owner to decide.

## Last run
${passed.map((p) => '- [x] ' + p).join('\n')}
${find.length ? '\n## Notes to decide\n' + find.map((f) => '- [ ] ' + f).join('\n') : ''}

## Before publishing any asset
- [ ] The logo is the master file, with clear space, not redrawn
- [ ] Every colour is a token from \`foundations/tokens.css\`
- [ ] Readability: every piece of text, including coloured and accent words, passes 4.5:1 on what is behind it (3:1 for large text)
- [ ] Copy: hyphens only, sentence case, no banned words
- [ ] Checked on desktop and at 390px, with no sideways scroll
- [ ] Anything tagged "Extracted", "Assumption" or "Proposed" is chosen by you or removed
`);

const has = (o) => existsSync(join(OUT, OUTPUTS[o].file));
const rows = Object.entries(OUTPUTS).filter(([k]) => has(k)).map(([k, v]) => '| `' + v.file + '`' + (v.pdf ? ' and `.pdf`' : '') + ' | ' + v.what + ' |').join('\n');
writeFileSync(join(OUT, 'START-HERE.md'), `# ${M.name} design system

Made with the Design System Toolkit (free, by Designers Who Build). Open \`index.html\` first: it is the design system home, with a menu to every part. Any \`.html\` file opens in a browser, and they all read the same two files, so they always agree.

## What is in this folder
| File | What it is |
|---|---|
| \`foundations/tokens.css\` | Every value: colours, type, space, corners, motion |
| \`foundations/tokens.json\` | The same values, for design tools and code |
| \`foundations/tokens.dtcg.json\` | The same values in the W3C design tokens format, for Figma plugins, Tokens Studio and Style Dictionary |
| \`foundations/brand.js\` | Words, rules and voice |
| \`foundations/${L.file || 'logo/'}\` | The master logo, unchanged |
| \`components/components.css\` | Working components that read the tokens |
${rows}
| \`checks/CHECKLIST.md\` | What to check before anything is published |

## To change something
1. Change the value in \`foundations/tokens.css\`, or the words in \`foundations/brand.js\`.
2. Reopen the documents. To make new PDFs, print from the browser (Save as PDF) or run the generator again.
3. Run the checks.

## To add an output later
Ask your AI: "Add slides to my design system", or run \`node generate.mjs --out <this folder> --only slides\`.
`);

// ---------- PDFs ----------
const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find((p) => p && existsSync(p));
const pdfs = [];
if (!flag('no-pdf')) {
  const toPrint = made.filter((o) => OUTPUTS[o].pdf);
  if (toPrint.length && !chrome) console.log('\nNo Chrome found, so no PDFs. Open each page in a browser and use Print, then Save as PDF.');
  for (const o of chrome ? toPrint : []) {
    const html = join(OUT, OUTPUTS[o].file), pdf = html.replace(/\.html$/, '.pdf');
    try {
      execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--run-all-compositor-stages-before-draw', '--window-size=1400,1000', '--virtual-time-budget=20000', '--allow-file-access-from-files', '--print-to-pdf=' + pdf, pathToFileURL(html).href], { stdio: 'ignore', timeout: 120000 });
      pdfs.push(relative(OUT, pdf));
    } catch (e) { console.log('Could not print ' + o + ': ' + e.message); }
  }
}

// ---------- readability report: what the pages adjusted as they drew ----------
// Each page checks every piece of text against what is behind it and adjusts colours that fall short.
// Read those adjustments back so the owner sees them, and so a wrong adjustment cannot hide.
const adjustments = [];
if (chrome && !flag('no-pdf')) {
  for (const o of made.filter((x) => x !== 'ai' && x !== 'figma')) {
    try {
      const dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--window-size=1400,1000', '--virtual-time-budget=15000', '--allow-file-access-from-files', '--dump-dom', pathToFileURL(join(OUT, OUTPUTS[o].file)).href], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
      for (const m of dom.matchAll(/<[^>]*data-contrast-fixed="([^"]+)"[^>]*>([^<]{0,40})/g)) {
        const unfixed = (m[0].match(/data-contrast-unfixed="([^"]+)"/) || [])[1];
        adjustments.push([o, m[1].replace(/&amp;/g, '&') + (unfixed ? '  STILL FAILS, ' + unfixed + ': change the colour pair' : ''), m[2].trim()]);
      }
    } catch (e) { /* the report is a help, not a gate */ }
  }
}
if (adjustments.length) {
  const seen = new Map();
  for (const [o, fix, text] of adjustments) { const k = o + ' | ' + fix; if (!seen.has(k)) seen.set(k, { o, fix, text, n: 0 }); seen.get(k).n++; }
  console.log('\nReadability: ' + adjustments.length + ' pieces of text were adjusted to pass contrast');
  for (const v of seen.values()) console.log('  ' + v.o.padEnd(11) + v.fix + (v.text ? '  ("' + v.text + '")' : '') + (v.n > 1 ? '  x' + v.n : ''));
  const cl = join(OUT, 'checks/CHECKLIST.md');
  writeFileSync(cl, readFileSync(cl, 'utf8') + '\n## Readability adjustments made while drawing\nEach line: the page, the colour that fell short on its background, its ratio, and the colour used instead. Check these look right.\n' + [...seen.values()].map((v) => '- [ ] ' + v.o + ': ' + v.fix + (v.text ? ' ("' + v.text + '")' : '') + (v.n > 1 ? ', ' + v.n + ' times' : '')).join('\n') + '\n');
} else if (chrome && !flag('no-pdf')) console.log('\nReadability: every piece of text passed without adjustment');

console.log('\nMade in ' + OUT);
console.log('  foundations  tokens.css, tokens.json, tokens.dtcg.json, brand.js, ' + (L.file || 'logo'));
console.log('  components   components.css');
for (const o of made) console.log('  ' + o.padEnd(12) + OUTPUTS[o].file);
for (const p of pdfs) console.log('  pdf          ' + p);
console.log('  checks       checks/CHECKLIST.md\n  start        START-HERE.md');
