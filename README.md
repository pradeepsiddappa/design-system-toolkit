# Design System Toolkit

Your logo in, your design system out.

A free plugin for Claude Code that turns your logo and brand notes into a full design system, opening on one home page with a menu to every part: brand guidelines, a playbook, a decisions page that explains every choice to designers and developers, working components with their states, slides, a one-page summary, a first-day page, a brief any AI can follow to make on-brand work, and a Figma library with variables, styles and components.

You answer a few questions. The AI writes two small files. Fixed templates do the design, so the result looks finished, and every page checks its own text is readable.

![The design system sites for the three sample brands: home, components and decisions](samples/preview.png)

**Version 1.1.1.** Watch it: [What's new in 1.1](https://youtu.be/kapx-6fZR4E) (1:46) or the [full walkthrough](https://youtu.be/ALMs2h-w1io) (3:43, recorded on 1.0). Every change is under [What's new](#whats-new).

## See it first

Three made-up brands come with the plugin. Their finished guidelines are in [`samples/`](samples/):

| Sample | What it is | Look |
|---|---|---|
| Dhanak | A UPI payment app | Deep indigo and marigold, app-like corners, Indian-language-ready fonts |
| Lumen Health | A family clinic | Soft and round, deep teal and calm blue |
| Fieldnote Studio | A research and design studio | Square, black and lime |

## Install (Claude Code)

From a terminal, in one step (Claude Code 2.1.292 or later):

```
claude plugin install ds-toolkit --marketplace pradeepsiddappa/design-system-toolkit
```

Or inside Claude Code:

```
/plugin marketplace add pradeepsiddappa/design-system-toolkit
/plugin install ds-toolkit@ds-toolkit
```

Then type `/ds-toolkit:setup`. To build a sample instead, type `/ds-toolkit:setup sample dhanak` (or `lumen-health`, `fieldnote-studio`).

You need Node 18 or later (Claude Code already does). Google Chrome is used to save PDFs if you have it. Without it, open any page and use Print, then Save as PDF.

## What the wizard asks

1. **What to make.** Pick any of: guidelines, playbook and decisions, the component sheet, the quick set (one page, slides, onboarding), the AI files, the Figma library. The foundations and the home page are always included.
2. **Your logo.** Any format. A vector file (SVG, PDF, AI, EPS) is best. You confirm you own it.
3. **Your brand material.** A brand PDF, a deck, website text, notes, or nothing at all.
4. **Confirm.** It shows the colours, fonts and voice it found, each tagged with where it came from. You accept or change them, and rewrite three sample lines in your own words.
5. **Build.** It checks everything, then makes the folder. At the end it offers a private link to share the site (a Claude artifact) and, if you chose it, builds the Figma library.

Add something later with `/ds-toolkit:setup add slides`.

## What you get

```
my-design-system/
  START-HERE.md
  index.html     the design system home: one site with a side menu, every part on its own page
  icons/         a starter set of icons as SVG files, in your brand's ink
  foundations/   tokens.css (in three layers), tokens.json, tokens.dtcg.json (W3C format), brand.js, your logo
  guidelines/    guidelines, playbook and decisions, as web pages and PDFs
  components/    components.css and a live component sheet, with states and when to use each
  quick/         one-page summary, six slides, onboarding page
  ai/            agent-brief.md and voice.md, for any AI making an asset
  figma/         build-library.js, the script Claude runs to build your Figma library
  checks/        CHECKLIST.md
  artifact.html  the site as one page, for sharing as a Claude artifact link
```

- **Components** come styled in your brand: buttons, fields, dropdowns, checkboxes, switches, tags, cards, notes, navigation, tabs, tables, avatars, toasts and dialogs.
- **One source.** Every page reads `tokens.css` (the values) and `brand.js` (the words). Change a colour once and everything follows.
- **Readable by rule.** Every piece of text must reach 4.5:1 contrast on what is behind it (3:1 for large text). The pages fix coloured words that fall short, and say so.
- **Status colours that behave.** Success, warning, error and info come from your brand, each with a light background, text and border worked out for you. Warning always takes dark text, only the error colour marks danger, and a destructive button is included. If one of your brand colours looks like a status colour, the checks say so.
- **Every colour has a reason.** The colour page says why each brand colour was chosen, in one line, and where that reason came from, so "why this blue?" always has an answer.
- **Honest.** Every value says where it came from: "From you", "Extracted" from your logo or material, "Proposed" by the AI, an "Assumption" or a toolkit "Default". Anything not from you stays tagged until you decide. Nothing about your business is invented: gaps are listed instead.

## Your design system in Figma

Two ways, depending on what you have:

- **With the Figma connection in Claude Code** (pick "Figma library" in step 1): the wizard asks for a link to a Figma Design file you can edit and builds, in one go, a variable collection named after your brand (each colour, size and font only offered where it fits, with its CSS name shown to developers), text styles, shadow styles, and a Components page with Button, Tag, Input and Card and their states (hover, pressed, focus, disabled, error). Every component is drawn from the variables, so changing a colour changes them all. Sign in to Figma once with `/mcp`. The free Figma plan limits how many requests Claude can make a day; one build fits easily.
- **Without it:** in any Figma Design file, open Variables, choose Import and pick `foundations/tokens.dtcg.json`. Colours, fonts, sizes, spacing, corners and breakpoints come in as variables, linked in three layers. Shadows stay out (Figma variables cannot hold them): make them as effect styles from the Decisions page.

## Share it

Open `index.html` by double-clicking it: the whole site works from the folder, no server needed. To send it to someone, zip the folder, or say yes when the wizard offers a private Claude artifact link (you choose who can open it from its Share menu).

## Where AI is used, and where it is not

| Who | Does what |
|---|---|
| **The AI** (Claude, or the AI you use) | Reads your logo and notes. Drafts the colours, fonts, voice and rules into two small files, tagging each value with where it came from. Proposes fixes when something fails a check |
| **The toolkit** (no AI) | Fixed templates lay out every page, the same way every time. Scripts check the files, contrast and copy, and print the PDFs |
| **You** | Confirm you own the logo. Accept or change every value. Rewrite three lines in your own words. Decide anything still marked "Extracted", "Proposed" or "Assumption" |

The AI drafts. The toolkit builds and checks. You decide.

## After set-up: just ask

Once your design system exists, ask for anything on brand with the second command:

```
/ds-toolkit:make an Instagram post about our new split-the-bill feature
/ds-toolkit:make a YouTube thumbnail for "How to spot a fake payment request"
/ds-toolkit:make an A4 poster for a shop counter with a space for the QR code
```

See what it made for the Dhanak sample in [`samples/made-with-make/`](samples/made-with-make/).

It reads your brief, voice and tokens, makes the asset as an HTML file in `assets/`, checks readability, colours and words, and saves a PNG. Formats it knows: square, portrait and story posts, LinkedIn posts and banners, YouTube thumbnails, slides, emails, web page sections, app screens, posters and business cards.

## Use it for

| Job | What to do |
|---|---|
| Start a brand from a logo | `/ds-toolkit:setup` |
| Only need slides for a pitch | Pick the quick set in step 1 |
| Make a social post on brand | "Read ai/agent-brief.md and make an Instagram post about splitting the bill" |
| Hand off to a developer | Give them `foundations/tokens.css` and `components/components.css` |
| Hand off to a designer | Build the Figma library, or import `foundations/tokens.dtcg.json` into Figma |
| Change a brand colour | Edit one line in `tokens.css`, then reopen the pages |
| Welcome a new teammate | Send them `quick/onboarding.html` |
| Do it for clients | One folder per client, same steps |

## Other AIs (Claude app, ChatGPT, Gemini)

The quickest way: copy [`PROMPT.md`](PROMPT.md) into a new chat. It runs the same wizard and gives you the two files at the end. Then follow step 3 below.

Or, with the full wizard file:

1. Start a chat. Attach `plugin/skills/setup/SKILL.md`, `plugin/skills/setup/reference/brand-js-guide.md`, and `tokens.css` and `brand.js` from one example in `plugin/skills/setup/examples/`.
2. Say: "Follow SKILL.md with my logo and brand material. At the build step, give me the finished tokens.css and brand.js instead of running the script."
3. Copy `plugin/skills/setup/kit/` and name the copy `my-design-system`. Make a `foundations` folder inside it, and put the two files and a `logo` folder with your logo in it.
4. Open `my-design-system/guidelines/guidelines.html` in a browser.

## What it runs, reads and sends

So you know exactly what happens on your computer:

- **It reads only what you give it:** your logo, any brand notes or files you attach, and the design system folder it makes. It does not read anything else on your computer.
- **It writes only inside your design system folder** (by default `./my-design-system`): the two source files, the pages, the PDFs and the assets you ask for.
- **It runs two small Node.js scripts that come with it,** with no packages to install: `generate.mjs` builds and checks your folder, and `snap.mjs` checks a single asset and saves a picture of it.
- **It opens Google Chrome on your computer, in the background,** if you have it installed, to print the PDFs and take the pictures. Without Chrome, everything else still works and you print from your browser instead.
- **Only if you choose the Figma library,** it uses your own Figma connection in Claude Code to write to the one Figma file you give it, and nowhere else.
- **Its pages load fonts from Google Fonts** (fonts.googleapis.com and fonts.gstatic.com), as any web page using Google Fonts does. That is the only network request the pages make.
- **It sends nothing anywhere else.** There is no tracking, no account and no data collection. Your logo and notes go only to the AI you are already using, under your own account.

## What's new

| Version | Date | What changed |
|---|---|---|
| 1.1.1 | 2 Dec 2026 | The setup writes every line of brand copy for your brand, and the build stops if a line repeats a sample brand's words. |
| 1.1 | 2 Dec 2026 | One design system site (index.html) with every page. A decisions page: every choice, why it was made, and the token to use. Three token layers: primitives, roles, component tokens. Every component with its states, when to use it and when not to. A Figma library: variables, text styles and components (with the Figma connection), or import tokens.dtcg.json yourself. |
| 1.0.3 | 20 Nov 2026 | Accent words on dark backgrounds can use a lighter colour the brand picks, so they stay readable. |
| 1.0.2 | 19 Nov 2026 | A reason for each colour, swatches that lead with the colour's name, and status colours (success, warning, error, info) with readable shades. |
| 1.0 | 18 Nov 2026 | First release: from a logo and a few notes to tokens, brand guidelines, a component sheet, slides and on-brand assets. |

To update an installed copy: `claude plugin marketplace update ds-toolkit`, then `claude plugin update ds-toolkit@ds-toolkit`. If you installed before 2 Dec 2026, the marketplace had another name: remove it with `/plugin marketplace remove designers-who-build`, then install again as above.

## Help

Questions and problems: open an issue on this repository.

Made by Pradeep Siddappa, [Designers Who Build](https://designerswhobuild.in). The sample brands are invented. Fonts load from Google Fonts under their own licences: check them for your brand.

## Licence

MIT. See [LICENSE](LICENSE).
