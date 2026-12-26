# Ink Calligraphy

A minimalist, 100% offline brush calligraphy and copybook practice studio on warm Xuan rice paper. Works on iPhone, iPad, Android phones and tablets, and desktop browsers — zero backend, zero login, zero ads, zero external CDNs.

> Planned GitHub Pages URL (awaiting single-line GH publisher release): `https://peterkuo.github.io/ink-calligraphy/`
> Shared Web App directory: `https://peterkuo.github.io/webApps/`

## Core features

- **Velocity & pressure brush engine**: Slow pauses pool richer ink with soft Xuan-paper bleed; fast flicks taper cleanly and break into organic flying-white (*feibai*) bristle streaks. Hardware stylus pressure (Apple Pencil / pen) blends automatically when available.
- **Copybook & practice grids**: Opens immediately on the classic `永` tracing guide inside a Mi grid. Switch between 10 classic practice characters (`永 水 心 靜 墨 和 春 福 龍 竹`), enter 1–4 custom characters, adjust tracing opacity, cycle **Mi / 9-Cell / Cross / Blank** grids, or play the built-in animated **永** Eight-Principles brush demo.
- **Brush studio**: 4 traditional ink tones (Rich Black, Sumi, Light Wash, Vermilion Seal), adjustable brush size, ink bleed, and flying-white dry-brush level with a live tapered preview stroke.
- **Lossless Undo / Redo & safe Clear**: Normalized vector stroke storage keeps memory light on iOS Safari and allows crisp resizing and high-resolution export. Clearing paper shows a 4.5-second **Undo** toast instead of a blocking dialog.
- **Artwork export, share & JSON backup**: Export a crisp 1200×1200 rice-paper PNG (optional grid and customizable vermilion chop seal), share via native Share API (with download + summary clipboard fallback), and export/restore your strokes as local JSON backups.
- **18 languages & RTL support**: Automatic detection from primary browser language (fallback to English), manual switcher inside Help (`?`), including Traditional Chinese, Simplified Chinese, Japanese, Korean, Arabic (RTL), and more.

## Keyboard shortcuts

- `Ctrl/⌘+Z`: Undo
- `Ctrl/⌘+Shift+Z` or `Ctrl+Y`: Redo
- `[` / `]`: Decrease / increase brush size
- `Ctrl/⌘+S`: Download offline single-file HTML
- `?`: Open Help
- `Esc`: Close open panel or dialog

## Privacy & page views

All strokes, brush settings, seal text, and JSON backups stay exclusively on your device (`localStorage` and files you download). On the official GitHub Pages site only, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/ink-calligraphy/` with a fixed title and random cache buster — excluding URL parameters, fragments, user strokes, and offline use.

## Updates and offline use

Browser tabs check for a new release when opened online. Installed home-screen apps keep a separate cached copy and update only when you tap **? → Check for updates and install**. Use **? → Download offline HTML** (or `Ctrl/⌘+S`) to save a fixed standalone HTML file that never updates itself.

For iPhone and iPad, open in Safari and choose **Share → Add to Home Screen → Add**. For Android, open in Chrome and choose **⋮ → Install** or **Add to Home screen**.

## Development

Requires Node.js 22.15+ (tested on Node 24) and Git.

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Fill and maintain all 18 localized directory labels in `tools/directory-names.json`. Never commit credentials or personal data.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
