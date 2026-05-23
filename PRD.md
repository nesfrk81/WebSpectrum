# WebSpectrum — Product Requirements Document

**Version:** 1.0  
**Status:** Draft  
**Last updated:** 2026-05-23

---

## 1. Overview

WebSpectrum is a web-based music spectrum visualizer that turns live audio into a responsive bar-frequency display. It runs entirely in the browser, can be installed as a Progressive Web App (PWA), and is hosted as a static site on GitHub Pages. Users can visualize audio from a microphone, a browser tab, or (on supported browsers) system audio captured via screen share. When a Chromecast is available, the visualizer can be rendered on a TV through a custom Cast receiver driven by real-time frequency data from the sender device.

**Problem statement:** Most spectrum visualizers are native desktop apps, single-purpose browser tabs, or media-player plugins. Few combine portable web deployment, PWA installation, flexible audio input, and Chromecast output without requiring a backend server or native wrapper.

---

## 2. Goals and Non-Goals

### Goals (v1 / MVP)

- Run entirely as a static site deployable to **GitHub Pages** over HTTPS.
- Install as a **PWA** on desktop and Android; support iOS add-to-home-screen.
- Visualize live audio from:
  - Microphone input, or
  - User-selected browser tab audio, or
  - User-selected system/computer audio (Chrome/Edge screen share).
- **Cast to Chromecast** with the visualizer rendered on the TV via a custom receiver.
- Provide basic controls: audio source picker, sensitivity/gain, color theme, fullscreen.
- Operate with **no backend** — all processing happens client-side.

### Non-Goals (v1)

- Automatic, invisible OS-wide audio capture without explicit user action.
- Multiple visual modes (waveform, circular, particle effects, WebGL shaders).
- Native desktop or mobile wrappers (Electron, Capacitor, Tauri).
- User accounts, cloud sync, playlists, or media library management.
- Offline music playback or local file upload/analysis (deferred to a future phase).
- Screen mirroring as the primary Cast strategy (v1 uses a custom receiver renderer).

---

## 3. Personas and Primary Use Cases

### Personas

| Persona | Description | Primary need |
|---|---|---|
| **Desk listener** | Listens to Spotify, YouTube, or Apple Music on a desktop/laptop | Fullscreen ambient visualization while working |
| **Party host** | Wants visuals on a living-room TV during music | Cast spectrum to Chromecast without a native app |
| **Casual mobile user** | Uses phone near speakers or in a small room | Quick mic-based visualization from an installed PWA |

### Primary Use Cases

1. **Desk listener — tab or screen audio**  
   User plays music in a browser tab or desktop app → opens WebSpectrum → shares the tab or entire screen with audio enabled → views a fullscreen bar spectrum on their monitor.

2. **Party / TV mode — Chromecast**  
   User captures audio on a phone or laptop → taps Cast → TV displays a synchronized bar spectrum rendered by the custom receiver.

3. **Mic mode — universal fallback**  
   User grants microphone access → WebSpectrum visualizes room audio. Works across browsers but quality depends on mic placement and ambient noise.

---

## 4. Functional Requirements

### 4.1 Audio Input

WebSpectrum supports three explicit input modes. Browsers cannot silently tap the OS audio mixer; all capture requires user initiation and permission.

```mermaid
flowchart LR
  subgraph inputs [AudioInputs]
    Mic["Microphone getUserMedia"]
    Tab["TabAudio getDisplayMedia tab share"]
    System["SystemAudio getDisplayMedia screen share Chrome105+"]
  end

  subgraph pipeline [WebAudioPipeline]
    Ctx["AudioContext"]
    Src["MediaStreamSource"]
    Ana["AnalyserNode"]
    FFT["FrequencyBinData"]
  end

  Mic --> Ctx
  Tab --> Ctx
  System --> Ctx
  Ctx --> Src --> Ana --> FFT
```

#### 4.1.1 Input modes

| Mode | API | User action | Browser support |
|---|---|---|---|
| **Microphone** | `navigator.mediaDevices.getUserMedia({ audio: true })` | Grant mic permission | All modern browsers (secure context) |
| **Browser tab audio** | `getDisplayMedia({ video: true, audio: true })` — user picks a tab and enables "Share tab audio" | Share a specific browser tab | Chrome, Edge; limited elsewhere |
| **Computer audio** | `getDisplayMedia({ video: true, audio: true, systemAudio: "include" })` — user shares entire screen and enables system audio | Share entire screen with audio | Chrome 105+, Edge 105+ |

#### 4.1.2 Hard browser constraints

| Constraint | Implication for product |
|---|---|
| No silent system audio loopback | Marketing and UI must say "share screen/tab" — not "listen to your computer" |
| `getDisplayMedia()` rejects audio-only requests | App must request video; video track may be discarded after capture starts |
| Display capture permission cannot persist across sessions | User must re-authorize each visit; do not promise "remember my source" |
| Safari: no reliable display-audio capture | Degraded mode: microphone only + guidance banner |
| Firefox: `systemAudio` constraint ignored | Tab audio may work in some configs; no guaranteed system audio |

#### 4.1.3 Source selector UI

- Plain-language labels:
  - **Microphone** — "Use device microphone"
  - **Browser tab audio** — "Share a browser tab playing music"
  - **Computer audio** — "Share entire screen with audio (Chrome/Edge)"
- Show capability badges per browser (supported / limited / unavailable).
- Display step-by-step instructions in a first-run explainer and in-context help for tab/screen share flows.

#### 4.1.4 Permission and error states

| State | Required UX |
|---|---|
| Mic permission denied | Explain how to re-enable in browser settings; offer retry |
| Share dialog cancelled | Return to idle state; no error toast that feels like a crash |
| Share succeeded but no audio track | Warn: "No audio detected — try enabling 'Share tab/system audio' in the picker" |
| AudioContext suspended (autoplay policy) | Prompt user to tap/click to resume audio context |
| Capture stream ended (user stops share) | Detect `track.onended`; return to idle; preserve user preferences |

#### 4.1.5 Echo and feedback mitigation (Chrome/Edge)

When capturing tab or system audio, apply supported constraints where available:

- `suppressLocalAudioPlayback: true` — reduces double-playback when the captured tab is also audible locally.
- `restrictOwnAudio: true` — filters audio originating from the capturing tab itself.

These constraints are silently ignored on unsupported browsers; safe to include unconditionally.

#### 4.1.6 Audio graph requirements

- Single shared `AudioContext` per session.
- Pipeline: `MediaStreamAudioSourceNode` → `AnalyserNode` → (optional) `GainNode` for sensitivity.
- Do **not** route captured audio to speakers by default when echo mitigation is unavailable (configurable mute of monitor output).
- Clean teardown on source switch: disconnect nodes, stop tracks, avoid context leaks.

---

### 4.2 Spectrum Engine

| Parameter | Default | Range / notes |
|---|---|---|
| FFT size | 2048 | Powers of 2: 512–4096 |
| Smoothing time constant | 0.8 | 0.0–0.99; user "smoothing" control optional in v1 |
| Min decibels | -90 | Adjustable via sensitivity |
| Max decibels | -10 | Adjustable via sensitivity |
| Output | `getByteFrequencyData()` | Uint8Array of `frequencyBinCount` bins |
| Render loop | `requestAnimationFrame` | Target 30–60 FPS |

**Sensitivity control** maps to one or both of:

- Gain applied before analysis, and/or
- `minDecibels` / `maxDecibels` range adjustment.

Downstream visualization consumes a reduced bin set (default 64 bars) mapped from raw FFT data.

---

### 4.3 Visualizer (v1)

#### Display

- **Type:** 2D canvas bar spectrum.
- **Frequency mapping:** Log-spaced bars (music-friendly; emphasizes mid-range).
- **Default bar count:** 64, scaled by viewport width (32–128 range).
- **Layout:** Responsive — portrait phone, landscape desktop, fullscreen.
- **Themes:** 3 presets (e.g. dark/neon, light/minimal, high-contrast) + optional accent color override.
- **Idle state:** Visible prompt when no audio source is connected ("Choose an audio source to begin").

#### Controls (v1)

| Control | Behavior |
|---|---|
| Source picker | Switch between mic / tab / screen audio |
| Sensitivity | Adjust bar height response |
| Theme | Cycle or select preset |
| Fullscreen | Toggle fullscreen API on canvas container |
| Cast | Launch Chromecast session (Chrome only) |

---

### 4.4 Chromecast — Custom Receiver Visualizer

The TV cannot access the user's laptop or phone audio directly. In v1, the **sender captures and analyzes audio**, then sends compact frequency data to a **custom Cast receiver** that renders the same bar visualizer on the TV.

```mermaid
sequenceDiagram
  participant Sender as SenderPWA
  participant CastSDK as CastSenderSDK
  participant Receiver as CustomReceiverOnTV
  participant Canvas as TVCanvas

  Sender->>Sender: CaptureAudioAndComputeFFT
  loop EveryFrame
    Sender->>CastSDK: CustomMessage frequencyBins metadata
    CastSDK->>Receiver: DeliverMessage
    Receiver->>Canvas: DrawBars
  end
```

#### 4.4.1 Architecture requirements

- **Sender app** (`index.html`): WebSpectrum PWA with Cast Sender SDK.
- **Custom receiver** (`receiver.html`): Minimal HTML app using Cast Receiver Framework (CAF), hosted on the same GitHub Pages origin.
- **Shared renderer:** Bar drawing logic shared between sender canvas and receiver canvas where possible.
- **Custom namespace:** e.g. `urn:x-cast:com.webspectrum.visualizer` for FFT payload messages.

#### 4.4.2 Message payload (v1)

Send at ~30 FPS (configurable, max 60 FPS):

```json
{
  "v": 1,
  "bars": [0, 12, 45, ...],
  "theme": "neon",
  "barCount": 64,
  "ts": 1716460800123
}
```

- `bars`: quantized amplitude values (0–255), length = `barCount`.
- `theme`: active theme id for receiver-side rendering consistency.
- `ts`: sender timestamp for optional latency diagnostics.

Prefer JSON with numeric arrays over binary in v1 for debuggability; optimize in a later phase if bandwidth becomes an issue.

#### 4.4.3 Cast UI requirements

- Cast button visible only when Cast Sender SDK is available (Chrome desktop/Android).
- Connection states: disconnected, connecting, connected, reconnecting, error.
- Status text: e.g. "Casting to Living Room TV".
- Stop casting returns sender to local-only rendering without restarting audio capture.

#### 4.4.4 Receiver requirements

- Load Cast Receiver Framework from Google CDN (`cast_receiver_framework.js`) — never self-host.
- On startup: `cast.framework.CastReceiverContext.getInstance().start()`.
- Register custom message listener on the namespace above.
- Fullscreen canvas rendering; no sender-side video mirroring.
- Handle message gaps gracefully (hold last frame or decay bars toward zero).

#### 4.4.5 Latency and sync

- Target visually acceptable sync: **< 100–150 ms** end-to-end (approximate; not sample-accurate).
- Document that sync is driven by message cadence and network conditions, not audio clock locking.

#### 4.4.6 v1 limitation

Cast displays visualization derived from **sender-side audio analysis**. The TV does not independently capture room or system audio.

#### 4.4.7 Cast Developer Console setup

One-time operator setup (documented in README, summarized here):

1. Go to [Google Cast SDK Developer Console](https://cast.google.com/publish/).
2. Register a **Custom Receiver** application.
3. Set receiver URL to the published GitHub Pages URL, e.g.  
   `https://<user>.github.io/WebSpectrum/receiver.html`
4. Under sender details (Chrome), register the sender website URL, e.g.  
   `https://<user>.github.io/WebSpectrum/`
5. Publish the receiver application; record the assigned **App ID** in project config.
6. For unpublished testing, whitelist development Cast devices in the console.
7. Allow **0–6 hours** for receiver config propagation to all Cast devices.

---

### 4.5 PWA Requirements

#### Web App Manifest

| Field | Value / requirement |
|---|---|
| `name` | WebSpectrum |
| `short_name` | WebSpectrum |
| `start_url` | `/WebSpectrum/` (or `/` for user pages) |
| `display` | `standalone` |
| `background_color` | Match default theme background |
| `theme_color` | Match UI accent |
| `icons` | 192×192 and 512×512 PNG; include maskable variant |

#### Service worker

- Cache **app shell** only: HTML, CSS, JS bundles, icons, manifest.
- Do **not** cache `getUserMedia` / `getDisplayMedia` permissions or live media streams.
- Strategy: precache shell on install; network-first for HTML entry to pick up deploys quickly.
- Avoid aggressive caching of Google Cast SDK scripts; prefer CDN network fetch or versioned cache busting.

#### Install UX

- Handle `beforeinstallprompt` on supporting browsers (Chrome desktop/Android) with a non-intrusive install affordance.
- iOS: include `apple-mobile-web-app-capable` meta tag and apple-touch-icon links.
- After install, app opens in standalone mode without browser chrome.

#### iOS caveats

- Installable via "Add to Home Screen" but with Safari WebKit limitations.
- Microphone requires user gesture; no equivalent of Chrome system-audio capture.
- No Cast Sender SDK on iOS Safari — Cast button hidden.

---

### 4.6 Settings and UX

#### Persisted preferences (`localStorage`)

- Theme selection
- Sensitivity level
- Last selected input mode (not permission)
- First-run explainer dismissed flag

#### Not persisted

- Media capture permissions
- Active MediaStream handles
- Cast session tokens

#### First-run explainer

Short, dismissible guide covering:

1. Microphone mode — simplest, works everywhere.
2. Tab audio — pick the music tab and enable "Share tab audio".
3. Computer audio — share entire screen, enable system audio (Chrome/Edge only).
4. Cast — sender must stay active; TV shows visualization, not independent audio capture.

---

## 5. Non-Functional Requirements

### Performance

- Stable **60 FPS** on a mid-range laptop with 64 bars.
- Degrade bar count on low-end mobile (minimum 32 bars).
- Cast message rate default **30 FPS** to balance smoothness and bandwidth.

### Accessibility

- All controls keyboard-focusable with visible focus rings.
- Sufficient color contrast for UI chrome (WCAG AA target for controls).
- Canvas visualization is decorative; provide text status for screen readers ("Microphone active", "Casting to TV").
- Reduced-motion option: optional v1.1 — lower smoothing animation or static bar updates.

### Privacy

- No audio recording to disk.
- No upload of raw audio to any server.
- Cast transmits only quantized frequency bin arrays and theme metadata — not raw PCM.
- No analytics that require audio content.

### Security

- HTTPS only (GitHub Pages enforced).
- Content Security Policy compatible with:
  - Google Cast Sender SDK
  - Cast Receiver Framework CDN
  - Inline canvas rendering (no `eval`)
- No secrets in client-side code except public Cast App ID.

### Browser Support Matrix

| Tier | Browsers | Mic | Tab audio | System audio | Cast | PWA install |
|---|---|---|---|---|---|---|
| **A — Full** | Chrome/Edge desktop 105+ | Yes | Yes | Yes | Yes | Yes |
| **A — Full** | Chrome Android | Yes | Limited | No | Yes | Yes |
| **B — Partial** | Firefox desktop | Yes | Sometimes | No | No | Yes |
| **C — Limited** | Safari desktop/iOS | Yes | No | No | No | Add to Home Screen |

Display capability detection at startup; show non-blocking banners for missing features rather than hard failures.

---

## 6. Architecture and Repository Structure

### Tech stack

| Layer | Choice | Rationale |
|---|---|---|
| Build | Vite + TypeScript | Fast dev, static `dist/` output for GitHub Pages |
| UI | Vanilla TS modules | Minimal bundle; no framework overhead for v1 |
| Audio | Web Audio API | Standard `AnalyserNode` FFT pipeline |
| Rendering | Canvas 2D | Simple bar chart; shared sender/receiver code |
| PWA | `vite-plugin-pwa` or hand-written SW | Precache app shell |
| Cast | Google Cast Sender SDK + CAF receiver | Required for custom TV renderer |

### Repository layout

```
WebSpectrum/
  PRD.md
  README.md
  index.html                  # Sender PWA entry
  receiver.html               # Cast custom receiver entry
  src/
    audio/
      audio-context.ts        # AudioContext lifecycle
      input-manager.ts        # Mic / display capture switching
      analyser.ts             # AnalyserNode config and bin extraction
    visualizer/
      bar-renderer.ts         # Shared canvas bar drawing
      themes.ts               # Theme presets
      loop.ts                 # requestAnimationFrame driver
    cast/
      sender.ts               # Cast session + custom messages
      receiver.ts             # Receiver message handler
    pwa/
      register-sw.ts          # Service worker registration
    ui/
      controls.ts             # Source picker, sensitivity, theme
      status.ts               # Connection and error banners
      onboarding.ts           # First-run explainer
  public/
    icons/                    # 192, 512, maskable, apple-touch
  .github/
    workflows/
      deploy.yml              # Build and deploy dist/ to GitHub Pages
```

### Data flow (sender, local mode)

```mermaid
flowchart TD
  Input["MediaStream input"] --> Source["MediaStreamAudioSourceNode"]
  Source --> Gain["GainNode optional"]
  Gain --> Analyser["AnalyserNode"]
  Analyser --> Bins["Byte frequency data"]
  Bins --> Map["Log map to 64 bars"]
  Map --> Canvas["Canvas bar renderer"]
  Map --> Cast["Cast custom messages if connected"]
```

---

## 7. Deployment and Operations

### GitHub Pages

- Deploy static build output from `dist/` via GitHub Actions on push to `main`.
- For project pages (`username.github.io/WebSpectrum/`), set Vite `base: '/WebSpectrum/'`.
- Verify deployed URLs load over HTTPS before registering Cast receiver.

### GitHub Actions (outline)

1. Checkout repository.
2. Install dependencies (`npm ci`).
3. Build production bundle (`npm run build`).
4. Deploy `dist/` to `gh-pages` branch or GitHub Pages artifact.

### Cast deployment

| Artifact | URL |
|---|---|
| Sender PWA | `https://<user>.github.io/WebSpectrum/` |
| Custom receiver | `https://<user>.github.io/WebSpectrum/receiver.html` |

Store Cast App ID in environment-specific config (e.g. `src/cast/config.ts`) — not a secret, but should match the registered receiver.

### Operational notes

- Receiver config changes may take up to 6 hours to propagate; restart Cast device to force refresh during development.
- Unpublished receivers require device whitelisting in Cast Developer Console.
- No server-side monitoring in v1; optional GitHub Pages traffic analytics only.

---

## 8. Testing and Acceptance Criteria

### MVP acceptance checklist

- [ ] App loads from GitHub Pages over HTTPS without console errors.
- [ ] PWA install works on Chrome desktop (manifest valid, standalone launch).
- [ ] Microphone mode: permission prompt → live bar spectrum renders at ≥ 30 FPS.
- [ ] Tab audio mode (Chrome): instructions shown → user shares tab with audio → spectrum responds to music.
- [ ] System audio mode (Chrome 105+): user shares entire screen with system audio → spectrum responds to desktop app audio.
- [ ] Source switch and share stop return to idle without leaking MediaStream tracks.
- [ ] Sensitivity and theme controls take effect immediately and persist after reload.
- [ ] Fullscreen toggle works on desktop and mobile where supported.
- [ ] Cast: sender connects to Chromecast; TV displays bar spectrum updating in sync with sender audio.
- [ ] Cast disconnect restores local canvas rendering without page reload.
- [ ] Permission denied and missing-audio-track cases show clear, actionable messages.
- [ ] No backend required; no raw audio transmitted off-device except Cast bin payloads.
- [ ] Service worker caches shell; app remains usable offline for UI (audio capture requires live session).

### Manual test matrix

| Scenario | Chrome | Firefox | Safari |
|---|---|---|---|
| Mic visualize | Pass | Pass | Pass |
| Tab audio | Pass | Best-effort | Fail gracefully |
| System audio | Pass | N/A | N/A |
| Cast to TV | Pass | Hidden | Hidden |
| PWA install | Pass | Pass | Add to Home Screen |

---

## 9. Roadmap (Post-MVP)

| Phase | Scope |
|---|---|
| **Phase 2** | Additional visual modes (waveform, circular); preset export/import |
| **Phase 3** | Mobile Cast UX polish; reduced-motion/a11y improvements; smoother theme transitions |
| **Phase 4** | Drag-and-drop / file picker for offline audio file analysis (works without capture APIs) |
| **Future research** | AudioWorklet for analysis; WebGL shader visualizations; multi-zone Cast sync; binary Cast payloads for lower latency |

### Implementation order (post-PRD)

```mermaid
flowchart TD
  PRD["Write PRD.md"]
  Scaffold["Vite TS scaffold + GitHub Pages CI"]
  AudioMic["Mic input + AnalyserNode + canvas bars"]
  AudioDisplay["Tab/screen audio capture UX"]
  PWA["Manifest + service worker + icons"]
  CastReceiver["Custom receiver + shared renderer"]
  CastSender["Sender Cast messages + connect UI"]
  Polish["Errors docs browser matrix"]

  PRD --> Scaffold --> AudioMic --> AudioDisplay --> PWA --> CastReceiver --> CastSender --> Polish
```

---

## 10. Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Users expect invisible system audio capture | High disappointment | Prominent onboarding; accurate labels ("Share screen with audio") |
| Safari/Firefox display-audio gaps | Reduced feature set | Capability detection; mic fallback; browser-specific help links |
| Cast registration friction | Delayed TV feature | Document one-time setup in README; minimal receiver HTML |
| FFT-over-Cast bandwidth/latency | Janky TV visuals | 30 FPS cap; quantized bins; shared renderer tuned for TV resolution |
| GitHub Pages base path misconfiguration | Broken assets and Cast URLs | Single Vite `base` config; CI smoke-check deployed URLs |
| Service worker stale cache | Users stuck on old bundle | Network-first for entry HTML; versioned asset filenames via Vite |
| Autoplay / AudioContext suspension | Silent visualization | User-gesture gate before starting audio pipeline |
| Echo when monitoring captured audio | Poor UX | `suppressLocalAudioPlayback`; default mute monitor output |

---

## 11. Open Questions

Decisions below include recommended defaults for v1. Change via PRD revision before implementation if needed.

| Question | Options | Recommended default |
|---|---|---|
| Frequency scale | Linear vs log-spaced bars | **Log-spaced** (better for music) |
| Default bar count | 32 / 64 / 128 | **64**, viewport-adaptive |
| Cast message rate | 15 / 30 / 60 FPS | **30 FPS** |
| Monitor captured audio locally? | Mute vs play | **Mute by default** |
| Theme count at launch | 2 / 3 / 5 | **3 presets** |
| Product name | Working title vs final brand | **WebSpectrum** (working title) |
| GitHub Pages URL pattern | User pages vs project pages | **Project pages** (`/WebSpectrum/`) unless repo is `username.github.io` |
| Analytics | None vs privacy-preserving page views | **None in v1** |

---

## Appendix A — Reference APIs

- [MediaDevices.getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [MediaDevices.getDisplayMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)
- [AnalyserNode](https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode)
- [Screen Capture spec](https://www.w3.org/TR/screen-capture/)
- [Custom Web Receiver — Google Cast](https://developers.google.com/cast/docs/web_receiver/basic)
- [Web App Manifest](https://developer.mozilla.org/en-US/docs/Web/Manifest)

## Appendix B — Glossary

| Term | Definition |
|---|---|
| **Sender** | The WebSpectrum PWA running on phone/laptop; captures audio and optionally sends FFT data via Cast |
| **Receiver** | The custom HTML app running on Chromecast that renders the TV visualizer |
| **FFT bins** | Frequency amplitude buckets produced by `AnalyserNode` |
| **App shell** | Static HTML/CSS/JS cached by the service worker for offline load |
| **CAF** | Cast Application Framework — Google's receiver-side SDK |
