// Figma library builder (Design System Toolkit, 2 Dec 2026).
// The generator writes figma/build-library.js as `const DATA = {...};` followed by this file.
// Claude runs the whole file through the Figma connection (use_figma), in a Figma Design file.
// It makes, or brings up to date: the brand's variables (scoped to the right pickers, with their
// CSS names for developers), text styles, shadow styles, and a Components page with Button, Tag,
// Input and Card, each with its variants. Safe to run again: it finds things by name and updates them;
// components that already exist are left alone (delete the Components frame to rebuild them).

const report = { variables: { made: 0, updated: 0, skipped: [] }, textStyles: [], effectStyles: [], components: [], fonts: [], notes: [] };

// ---------- 1. Variables ----------
const flat = [];
(function walk(o, path) {
  for (const [k, v] of Object.entries(o)) {
    if (k.startsWith('$') || !v || typeof v !== 'object') continue;
    if ('$value' in v) flat.push({ path: path.concat(k), name: path.concat(k).join('/'), type: v.$type, value: v.$value, description: v.$description || '' });
    else walk(v, path.concat(k));
  }
})(DATA.tokens, []);

const KIND = { color: 'COLOR', dimension: 'FLOAT', number: 'FLOAT', fontWeight: 'FLOAT', fontFamily: 'STRING' };
const scopesFor = (t) => {
  const [g, s] = t.path;
  if (g === 'primitive') return [];
  if (t.type === 'color') return ['ALL_FILLS', 'STROKE_COLOR', 'EFFECT_COLOR'];
  if (g === 'component') return /radius/.test(t.name) ? ['CORNER_RADIUS'] : ['GAP'];
  if (g === 'space') return ['GAP', 'WIDTH_HEIGHT'];
  if (g === 'radius') return ['CORNER_RADIUS'];
  if (g === 'font') return { size: ['FONT_SIZE'], family: ['FONT_FAMILY'], weight: ['FONT_WEIGHT'], letterSpacing: ['LETTER_SPACING'] }[s] || [];
  if (g === 'layout' || g === 'breakpoint') return ['WIDTH_HEIGHT'];
  return [];
};
// The CSS custom property each variable came from, shown to developers in Figma's inspect panel.
const cssFor = (t) => {
  const [g, s, x] = t.path;
  if (g === 'primitive') return '';
  if (g === 'color' || g === 'component' || g === 'layout') return 'var(--ds-' + t.path[t.path.length - 1] + ')';
  if (g === 'space' || g === 'radius') return 'var(--ds-' + g + '-' + s + ')';
  if (g === 'breakpoint') return 'var(--ds-bp-' + s + ')';
  if (g === 'font') return 'var(--ds-' + ({ size: 'size', family: 'font', weight: 'weight', letterSpacing: 'tracking' }[s]) + '-' + x + ')';
  return '';
};

const cols = await figma.variables.getLocalVariableCollectionsAsync();
let col = cols.find((c) => c.name === DATA.name);
if (!col) col = figma.variables.createVariableCollection(DATA.name);
const modeId = col.modes[0].modeId;
const existing = await Promise.all(col.variableIds.map((id) => figma.variables.getVariableByIdAsync(id)));
const byName = Object.fromEntries(existing.filter(Boolean).map((v) => [v.name, v]));

for (const t of flat) {
  const kind = KIND[t.type];
  if (!kind) { report.variables.skipped.push(t.name + ' (' + t.type + ')'); continue; }
  let v = byName[t.name];
  if (v && v.resolvedType !== kind) { report.variables.skipped.push(t.name + ' (exists as ' + v.resolvedType + ')'); continue; }
  if (!v) { v = figma.variables.createVariable(t.name, col, kind); byName[t.name] = v; report.variables.made++; } else report.variables.updated++;
  t.v = v;
}
const toColor = (c) => ({ r: c.components[0], g: c.components[1], b: c.components[2], a: c.alpha == null ? 1 : c.alpha });
const toNum = (x) => typeof x === 'number' ? x : x && x.unit === 'rem' ? x.value * 16 : x && x.value;
for (const t of flat) {
  if (!t.v) continue;
  const alias = typeof t.value === 'string' && t.value.match(/^\{(.+)\}$/);
  if (alias) {
    const target = byName[alias[1].split('.').join('/')];
    if (target) t.v.setValueForMode(modeId, figma.variables.createVariableAlias(target));
    else report.notes.push(t.name + ' points at ' + alias[1] + ', which was not found');
  } else if (t.type === 'color') t.v.setValueForMode(modeId, toColor(t.value));
  else if (t.type === 'fontFamily') t.v.setValueForMode(modeId, Array.isArray(t.value) ? t.value[0] : t.value);
  else t.v.setValueForMode(modeId, toNum(t.value));
  t.v.scopes = scopesFor(t);
  if (t.path[0] === 'primitive') t.v.hiddenFromPublishing = true;
  if (t.description) t.v.description = t.description;
  const css = cssFor(t);
  if (css) t.v.setVariableCodeSyntax('WEB', css);
}
const V = (n) => byName[n];
const paint = (n) => figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }, 'color', V(n));
const bind = (node, prop, n) => { if (V(n)) try { node.setBoundVariable(prop, V(n)); } catch (e) { report.notes.push(prop + ' ' + n + ': ' + e.message); } };

// ---------- 2. Fonts ----------
const avail = {};
for (const f of await figma.listAvailableFontsAsync()) (avail[f.fontName.family] = avail[f.fontName.family] || []).push(f.fontName.style);
const NAMES = { 100: ['Thin'], 200: ['ExtraLight', 'Extra Light'], 300: ['Light'], 400: ['Regular', 'Book', 'Normal'], 500: ['Medium'], 600: ['SemiBold', 'Semi Bold', 'Semibold', 'DemiBold'], 700: ['Bold'], 800: ['ExtraBold', 'Extra Bold', 'Heavy'], 900: ['Black', 'Heavy'] };
const FAMILY = {};
for (const role of ['display', 'body', 'label']) {
  const fam = V('font/family/' + role) && V('font/family/' + role).valuesByMode[modeId];
  if (fam && avail[fam]) FAMILY[role] = fam;
  else { FAMILY[role] = 'Inter'; report.fonts.push((fam || role) + ' is not installed in Figma, so Inter stands in. Install it, then run this again.'); }
}
const fontFor = (role, weight) => {
  const fam = FAMILY[role], styles = avail[fam] || [];
  const w = Math.round((weight || 400) / 100) * 100;
  for (const d of [0, 100, -100, 200, -200]) for (const s of NAMES[w + d] || []) if (styles.includes(s)) return { family: fam, style: s };
  return { family: fam, style: styles.includes('Regular') ? 'Regular' : styles[0] };
};
const weightOf = (role) => (V('font/weight/' + role) ? V('font/weight/' + role).valuesByMode[modeId] : 400);

// ---------- 3. Text styles ----------
const textStyles = await figma.getLocalTextStylesAsync();
// Two brands in one file: if styles with these names already use another brand's variables,
// this brand's styles get its name in front ("Lumen Health/Heading"), so neither overwrites the other.
const foreign = (st) => { const b = st.boundVariables && st.boundVariables.fontSize; return !!b && !col.variableIds.includes(b.id); };
const PREFIX = textStyles.some((st) => DATA.typeScale.some((s) => s.name === st.name) && foreign(st)) ? DATA.name + '/' : '';
if (PREFIX) report.notes.push('This file already has another brand\'s styles, so these are named "' + PREFIX + '..."');
const TS = {};
for (const s of DATA.typeScale) {
  const role = s.font, weight = s.weight || weightOf(role), font = fontFor(role, weight);
  await figma.loadFontAsync(font);
  let st = textStyles.find((x) => x.name === PREFIX + s.name) || figma.createTextStyle();
  st.name = PREFIX + s.name;
  st.fontName = font;
  if (V(s.size)) { st.fontSize = V(s.size).valuesByMode[modeId]; bind(st, 'fontSize', s.size); }
  if (FAMILY[role] !== 'Inter') bind(st, 'fontFamily', 'font/family/' + role);
  if (!s.weight) bind(st, 'fontWeight', 'font/weight/' + role);
  st.lineHeight = { unit: 'PERCENT', value: Math.round(s.line * 100) };
  st.description = s.use || '';
  TS[s.name] = st;
  report.textStyles.push(s.name);
}
const styleNamed = (...names) => { for (const n of names) if (TS[n]) return TS[n]; return Object.values(TS)[0]; };

// ---------- 4. Shadow styles ----------
const effectStyles = await figma.getLocalEffectStylesAsync();
const ES = {};
for (const [k, tok] of Object.entries(DATA.tokens.shadow || {})) {
  const name = PREFIX + 'shadow/' + k;
  const st = effectStyles.find((x) => x.name === name) || figma.createEffectStyle();
  st.name = name;
  st.description = 'From the shadow token shadow.' + k + ' (--ds-shadow-' + k + ')';
  st.effects = [].concat(tok.$value).map((l) => ({ type: l.inset ? 'INNER_SHADOW' : 'DROP_SHADOW', color: toColor(l.color), offset: { x: toNum(l.offsetX) || 0, y: toNum(l.offsetY) || 0 }, radius: toNum(l.blur) || 0, spread: toNum(l.spread) || 0, visible: true, blendMode: 'NORMAL' }));
  ES[k] = st;
  report.effectStyles.push(name);
}

// ---------- 5. Components page ----------
let page = figma.root.children.find((p) => p.name === 'Components');
if (!page) { page = figma.createPage(); page.name = 'Components'; }
await figma.setCurrentPageAsync(page);
const FRAME = DATA.name + ' components';
if (page.children.some((n) => n.name === FRAME)) {
  report.notes.push('The "' + FRAME + '" frame already exists, so components were left as they are. Delete it and run again to rebuild them.');
  return report;
}
for (const role of ['display', 'body', 'label']) for (const w of [400, 500, 600, 700, 800]) { try { await figma.loadFontAsync(fontFor(role, w)); } catch (e) { /* not every weight exists */ } }

const text = async (chars, styleName, color, name) => {
  const t = figma.createText();
  const st = styleNamed(...[].concat(styleName));
  t.fontName = st.fontName;
  t.characters = chars;
  await t.setTextStyleIdAsync(st.id);
  t.fills = [paint(color)];
  t.name = name || chars.slice(0, 24);
  return t;
};
const pad = (f, x, y) => { for (const p of ['paddingLeft', 'paddingRight']) bind(f, p, x); for (const p of ['paddingTop', 'paddingBottom']) bind(f, p, y); };
const radius = (f, n) => { for (const p of ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius']) bind(f, p, n); };
const comp = (name, dir) => { const c = figma.createComponent(); c.name = name; c.layoutMode = dir || 'HORIZONTAL'; c.primaryAxisSizingMode = 'AUTO'; c.counterAxisSizingMode = 'AUTO'; c.counterAxisAlignItems = 'CENTER'; c.primaryAxisAlignItems = 'CENTER'; c.fills = []; return c; };
// resize() first: it resets both sizing modes to fixed, which would cut off the wrapped rows.
const setLayout = (set, cols) => { set.layoutMode = 'HORIZONTAL'; set.layoutWrap = 'WRAP'; set.resize(DATA.setWidth || 960, 100); set.primaryAxisSizingMode = 'FIXED'; set.counterAxisSizingMode = 'AUTO'; bind(set, 'itemSpacing', 'space/5'); bind(set, 'counterAxisSpacing', 'space/7'); pad(set, 'space/6', 'space/7'); set.fills = [paint('color/surface')]; radius(set, 'radius/card');
  // Exactly `cols` per row, so each variant (Primary, Secondary...) keeps its own row whatever the label length.
  if (cols) { const w = Math.max(...set.children.map((c) => c.width)); set.resize(set.paddingLeft + set.paddingRight + cols * w + (cols - 1) * set.itemSpacing + 1, set.height); set.primaryAxisSizingMode = 'FIXED'; set.counterAxisSizingMode = 'AUTO'; }
};
const linkText = (set, prop, def) => { const key = set.addComponentProperty(prop, 'TEXT', def); for (const v of set.children) { const t = v.findOne((n) => n.type === 'TEXT' && n.name === prop); if (t) t.componentPropertyReferences = { characters: key }; } return key; };

const board = figma.createAutoLayout('VERTICAL', { name: FRAME });
board.fills = [paint('color/canvas')];
pad(board, 'space/7', 'space/7'); bind(board, 'itemSpacing', 'space/7');
let maxX = 0; for (const n of page.children) if (n !== board) maxX = Math.max(maxX, n.x + n.width);
board.x = maxX ? maxX + 200 : 0; board.y = 0;
board.appendChild(await text(DATA.name + ' components', ['Display', 'Heading'], 'color/ink', 'Title'));
board.appendChild(await text('Every colour, size, gap, corner and font here is a variable from the ' + DATA.name + ' collection. Change a variable and every instance follows.', ['Body'], 'color/ink-2', 'Intro'));
const section = async (title, set, note) => {
  const s = figma.createAutoLayout('VERTICAL', { name: title }); s.fills = []; bind(s, 'itemSpacing', 'space/4');
  board.appendChild(s);
  s.appendChild(await text(title, ['Heading'], 'color/ink', title + ' title'));
  if (note) s.appendChild(await text(note, ['Body'], 'color/ink-2', title + ' note'));
  s.appendChild(set);
  // A caption above every variant ("Primary · Hover"), so the states can be told apart at a glance.
  if (set.type === 'COMPONENT_SET') for (const v of set.children) {
    const t = await text(v.name.split(', ').map((p) => p.split('=')[1]).join(' · '), ['Label'], 'color/ink-2', 'Caption');
    s.appendChild(t); t.layoutPositioning = 'ABSOLUTE';
    t.x = set.x + v.x; t.y = set.y + v.y - t.height - 6;
  }
};

// Readability: every text in every variant is checked against what is behind it. Text below 4.5:1
// (3:1 for large text) is switched to the brand's ink, dark grey or white, and reported.
const byId = Object.fromEntries(Object.values(byName).map((v) => [v.id, v]));
const resolve = (v) => { let x = v && v.valuesByMode[modeId], n = 0; while (x && x.type === 'VARIABLE_ALIAS' && n++ < 10) { const t = byId[x.id]; x = t && t.valuesByMode[modeId]; } return x; };
const colourOf = (node) => { const f = (node.fills || []).find((p) => p.type === 'SOLID' && p.visible !== false); if (!f) return null; const b = f.boundVariables && f.boundVariables.color; return b ? resolve(byId[b.id]) : f.color; };
const lum = (c) => { const f = (x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
const ratio = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
report.readability = { checked: 0, fixed: [] };
const readable = (root) => {
  for (const t of root.findAllWithCriteria({ types: ['TEXT'] })) {
    if (t.name === 'Caption') continue;
    let bg = null; for (let n = t.parent; n && !bg; n = n === root ? null : n.parent) bg = colourOf(n);
    bg = bg || resolve(V('color/canvas'));
    const fg = colourOf(t); if (!fg || !bg) continue;
    report.readability.checked++;
    const big = t.fontSize >= 24 || (t.fontSize >= 18.66 && /bold|black|heavy/i.test(t.fontName.style));
    const need = big ? 3 : 4.5, r = ratio(fg, bg);
    if (r >= need) continue;
    // The gentlest colour that passes (so a light placeholder becomes dark grey, not black); the strongest if none passes.
    const cands = ['color/ink', 'color/ink-2', 'color/canvas', 'color/on-brand'].filter(V).map((n) => [n, ratio(resolve(V(n)), bg)]);
    const best = cands.filter((c) => c[1] >= need).sort((a, b) => a[1] - b[1])[0] || cands.sort((a, b) => b[1] - a[1])[0];
    t.fills = [paint(best[0])];
    let owner = t.parent; while (owner && owner.type !== 'COMPONENT') owner = owner.parent;
    report.readability.fixed.push((owner ? owner.parent.name + ' ' + owner.name : t.name) + ': ' + r.toFixed(2) + ':1, text set to ' + best[0] + ' (' + best[1].toFixed(2) + ':1)');
  }
};

// Button: Variant x State
const BTN = [['Primary', 'component/button-bg', 'component/button-text', 'component/button-bg-hover'], ['Secondary', null, 'color/ink', 'color/surface'], ['Danger', 'component/danger-bg', 'color/on-error', 'color/error-text']];
const btns = [];
for (const [variant, bg, fg, hover] of BTN) for (const state of ['Default', 'Hover', 'Pressed', 'Focus', 'Disabled']) {
  const c = comp('Variant=' + variant + ', State=' + state);
  pad(c, 'space/5', 'space/4'); bind(c, 'itemSpacing', 'space/2'); radius(c, 'component/button-radius');
  // Disabled is a quiet grey with dark-grey text: clearly off, still readable (fading the whole button made it unreadable).
  const off = state === 'Disabled';
  const fill = off ? 'color/line' : state === 'Hover' || state === 'Pressed' ? hover : bg;
  c.fills = fill ? [paint(fill)] : [];
  if (variant === 'Secondary' && !off) { c.strokes = [paint('color/line-strong')]; c.strokeWeight = 1.5; }
  if (state === 'Pressed') c.effects = [{ type: 'INNER_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.22 }, offset: { x: 0, y: 2 }, radius: 3, spread: 0, visible: true, blendMode: 'NORMAL' }];
  if (state === 'Focus') { c.strokes = [paint('component/focus-ring')]; c.strokeWeight = 3; c.strokeAlign = 'OUTSIDE'; }
  c.appendChild(await text(DATA.labels.primary, ['Body'], off ? 'color/ink-2' : fg, 'Label'));
  c.children[0].fontName = fontFor('body', 600);
  btns.push(c);
}
const btnSet = figma.combineAsVariants(btns, board); btnSet.name = 'Button'; setLayout(btnSet, 5);
linkText(btnSet, 'Label', DATA.labels.primary);
btnSet.description = 'The main action. Primary uses the accent and is kept for the one most important action on a screen; Secondary for the rest; Danger for actions that delete or cannot be undone.';
await section('Button', btnSet, 'Primary for the one main action. Hover uses button-bg-hover, pressed adds an inset shadow, focus shows the focus ring, disabled turns grey.');
report.components.push('Button (' + btns.length + ' variants)');

// Tag: Status
const tags = [];
for (const [key, label] of DATA.status) {
  const c = comp('Status=' + label); // the brand's own word (Paid, Pending...), so the variant picker reads plainly
  pad(c, 'space/3', 'space/1'); radius(c, 'component/tag-radius');
  c.fills = [paint('color/' + key + '-bg')]; c.strokes = [paint('color/' + key + '-border')]; c.strokeWeight = 1;
  c.appendChild(await text(label, ['Label'], 'color/' + key + '-text', 'Label'));
  tags.push(c);
}
const tagSet = figma.combineAsVariants(tags, board); tagSet.name = 'Tag'; setLayout(tagSet, DATA.status.length);
// No shared Label property: each status keeps its own word (Paid, Pending...); pick it with the Status variant.
tagSet.description = 'Shows a status in words and colour together, never colour alone.';
await section('Tag', tagSet);
report.components.push('Tag (' + tags.length + ' variants)');

// Input: State
const inputs = [];
for (const state of ['Default', 'Focus', 'Error', 'Disabled']) {
  const c = comp('State=' + state, 'VERTICAL'); c.counterAxisAlignItems = 'MIN'; bind(c, 'itemSpacing', 'space/2');
  c.appendChild(await text(DATA.labels.field, ['Small', 'Body'], 'color/ink', 'Label'));
  const box = figma.createAutoLayout('HORIZONTAL', { name: 'Field' });
  c.appendChild(box); box.resize(280, 48); box.layoutSizingVertical = 'FIXED'; box.counterAxisAlignItems = 'CENTER';
  pad(box, 'space/4', 'space/3'); radius(box, 'component/input-radius');
  box.fills = [paint(state === 'Disabled' ? 'color/surface' : 'component/input-bg')];
  box.strokes = [paint(state === 'Focus' ? 'component/input-border-focus' : state === 'Error' ? 'color/error' : state === 'Disabled' ? 'color/line' : 'component/input-border')];
  box.strokeWeight = state === 'Focus' ? 2 : 1.5;
  box.appendChild(await text(DATA.labels.placeholder, ['Body'], 'color/ink-3', 'Value'));
  if (state === 'Error') c.appendChild(await text(DATA.labels.error, ['Small', 'Body'], 'color/error-text', 'Help'));
  inputs.push(c);
}
const inSet = figma.combineAsVariants(inputs, board); inSet.name = 'Input'; setLayout(inSet, 2);
linkText(inSet, 'Label', DATA.labels.field);
inSet.description = 'A labelled text field. The label sits above, always visible; errors say what to do next.';
await section('Input', inSet);
report.components.push('Input (' + inputs.length + ' variants)');

// Card
const card = comp('Card', 'VERTICAL'); card.counterAxisAlignItems = 'MIN'; card.counterAxisSizingMode = 'FIXED'; card.resize(320, 100);
card.fills = [paint('component/card-bg')]; card.strokes = [paint('component/card-border')]; card.strokeWeight = 1;
radius(card, 'component/card-radius'); pad(card, 'space/6', 'space/6'); bind(card, 'itemSpacing', 'space/3');
if (ES['2']) await card.setEffectStyleIdAsync(ES['2'].id);
const ct = await text(DATA.labels.cardTitle, ['Heading'], 'color/ink', 'Title');
const cb = await text(DATA.labels.cardBody, ['Body'], 'color/ink-2', 'Body');
card.appendChild(ct); card.appendChild(cb); cb.layoutSizingHorizontal = 'FILL'; cb.textAutoResize = 'HEIGHT';
const ck = card.addComponentProperty('Title', 'TEXT', DATA.labels.cardTitle), bk = card.addComponentProperty('Body', 'TEXT', DATA.labels.cardBody);
ct.componentPropertyReferences = { characters: ck }; cb.componentPropertyReferences = { characters: bk };
card.description = 'A container for one idea. Card background, border and corners come from the component tokens; shadow/2 lifts it.';
board.appendChild(card);
await section('Card', card);
report.components.push('Card');

readable(board);
report.page = page.id; report.board = board.id;
report.collection = DATA.name + ' (' + col.variableIds.length + ' variables)';
return report;
