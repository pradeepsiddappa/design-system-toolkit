# The two files

Everything in a design system is drawn from two files in `foundations/`. Copy the shape of one of the brands in `examples/` exactly, then change the contents.

## tokens.css: the values

CSS variables on `:root`. Keep every name the example uses, because the templates and `components.css` read them by name.

Optional, added by the generator with starting values when missing: shadows `--ds-shadow-1` (cards at rest), `--ds-shadow-2` (menus and toasts) and `--ds-shadow-3` (dialogs), tinted with the ink colour, and breakpoints `--ds-bp-phone` (390px), `--ds-bp-tablet` (768px) and `--ds-bp-desktop` (1280px). Set any of them yourself to override.

**Dark theme (off in this version).** Only when the brand writes its own `[data-theme="dark"]` block, or the generator runs with `--dark`, the generator works out a dark theme from the light values (the ink becomes the ground, the canvas becomes the text, the accent is lightened only if it stops standing out, status shades are recomputed) and writes it as a `[data-theme="dark"]` block. To choose your own dark values, add your own `[data-theme="dark"] { ... }` block in tokens.css: anything you set there wins. Hex values only, so they can be checked.

**Component tokens.** The third token layer: `--ds-button-bg`, `--ds-button-text`, `--ds-input-border`, `--ds-card-radius` and others, each pointing at a role (`var(--ds-accent)` and so on). The generator adds them; set one yourself to change a single component.

| Required | What it is |
|---|---|
| `--ds-canvas` | Page background |
| `--ds-surface` | Panels and section bands, a step off the canvas |
| `--ds-line` | Hairline borders |
| `--ds-ink` | Main text. Must reach 4.5:1 on the canvas |
| `--ds-ink-2` | Secondary text |
| `--ds-brand` | The colour that carries covers, bands, headers and the brand card. Often the darkest brand colour |
| `--ds-accent` | The one action colour: primary buttons and links |
| `--ds-font-display`, `--ds-font-body`, `--ds-font-label` | Three font stacks, each with a fallback |

Status colours: `--ds-ok`, `--ds-warn`, `--ds-error`, `--ds-info`, chosen for the brand. Warning must take dark text at 4.5:1 or more. The generator adds `--ds-<status>-bg`, `-text`, `-border` and `--ds-on-<status>` at the end of tokens.css, in a block it rewrites on every run; set any of them above that block to override. Components: `ds-btn--danger` is the destructive button, in the error colour only.

Also expected (the examples have them): `--ds-on-brand` and `--ds-on-accent` (text on those colours, such as `#FFFFFF`, or black on a light accent), `--ds-line-strong`, `--ds-ink-3`, `--ds-accent-deep` (accent hover), `--ds-accent-on-dark` (optional: the brand's colour for accent words on dark grounds, when the accent itself is too faint there; the documents and assets use it before brightening the accent; it must reach 4.5:1 on `--ds-brand`), `--ds-c1` to `--ds-c6` (palette, as many as the brand has), `--ds-ok`, `--ds-warn`, `--ds-error`, `--ds-info`, the type scale (`--ds-size-*`), weights, tracking, radius (`--ds-radius-card`, `-button`, `-input`, `-tag`), space (`--ds-space-1` upwards) and motion.

- Colours are hex values (`#RRGGBB`), so they can be checked.
- `--ds-gradient` is optional. Delete it if the brand has no gradient. Write its colours as hex, not `var()`.
- Load web fonts with one `@import` at the top of the file.
- Palette colours become the chapter colours in the documents, in order. Two to six is right.

## brand.js: the words and rules

One object, `window.DS`. Plain text only: no HTML. Two marks are allowed: `` `code` `` and `*accent phrase*` (shown in the accent or gradient).

| Field | What goes in it | Required |
|---|---|---|
| `meta` | `name`, `short`, `domain`, `version`, `updated`, `owner`, `status`, `style` (`tinted` by default; also `editorial`, `ink`, `bold`, `calm`), `paper` (`white` by default; `canvas` prints documents on the brand canvas colour) | name |
| `logo` | `file` (path inside foundations), `onDark`, `onDarkGround`, `alt`, `wordmark`, `description`, `clearSpace`, `minMark`, `minLockup`, `rules[]`, `src` | file |
| `identity` | `positioning`, `essence`, `notThis[]`, `belief`, `promise`, `src` | positioning |
| `traits[]` | `{ name, means, isNot, example }`, three to five | yes |
| `pillars[]` | `{ name, covers, src }` | no |
| `voice` | `oneLine`, `weAre[[are, areNot]]`, `tone[[context, tone, example]]`, `rules[]`, `banned[]`, `samples[{ channel, copy, src }]` | oneLine, rules |
| `copy` | Lines used in the sample screens and posts: `heroHeadline`, `heroLede`, `primaryAction`, `secondaryAction`, `navLinks[]`, `cards[[label, title]]`, `socialLine`, `cardTitle`, `cardLine`, `emailSubject`, `emailBody`, `emailAction`, `emptyState`, `emptyAction`, `formTitle`, `formAction`, `error`, `footer`, `bannerLine` | yes |
| `graphics` | `{ motif, why, photos[], src }`. `motif` is `arcs`, `blobs`, `grid`, `dots`, `stripes`, `rays` or `none`: decorative backgrounds drawn from the palette for posts, covers and banners, kept away from text. `photos` are paths inside foundations, such as `images/shop.jpg`, used on announcement posts | no (default `blobs`) |
| `colors[]` | `{ token, name, role, group, src, note, why, whySrc }`. `group` is `brand`, `ground`, `text`, `palette` or `status`. `role` is the colour's job in about six words ("The pay button", "Failed or destructive"); it shows as a sentence under the colour name, so put longer guidance in `colorRules`. Every token named here must be set in tokens.css. `why` is one plain line on why this colour, for every `brand` and `palette` colour except `default` ones: where it comes from (the logo, the material, the owner) and the job that makes it right. `whySrc` tags the reason itself, like `src` (the owner may confirm a colour but not the reason the AI gave). Never invent history: no dates, research or meanings the material does not state | yes |
| `colorRules` | `ratio`, `accent`, `gradient`, `documents` | no |
| `contrast[]` | Pairs to check: `[foreground, background]`, tokens or hex | yes |
| `fixes[]` | `{ token, current, proposed, why, src }` for colours that fail | no |
| `type[]` | `{ role, token, family, weights, use, src }`, one per font token | yes |
| `typeScale[]` | `{ name, token, font, line, weight }`, `font` is `display`, `body` or `label` | yes |
| `typeRules[]`, `layout[]`, `surfaces`, `elevation`, `motion[]`, `icons`, `imagery[]` | As in the example | no |
| `components` | One rule each for `buttons`, `cards`, `inputs`, `tags`, `nav` | no |
| `componentUsage` | Optional overrides for the components page, `{ <key>: { use, avoid } }`, keys `buttons`, `danger`, `fields`, `choices`, `tags`, `cards`, `notes`, `nav`, `table`, `dialog`. Without them the page shows the toolkit's own lines | no |
| `rationale` | Why the system is built this way, for the decisions page: `{ <key>: { text, src } }`, keys `type`, `space`, `radius`, `elevation`, `motion`, `layout`, `buttons`, `status`, `dark`, `layers`. One plain line each, from the material or the owner only. A missing key shows the toolkit's reason, tagged Default | no |
| `accessibility[]`, `darkMode`, `governance[]`, `recipes[]` | As in the example | no |
| `playbook` | One entry per channel (`website`, `social`, `product`, `email`, `documents`, `print`), each `{ lede, rules[] }` | no |
| `gaps[]`, `decisions[]` | Plain sentences: what the material does not say, and what the owner must decide | gaps |
| `sources[]` | Pairs `[source, usedFor]`, such as `['about-us.txt', 'Voice and positioning']` | no |
| `confirmations` | `ownsLogo`, `fontLicencesChecked`, `voiceLinesRewritten` (a number). Set only from the owner's own answers | yes |

## Source tags

Every value that could be wrong carries `src`:

| Tag | Shown as | Use when |
|---|---|---|
| `buyer` | From you | The owner gave it or chose it |
| `extracted` | Extracted | You read it from the logo or material |
| `default` | Default | A toolkit starting value |
| `assumption` | Assumption | The material is silent |
| `proposed` | Proposed | Your recommendation, waiting for a decision |

## Readability rule

Every piece of text must reach 4.5:1 against what is behind it, or 3:1 for large text (24px, or 19px bold). This covers accent phrases, coloured words, labels and text on brand colours, not only body copy. The templates enforce it as they draw: a coloured word that falls short is darkened on light grounds or lightened on dark grounds until it passes. A light accent (such as lime) is shown as a highlight behind dark text. When you choose colours, aim to pass without these fixes: set `--ds-on-brand` and `--ds-on-accent`, and check the accent on both the canvas and the brand colour.

## Hard fails (the generator stops)

- A required token is missing, or `brand.js` names a token that `tokens.css` does not set.
- No brand name, or the logo file is not where `logo.file` says.
- The owner has not confirmed they own the logo, or checked the font licences.
- Fewer than three voice lines were rewritten by the owner.
- Body text (ink on canvas) is under 4.5:1.

Everything else is a note for the owner to decide.

## Your own words, not the sample's

The examples show the shape of `brand.js`. Their sentences belong to their brands: Dhanak's "No money left your account" makes no sense for a clinic or a café. Write every `identity`, `traits`, `pillars`, `voice`, `copy`, `playbook` and `graphics` line for the brand you are building. The generator checks this: a run of six words that matches one sample's wording is a hard fail (phrases every sample shares, and `voice.rules` and `banned`, are not checked).
