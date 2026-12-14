# Cull

**Free photo culling in your browser.** Open a folder of JPEGs, step through them one at a time with a game controller or keyboard, and keep the good ones. Nothing is uploaded: everything runs on your own computer.

Live site: https://cull-photos.netlify.app

## Features

- **One photo at a time, full screen.** Left/right to move, hold to fly through bursts.
- **Keep with one button.** In Chrome/Edge, keepers are **copied** into a `Keepers` folder next to your photos. Originals are never moved, renamed or deleted.
- **Game controller support.** Xbox and PlayStation pads (USB or Bluetooth), with matching button icons and rumble. Everything also works from the keyboard.
- **100% zoom** to check focus, with optional "sticky" zoom for bursts.
- **Start screen** with a fast thumbnail grid grouped by day, and resume where you left off.
- **Private.** No uploads, no analytics, no cookies, no accounts. A strict Content-Security-Policy stops the page from talking to any other site.
- **Installable PWA** that works offline after the first visit.

## Browser support

| Browser | Mode |
|---|---|
| Chrome, Edge (desktop) | **Full mode:** keepers are copied into a `Keepers` folder (File System Access API) |
| Firefox, Safari (desktop) | **Basic mode:** pick a folder with the file picker, then download keepers as a zip |
| Phones and tablets | Not supported (shows a "copy link" screen) |

## Controls

| Controller (Xbox / PlayStation) | Keyboard | Action |
|---|---|---|
| D-pad ←/→ or left stick | ← / → | Previous / next (hold to speed up) |
| A / ✕ | Space | Keep |
| B / ○ | Backspace | Unkeep (removes only the copy in Keepers) |
| Y / △ | Z | 100% zoom. Pan with the right stick, WASD or by dragging |
| X / □ | F | Filmstrip |
| LB / RB (L1 / R1) | PgUp / PgDn | Back / forward 10 |
| LT / RT (L2 / R2) | , / . | Previous / next keeper |
| Menu / Options | Esc | Menu |
| View / Share | I | Info overlay on/off |

## Run locally

Needs [Node.js](https://nodejs.org/) 20 or newer.

```powershell
npm install
npm run dev       # http://localhost:5200/ (the app is at /app/)
npm run build     # production build into dist/
npm run preview   # serve the build at http://localhost:5201/
npm run images    # regenerate icons and the social image in public/
```

## Project layout

- `index.html`, `about/`, `privacy/`: static landing, About and Privacy pages (styles in `src/site/`)
- `app/index.html` + `src/`: the React app
- `site.config.ts`: site URL, GitHub URL and the Google Search Console verification code
- `vite.config.ts`: multi-page build; also writes `sitemap.xml`, `robots.txt` and the service worker (`src/sw-template.js`)
- `netlify.toml`: Netlify build, redirects, security and caching headers

## How it stores things

- Progress (position and keepers) is saved per folder in IndexedDB in your browser. In full mode the `Keepers` folder on disk is the source of truth.
- If `Keepers` already contains a *different* file with the same name, the keep is skipped and nothing is overwritten.
- Thumbnails are made in Web Workers and cached in IndexedDB, so reopening a folder is instant.
