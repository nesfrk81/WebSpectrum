# WebSpectrum

Web-based music spectrum visualizer that runs on GitHub Pages as a PWA. Visualize live audio from a microphone, browser tab, or system audio (Chrome/Edge), and optionally cast the visualizer to a TV via a custom Chromecast receiver.

See [PRD.md](./PRD.md) for full product requirements.

## Features

- Bar frequency spectrum visualizer with 3 themes
- Audio inputs: microphone, browser tab audio, computer/system audio
- Installable PWA with offline app shell
- Chromecast custom receiver that renders the spectrum on TV
- No backend — all processing happens in the browser

## Quick start

```bash
npm install
npm run dev
```

Open the URL shown in the terminal (usually `http://localhost:5173/WebSpectrum/`).

## Build

```bash
npm run build
npm run preview
```

## GitHub Pages deployment

1. Push this repository to GitHub.
2. Enable GitHub Pages from **Settings → Pages → GitHub Actions**.
3. Push to `main` — the workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds and deploys `dist/`.
4. The app will be available at `https://<username>.github.io/WebSpectrum/`.

If your repository name differs, update `base` in [`vite.config.ts`](vite.config.ts) and the manifest paths.

## Chromecast setup

Cast requires a one-time Google Cast Developer Console registration.

1. Deploy the app to GitHub Pages first so the receiver URL is live over HTTPS.
2. Go to [Google Cast SDK Developer Console](https://cast.google.com/publish/).
3. Register a **Custom Receiver** with URL:
   `https://<username>.github.io/WebSpectrum/receiver.html`
4. Register the sender website URL:
   `https://<username>.github.io/WebSpectrum/`
5. Publish the receiver and copy the assigned **App ID**.
6. Set the App ID:
   - Local: copy `.env.example` to `.env` and set `VITE_CAST_APP_ID`
   - CI: add a repository variable `VITE_CAST_APP_ID` in GitHub **Settings → Secrets and variables → Actions**

The Cast button appears in Chrome when an App ID is configured.

## Browser support

| Feature | Chrome/Edge | Firefox | Safari |
|---|---|---|---|
| Microphone | Yes | Yes | Yes |
| Tab audio | Yes | Limited | No |
| System audio | Yes (105+) | No | No |
| Chromecast | Yes | No | No |
| PWA install | Yes | Yes | Add to Home Screen |

## Audio capture notes

Browsers cannot silently listen to all computer audio. For music playing outside the browser:

1. Choose **Computer audio**
2. Share your **entire screen**
3. Enable **Share system audio** in the browser picker

For browser-based music, choose **Browser tab audio** and share the tab with audio enabled.

## Project structure

```
src/
  audio/          Web Audio input pipeline
  visualizer/     Canvas bar renderer
  cast/           Chromecast sender and receiver glue
  main.ts         Sender app entry
  receiver-main.ts Cast receiver entry
```

## License

MIT
