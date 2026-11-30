# unkernel.dev — reverse-engineering and reconstruction report

Date: 2026-11-30

## 1. What the original website is

`https://unkernel.dev/` is not a conventional marketing page. It is an interactive
desktop-like web app that boots a **real ARM64 Linux kernel compiled to WebAssembly**
and presents a working shell inside a windowed desktop.

Observed on first load (Chrome 158, dark theme, 1440 × 900):

- Full-viewport photo wallpaper with a translucent dark film; the photo is chosen
  randomly on every load from Lorem Picsum (photographer credit bottom-right).
- A 30 px top bar: boot indicator / app name at left, a row of status applets
  (CPU, memory, data disk, network, display, sound, Bluetooth, serial, USB) and
  a Control Center button at right.
- A centred console window (`clamp(720px, 74vw, 1180px)` wide, ~84 % of the
  workspace tall), with terminal tabs (`con`), new-tab button, minimize,
  maximize and close controls. The window body has a blurred, glassy dark
  terminal background.
- Boot log printed in a monospace terminal: browser feature check, kernel WASM
  download/compile, initramfs, memory allocation, Debian (or Alpine) image,
  persistent data disk, then a pixel-art Pip logo and a shell prompt.
- A bottom dock pill with four tiles: Apps grid, Terminal, Settings, Docs.
- Live status: boot progress, uptime, resource meters, and a terminal that really
  accepts commands (`echo RECON_OK_42` was verified on both sites).

Discovered routes/sub-pages: `/` (the app), `/llms.txt`, `/licenses.md`,
`/manifest.webmanifest`, `/og.png`, `/reset.html`, `/vm-sw.js`, `/vm-ws.js`,
`/profile.html`, `/smp-probe.html`, `/distros/*`, and the external docs at
`docs.unkernel.dev`. The page's own HTML advertises the public MIT source at
`github.com/pithings/unkernel`; the deployed build reports commit `6f3b27b` and
release `v0.3.0-261129-61519ce`.

### Visual system

| Property | Observed value |
| --- | --- |
| Font | Geist Variable (UI), Geist Mono Variable (terminal), loaded locally via npm packages |
| Text | `#ededed` on dark; faint text `#7d7d7d`; muted greys via CSS variables |
| Surfaces | window title `rgb(22,22,22)`; terminal body `rgba(8,8,8,.6)` with backdrop blur |
| Lines | `rgb(54,54,54)` window border; radius 9–10 px; dock radius 17 px |
| Top bar | height 30 px, z-index 21, dark translucent |
| Workspace | inset by top bar; console centred by CSS grid |
| Dock | fixed footer 60 px tall, pill 186 × 55 px at 1440 px, 4 × 40 px tiles |
| Accent | green `[ OK ]` boot markers; magenta prompt; subtle focus rings |

### Interactions found

- Dock tiles toggle/focus their windows; Apps opens a searchable launcher with
  folders (AI, Tools, Runtimes, Servers, Linux, Browsers, Desktop, Games, Media,
  Graphics) and keyboard navigation (`↵`, arrows, `Esc`, Ctrl-A shortcuts).
- Settings opens a window with 13 tabs (Machine, Distro, Storage, Network,
  Display and sound, Serial ports, Bluetooth, USB devices, Desktop, Session,
  Keyboard, About). Machine has CPU/memory sliders, Worker thread / JIT /
  Verbose boot checkboxes and a kernel command line. Desktop has theme,
  wallpaper, dim, blur and console options.
- Docs opens a large window with an embedded, theme-matched docs iframe.
- Top-bar applets show live popovers; Control Center has Settings, System,
  Kernel log, Keyboard shortcuts, About, Suspend and Reboot.
- Terminal supports tabs (`Ctrl-A n`), a new window (`Ctrl-A N`), minimize,
  maximize/restore, close, and an on-screen mobile key row.
- Escape closes overlays/dialogs; window Close buttons close windows.
- Responsive: below 640 px (or coarse pointer) the window becomes edge-to-edge,
  the title strip grows to 40 px, the app enters "compact" mode, the top bar
  shows only essential icons, and the console hides after boot unless touched.

## 2. Reconstruction strategy

The page itself links its public source, and the source is MIT-licensed for the
web app (GPL-2.0 for the kernel). The deployed build hash matches the repository
HEAD (`6f3b27b`, release `v0.3.0-261129-61519ce`). Re-implementing a real
Linux-in-WASM desktop from scratch would not reproduce the observed behaviour,
so the reconstruction uses that **public upstream source as its base** — the
highest-fidelity "reuse of publicly available assets" available. The project
lives in `unkernel-dev/`.

Mapping:

| Original | Local implementation |
| --- | --- |
| Static first-paint desktop | `web/index.html` + inline critical CSS (unchanged upstream) |
| React UI, WM, dock, top bar | `web/src/components/*`, `web/src/wm.ts`, `web/src/dock*.ts`, `web/src/desktop.ts` |
| Terminal | `web/src/terminals.ts`, `web/src/wterms.ts` + `@wterm/dom` |
| Boot and kernel | `web/src/boot.ts`, `web/src/sdk.ts`, `js/` SDK, WASM from public release mirror |
| Wallpapers/themes | `web/src/desktop.ts`, `web/src/style.css`, random Lorem Picsum photo |
| Docs window | `web/src/docs.ts` + `docs.unkernel.dev` iframe |
| Settings | `web/src/components/applets/*`, `web/src/prefs.ts` |
| Public assets | `assets/logo.svg`, `web/public/{og.png,icon-*.png,manifest.webmanifest,llms.txt,vm-sw.js,vm-ws.js,reset.html}` |
| Fonts | npm `@fontsource-variable/geist`, `@fontsource-variable/geist-mono` |
| Build/serve | Vite 8 + Nitro; `npx pnpm@12.14.0 -C web dev` (port 8080) |

One local fix was added: `web/public/assets/logo.svg` is a copy of the root
`assets/logo.svg`, so the favicon also resolves in dev mode (the production
build hashes it automatically). No other source behaviour was changed.

## 3. Validation performed

Chrome 158 headless with JSPI, identical viewports for both sites:

| Check | Original | Local |
| --- | --- | --- |
| Boots to `data-state="running"` | yes | yes |
| Terminal `echo RECON_OK_42` appears in output | yes | yes |
| Apps grid opens / closes with Esc | yes | yes |
| Settings window + Desktop tab | yes | yes |
| Docs window opens / closes | yes | yes |
| Terminal maximize → restore | yes | yes |
| Control Center menu | yes | yes |
| New terminal tab button | yes | yes |
| Console errors / failed requests | none | none after favicon fix |
| Production build (`vite build` + Nitro node server, port 3000) | n/a | boots and passes the same interaction suite |

Screenshots at 1440 × 900, 1280 × 800 and 390 × 844 are in this `recon/`
folder (`original2-*`, `local-*`, plus interaction captures). Layout geometry
and computed styles were compared at 1440 px: window `187,84,1066×702`,
title strip 34 px, dock `627,842.5,186×55`, top bar 30 px — identical.

## 4. Remaining differences / limitations

- Boot timings differ run to run (e.g. 7.6 s vs 9.2 s), so terminal text is not
  pixel-identical. This is inherent to the real VM.
- The default wallpaper is a random photo on every load; two screenshots will
  have different backgrounds. Selecting a built-in preset makes them identical.
- Kernel WASM (4.2 MiB) and distro image (74.2 MiB Debian / 3.9 MiB Alpine) are
  fetched from the public release mirror on first load, so first boot needs
  network access. They are not generated locally.
- Browser needs WebAssembly JSPI (Chrome 137+ / modern Chromium).
- The production build was also exercised; if it is not present, `run-local.ps1`
  starts the Vite dev server, which is visually and functionally equivalent.

## 5. Run locally

```powershell
cd C:\Users\window\Desktop\Learning\unkernel-dev
.\run-local.ps1
# open http://localhost:8080/
```

Equivalent manual commands:

```powershell
npx -y pnpm@12.14.0 install
npx -y pnpm@12.14.0 -C web dev
```

Production build (also validated):

```powershell
npx -y pnpm@12.14.0 -C web build
$env:PORT = '3000'; node web/.output/server/index.mjs
# open http://localhost:3000/
```
