# Apex — Architecture Proposal & Phase 1 Technical Specification

**Product:** Apex (Digital Magic & Mentalism PWA)  
**Target Platform:** iPhone Safari & iOS Home-Screen Standalone PWA (Portrait `390×844` baseline)  
**Current Scope:** Architecture Proposal & **Phase 1** Foundation Only

---

## 1. Workspace Analysis Summary

Before creating or modifying any files, the workspace at `c:\Users\Gadget Care\Downloads\Antigravity Projects\Magic toolkit PWA` was inspected:

- **Repository State:** Not a git repository. Only a `PWA/` directory existed, containing 5 starter configuration files branded under a placeholder name (`project-mirage-pwa`):
  - `PWA/package.json`: React `^18.3.1`, ReactDOM `^18.3.1`, TypeScript `^5.6.3`, `@vitejs/plugin-react` `^4.3.4`, Vitest `^2.1.8`, `jsdom` `^25.0.1`, with scripts `dev`, `build` (`tsc --noEmit && vite build`), `preview`, and `test` (`vitest run`).
  - `PWA/package-lock.json`: Lockfile v3 matching the starter dependencies.
  - `PWA/tsconfig.json`: Strict TypeScript (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, `noFallthroughCasesInSwitch: true`, `include: ["src"]`).
  - `PWA/vite.config.ts`: `base: './'`, React plugin, `jsdom` test environment.
  - `PWA/index.html`: Starter viewport/iOS meta tags titled `PROJECT MIRAGE`.
- **Missing Pieces:** `PWA/node_modules/`, `PWA/src/`, `PWA/public/` (manifest, service worker, PNG icons), and `ARCHITECTURE.md`.

### Architectural Decisions from Inspection
1. **Rebrand & Preserve Toolchain:** Rebrand `project-mirage-pwa` to `apex-pwa` (**Apex**) inside `PWA/`, keeping the existing React 18 / TypeScript / Vite / Vitest stack intact.
2. **Zero Unnecessary Dependencies:** Keep runtime dependencies strictly to `react` and `react-dom`. Implement SF-inspired icons as crisp inline SVGs, styling via CSS custom properties, tactile micro-clicks via native Web Audio API, and persistence via native IndexedDB + LocalStorage adapters.
3. **Strict Honesty Baseline:** Phase 1 delivers the full architectural shell, design system, effect registry, pre-show configuration/cue prep, routines CRUD, honest diagnostics, backup/restore, and offline PWA shell. Unimplemented magic engines (Modules 01–10) are never labeled as completed or ready-to-perform live tricks, and Connection Centre never simulates Bluetooth or relay pairing.

---

## 2. Product & Technical Architecture Overview

Apex is architected as a **client-first iOS Safari PWA** built around a strict separation between the **Performer Workspace** and the **Spectator Presentation Layer**:

- **Performer Workspace:** Private configuration, rehearsal cue sheets, routine sequencing, covert trigger bindings, transport diagnostics, and local data management.
- **Spectator Presentation Layer (`PresentationSurface`):** Clean, plausible, low-suspicion visual surfaces (calculator, notes, browser, lock/biometric illusion, or receiver screen) rendered strictly inside the PWA viewport—or mirrored to a paired second device in Phase 4—without leaking performer controls.

### Layered Codebase Structure (`PWA/src/`)

```text
PWA/
├── index.html                  # iOS home-screen meta tags, critical dark bg, manifest link
├── public/
│   ├── manifest.webmanifest    # Standalone portrait PWA manifest (#050507)
│   ├── sw.js                   # Scope-aware Service Worker precaching shell + Vite assets
│   └── icons/                  # Genuine PNG icons (180, 192, 512, 512-maskable)
└── src/
    ├── main.tsx                # App mount & Service Worker registration
    ├── styles/
    │   ├── tokens.css          # iOS 26 dark surfaces, Liquid Glass, hairline borders, dim scrim
    │   └── global.css          # Safe-area layout, typography, 44px touch targets, reduced motion
    ├── app/
    │   ├── navigation.ts       # Decoupled TabId & NavigationIntent contracts
    │   └── App.tsx             # 5-tab shell, dimness scrim, modal/sheet host
    ├── core/
    │   ├── registry/           # EffectDefinition, 15 EffectCategoryId slots, Modules 01–10 defs
    │   ├── persistence/        # IndexedDB ('apex-db') + LocalStorage mirrors, backupService, appStore
    │   ├── connectivity/       # ConnectivityTransport, NullUnpairedTransport, iOS diagnostics
    │   ├── triggers/           # Phase 2+ TriggerAdapter interface (touch, timer, remote)
    │   ├── presentation/       # Phase 2+ PresentationSurface interface (performer vs spectator)
    │   ├── feedback/           # Safe Web Audio micro-clicks + capability-checked vibrate
    │   └── pwa/                # registerSw.ts runtime asset precache handoff
    ├── ui/
    │   ├── icons/              # ApexLogo SVG + SF-inspired crisp hairline icon set
    │   └── components/         # BottomTabBar, SheetModal, StatusBadge, EffectDetailSheet
    └── features/
        ├── home/               # HomeView (dashboard, search, quick launch, recents, tools grid)
        ├── explore/            # ExploreView (15 categories, local/connected filter, detail sheet)
        ├── connection/         # ConnectionView (unpaired diagnostics, payload validator, receiver preview)
        ├── routines/           # RoutinesView (CRUD, step sequencing, cue-sheet rehearsal mode)
        └── settings/           # SettingsView (appearance, feedback, defaults, backup/restore, reset)
```

---

## 3. Phase 1–5 Roadmap

| Phase | Scope | Key Deliverables |
| :--- | :--- | :--- |
| **Phase 1 (Implemented)** | **Foundation, Identity & Shell** | Apex identity, iOS 26 / Liquid Glass dark design system, low-light dimness scrim, 5-tab shell (`Home`, `Explore`, `Connection`, `Routines`, `Settings`), central Effect Registry covering all 15 categories and Modules 01–10 metadata, `EffectDetailSheet` config/prep inspector, working Phase 1 *Stage Cue & Rehearsal Timer*, Routines CRUD + rehearsal cue sheet, honest Connection diagnostics & pairing URL validator, IndexedDB + LocalStorage persistence with JSON backup/restore/reset, and offline Service Worker shell. |
| **Phase 2** | **Single-Device Core Modules** | Implement live `ModuleRuntime` engines for core standalone modules (`01` Cipher Calc, `02` Phantom Notes, `05` Chronos Prediction, `06` Apex Number Matrix, `07` Lexicon Force, `08` Phantom Deck) and covert `TriggerAdapter` implementations (corner tap zones, concealed long-press timers, numeric sequence triggers). |
| **Phase 3** | **Extended Viewport & Optical Illusions** | Implement viewport-contained illusions (`03` Biometric Reveal, `04` Mirage Browser) strictly within Safari/PWA bounds without OS bypass claims, `09` Optical Impression using `getUserMedia` camera access where permitted, and additional live Stage Utility Tools. |
| **Phase 4** | **Two-Device Connected Effects & Connection Centre** | Activate a concrete `ConnectivityTransport` backend for QR room pairing, Performer Controller ↔ Spectator Receiver real-time state sync, connection heartbeat & auto-resync, `10` Dual-Screen Oracle, Remote Controls, and live Two-Device peeks/pushes. |
| **Phase 5** | **Ecosystem Integrations & Native iOS Bridge** | Optional encrypted cloud routine backup, automated multi-module Routine Runner with cue transitions, and optional native iOS wrapper (Swift / Capacitor) unlocking CoreBluetooth BLE remotes, Apple Watch `WatchConnectivity`, and `UIImpactFeedbackGenerator` precision haptics. |

---

## 4. Modules 01–10 Blueprint & 15-Category Coverage

The central Effect Registry (`PWA/src/core/registry/effects.ts`) seeds **all 15 categories** so performers can inspect, configure, pin, favourite, and sequence effects into routines from day one.

### Flagship Modules 01–10

| Slot | Module Name | Category | Classification | Target Phase | Capability Class |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **01** | **Cipher Calc** | Calculator Magic | `local` | Phase 2 | Phase 2 Local Engine |
| **02** | **Phantom Notes** | Notes Magic | `local` | Phase 2 | Phase 2 Local Engine |
| **03** | **Biometric Reveal** | Face Unlock Illusions | `local` | Phase 3 | Phase 3 Viewport Illusion |
| **04** | **Mirage Browser** | Browser Magic | `local` | Phase 3 | Phase 3 Viewport / Optional Backend |
| **05** | **Chronos Prediction** | Prediction Effects | `local` | Phase 2 | Phase 2 Local Engine |
| **06** | **Apex Number Matrix** | Number Forces | `local` | Phase 2 | Phase 2 Local Engine |
| **07** | **Lexicon Force** | Word Forces | `local` | Phase 2 | Phase 2 Local Engine |
| **08** | **Phantom Deck** | Card Forces | `local` | Phase 2 | Phase 2 Local Engine |
| **09** | **Optical Impression** | Camera Effects | `local` | Phase 3 | Phase 3 `getUserMedia` Camera |
| **10** | **Dual-Screen Oracle** | Two-Device Effects | `connected` | Phase 4 | Backend + Second Device |

### Additional Category Coverage (Completing All 15 Categories)
To guarantee every one of the 15 categories has genuine, inspectable entries:
- **Phone Illusions** (`phone-illusions`): *Lockscreen Mirage* (Phase 3 viewport illusion)
- **Information Peeks** (`information-peeks`): *Ghost Input Peek* (Phase 2 local covert input peek)
- **Remote Controls** (`remote-controls`): *Spectator Receiver Link* (Phase 4 two-device remote control) & *BLE Hardware Clicker Bridge* (Phase 5 native iOS CoreBluetooth)
- **Custom Routines** (`custom-routines`): *Sequential Show Flow* (Phase 5 automated multi-module runner; manual Routine CRUD & Cue Sheet Rehearsal live in Phase 1)
- **Utility Tools** (`utility-tools`): *Stage Cue & Rehearsal Timer* (**Implemented in Phase 1** — working stopwatch/countdown cue timer for rehearsal & live pacing)

---

## 5. Explicit 4-Way Capability Classification

Apex enforces strict engineering clarity across four capability boundaries:

### (1) Implemented Phase 1 Features (Browser-Local, Live Now)
- **Apex Identity & iOS 26 Dark Design System:** Charcoal/graphite tokens (`#050507`, `#141419`), Liquid Glass / Solid Graphite surfaces, Silver / Muted Violet accent selection, and a non-interactive low-light stage dimness scrim (`Standard` / `Low-Light` / `Ultra-Dim`).
- **5-Tab Application Shell:** `Home`, `Explore`, `Connection`, `Routines`, and `Settings` with decoupled `NavigationIntent` routing and `44×44px` minimum touch targets.
- **Central Effect Registry & Config Persistence:** All 15 categories and 16+ effect definitions with per-effect configuration forms, performer cue notes, favourites, Quick Launch pins, and recent activity tracking.
- **Working Phase 1 Utility & Prep Views:** Live *Stage Cue & Rehearsal Timer* (countdown/stopwatch) plus Performer Prep / Cue Card view for any effect.
- **Routines Management & Cue Sheet Rehearsal:** Create, edit, reorder steps, attach per-step transition cues, and rehearse routines step-by-step with an elapsed timer.
- **Honest Connection Diagnostics & Local Pairing Validator:** Real browser capability inspection, `apex://pair?...` / room-code format validation, ephemeral local preview ID generation, and Spectator Receiver standby preview modal.
- **IndexedDB + LocalStorage Persistence & Backup/Restore:** `apex-db` IndexedDB store with synchronous LocalStorage boot mirror, JSON backup export/import (strict schema & 1 MB pre-parse validation), selective clear, and full reset.
- **Offline iOS PWA Shell:** Valid Web App Manifest, iOS home-screen meta tags, genuine PNG icons, and scope-aware Service Worker precaching hashed Vite bundles on first visit.

### (2) Features Requiring a Backend
- **Cross-Network Room Registry & Relay:** Exchanging performer commands and spectator state over cellular/internet connections when devices are not on a shared local link.
- **Dynamic Spectator Prediction URLs:** Short-lived shareable web URLs opened on a spectator's own phone browser (e.g., *Mirage Browser* remote prediction page updates).
- **Optional Cloud Routine Sync:** Encrypted cross-device backup/sync of routines and effect configurations across a performer's own iPhone and iPad.

### (3) Features Requiring a Second Device
- **Live Dual-Screen Sync (`10` Dual-Screen Oracle & Two-Device Effects):** Performer device acting as covert controller/peek while a second device displays the Spectator Receiver canvas.
- **Remote Receiver Control:** Triggering reveals, dimming, or state resets on a distant receiver screen from the performer's pocket or podium device.
- **Live Two-Device Peeks:** Real-time transmission of spectator input entered on a borrowed/second screen back to the performer's display.

### (4) Features Requiring Native iOS Development (Swift / Capacitor Native Bridge)
- **Bluetooth Low Energy (BLE) External Remotes:** iOS Safari does **not** expose Web Bluetooth (`navigator.bluetooth`). Supporting hardware pocket clickers, BLE rings, or foot switches requires a native `CoreBluetooth` wrapper.
- **Apple Watch Companion:** Communicating discreet peeks or triggers to a wrist device requires native `WatchConnectivity` (`WCSession`).
- **System-Level iOS Hooks & True Lock-Screen / Face ID Integration:** Web apps cannot intercept system Face ID, replace the iOS Lock Screen, or capture hardware volume-button presses when suspended.
- **Precision Haptic Engines & Background Persistence:** Rich `UIImpactFeedbackGenerator` / Core Haptics patterns (beyond Safari's unsupported `navigator.vibrate`) and background socket survival when the screen locks require native iOS capabilities.

---

## 6. Open Two-Device Backend Transport Comparison

The Phase 4 two-device backend choice is deliberately left **open** behind the `ConnectivityTransport` interface (`PWA/src/core/connectivity/types.ts`). Any of the following transports can be plugged in via `transportRegistry` without modifying UI views or effect modules:

| Option | Mechanism | Latency | Infrastructure / Ops | Offline / LAN Support | iOS Safari Considerations |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Supabase Realtime** (Broadcast + Presence) | Managed TLS WebSockets with channel presence & ephemeral broadcast | ~50–150 ms (cloud hop) | Zero custom server code; managed Supabase project + optional Postgres room TTL | Requires internet | Very reliable over TLS 443 across cellular NATs; reconnects cleanly on Safari foregrounding |
| **Dedicated WebSocket Relay** (Cloudflare Workers / Durable Objects / Fly.io) | Custom lightweight JSON/binary relay rooms over `wss://` | ~30–100 ms (edge PoP) | Self-hosted or edge worker deployment; full control over room expiry & rate limits | Requires internet (or local LAN Node server) | Predictable framing, minimal payload overhead, easy heartbeat & state-replay buffer |
| **WebRTC DataChannel** + Lightweight Signaling | Direct peer-to-peer `RTCDataChannel` after SDP/ICE exchange | ~5–25 ms (on LAN) | Requires signaling server + STUN/TURN for cellular CGNAT | High-speed LAN P2P once signaled | Complex ICE traversal on mobile carrier networks; iOS Safari aggressively tears down WebRTC when backgrounded |
| **Native iOS Multipeer / BLE Bridge** | `MultipeerConnectivity` or `CoreBluetooth` via native wrapper | ~5–20 ms | Requires App Store / TestFlight / sideloaded native iOS container | **True offline** (no internet or router needed) | Best live-stage reliability, but outside pure PWA distribution |

**Recommended Evaluation Path for Phase 4:** Start with a **Dedicated WebSocket Relay** or **Supabase Realtime** adapter behind `ConnectivityTransport` for instant Safari-to-Safari pairing over cellular/Wi-Fi, while keeping an optional native Multipeer/BLE bridge for Phase 5 offline pro rigs.

---

## 7. Zero-Core-Edit Extension Hooks

Future modules (Phase 2–5) and transports integrate through five stable TypeScript contracts without touching `App.tsx`, `BottomTabBar.tsx`, or existing views:

1. **`EffectDefinition` & `EffectModule` (`PWA/src/core/registry/types.ts`):**
   - Adding a new trick requires appending an `EffectDefinition` (and optional lazy `createRuntime()`) to the registry. Explore filters, Home search, Quick Launch, `EffectDetailSheet` config forms, backup serialization, and Routines step pickers consume it automatically.
2. **`ModuleRuntime` (`PWA/src/core/registry/types.ts`):**
   - Lifecycle contract (`mountPerformer`, `mountSpectator`, `dispose`) invoked when launching a Phase 2+ interactive effect, keeping trick logic isolated from the shell.
3. **`ConnectivityTransport` (`PWA/src/core/connectivity/types.ts`):**
   - Transport-agnostic interface (`status`, `capabilities`, `getDiagnostics`, `validatePairingInput`, `connect`, `disconnect`) registered in `transportRegistry.ts`. Phase 1 ships `NullUnpairedTransport`.
4. **`TriggerAdapter` (`PWA/src/core/triggers/types.ts`):**
   - Decoupled covert input contract (`touch-zone`, `timer`, `keyboard-sequence`, `remote-ble`, `watch-companion`) so modules listen to normalized trigger events rather than raw DOM or hardware APIs.
5. **`PresentationSurface` (`PWA/src/core/presentation/types.ts`):**
   - Separates `'performer'` and `'spectator'` rendering targets (`local-viewport` vs. `remote-receiver`), enabling modules to push state cleanly to either local full-screen illusions or a paired second device.

---

## 8. Security, Privacy & iOS Safari Honesty

- **No Hardcoded Secrets:** Zero API keys, tokens, or credentials exist anywhere in the client bundle.
- **Input Validation & Prototype-Pollution Defense:** All routine fields, config inputs, pairing strings, and imported JSON backups are strictly validated. `backupService.ts` enforces a `1 MB` (`1,048,576` bytes) limit **prior** to `JSON.parse` and recursively strips/rejects `__proto__`, `constructor`, and `prototype` keys.
- **Explicit Data Control:** Users can selectively clear recents, effect configs, or routines, or execute a full **Reset All Data** wipe across both IndexedDB (`apex-db`) and LocalStorage (`apex.v1.*`).
- **iOS Safari Honesty:** The app explicitly discloses Safari constraints (no Web Bluetooth, no Lock Screen/Face ID/hardware button hijacking, no `navigator.vibrate` haptics) and provides genuine local diagnostics rather than simulated success states.
