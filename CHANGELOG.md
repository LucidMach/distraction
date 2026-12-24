# Changelog

All notable changes, architectural pivots, and roadmap additions for **dis/traction** are documented in this file.

## [Unreleased] — Planned Roadmap

Tracked in the interactive Feature Tree (`v5`):

- **Emotional default notification copy**: Replace blunt default swarm messages with more emotionally resonant prompts.
- **Spy Cheetah mascot**: Introduce a cheetah-in-a-spy-suit mascot with calm, alert, and over-limit visual states.
- **Live notifications**: Real-time session timer via iOS Live Activities / Dynamic Island and Android ongoing Live Updates.
- **Screen blocking**: Hard shield/block screen after exceeding the daily limit (iOS `ManagedSettings` once paid Apple Developer account is active; native Android block screen).
- **Sleep habits**: Bedtime wind-down schedule, late-night scroll protection, and sleep streaks.
- **iOS Apple Screen Time API**: Replace temporary Shortcuts/`AppIntents` trigger with `FamilyControls` + `DeviceActivityMonitor` stepped thresholds.
- **iOS 26+ enhancements**: `AlarmKit` escalation (bypasses Silent/Focus modes) and Liquid Glass surfaces.

---

## [0.3.0] — Adversarial Testing & Edge-Case Hardening (`7cba851`)

### Added
- **38-test Jest + React Native Testing Library suite** across 5 files (`src/__tests__/`):
  - `timer.test.ts` (11 tests)
  - `swarm.test.ts` (12 tests)
  - `context.test.tsx` (7 tests)
  - `ui.test.tsx` (5 tests)
  - `screens.test.tsx` (3 tests)
- Audited and pruned redundant/low-signal tests and replaced `require()` in mocks with `jest.requireActual(...)` (0 ESLint warnings, 0 TypeScript errors).

### Fixed (13 edge-case bugs caught by adversarial testing)
- **Midnight rollover overcounting**: Clamped active session start in `getLiveSeconds` to today's local midnight.
- **Stale cross-day session state**: Reset `inInstagram: true` on day rollover in `loadTimerState`.
- **`NaN` / `Infinity` propagation**: Added `Number.isFinite` guards across `formatTime`, `getLiveSeconds`, `syncHistoryForDay`, `loadTimerState`, `TimerContext` (`updateLimit`, `addMinutes`), `buildPhaseOffsets`, `armNotificationSwarm`, and `loadSwarmConfig`.
- **Corrupted history shape**: Guarded against array-shaped `history` in `loadTimerState` (`!Array.isArray(parsed.history)`).
- **Stale React state closures**: Converted `addMinutes`, `simulateOpenInstagram`, and `simulateCloseInstagram` in `TimerContext.tsx` to functional `setTimer((prev) => ...)` updates.

---

## [0.2.0] — UI/UX Polish, Stats Calendar & Dev Mode Revamp (`5316373`, `1b5711f`)

### Added
- **Bottom navigation bar** (`src/app/(tabs)/_layout.tsx`): `Instagram`, `Stats`, `Permissions`, and hidden `Dev Mode`.
- **7-tap Dev Mode unlock**: Tapping `dis` in `BrandHeader` 7 times unlocks and auto-navigates to `/dev`.
- **Persistent top-biased `BrandHeader`** (`src/components/BrandHeader.tsx`): `dis/traction` branding with tightened `track your focus` tagline across all tabs; main content bottom-biased.
- **Stats tab** (`src/app/(tabs)/stats.tsx`):
  - Top daily summary (`Time on Instagram`, `Alerts After Limit`).
  - Fixed 6-row (42-cell) calendar with neighboring-month preview days and dark neumorphic squircle active-day indicator.
- **Dev Mode revamp** (`src/app/(tabs)/dev.tsx`):
  - Scrollable layout (`flex: 1`) with Simulator, 4-Phase Escalation Curve controls, Hysteresis Cooldown controls, and editable rotating Messages CRUD.
  - **Stepped `SCHEDULE` visualization**: Expressive line-tick (`| Notification`) timeline with dedicated `P1–P4` phase labels showing bursts and quiet gaps.
  - Consistent bracketed phase titles (`[Nudge]`, `[Follow-up]`, `[Steady]`, `[Burst]`, `[Quiet Gap]`, `[Breaker]`) with black pills for burst settings and white pills for gap settings.
- **Updated app icon** (`1b5711f`) to struck-through `dis` branding.

### Changed
- **Instagram tab** (`src/app/(tabs)/index.tsx`):
  - Replaced timer display with a `282×282` circular timer featuring a `256×256` inner circumference progress ring centered in the remaining space.
  - Redesigned `Daily Limit` card with dark neumorphic styling, bold white heading, `±1m` steppers, and white neumorphic highlight on the active preset.
  - Removed notification swarm toggle badge, armed badge, inline setup section, and inline dev test controls from the main tab.
- **Permissions tab** (`src/app/(tabs)/permissions.tsx`): Streamlined to Notifications, Android Usage Access & Background Watcher, and iOS Apple Screen Time API (`Soon`); removed unnecessary reset button.

---

## [0.1.0] — Clean-Slate Time-Based Rebuild (`c9738ec`)

### Architecture Pivot
- Audited business feasibility, App Store compliance, and behavioral science; simplified product into a **time-based Instagram tracker + escalating notification swarm** (Free: Time Guard, Paid: Deep Break).

### Added
- **Pure Expo CNG configuration** (`app.json`) targeting Expo SDK 58 / React Native 0.88.
- **Core timer & history service** (`src/services/timer.ts`): Persisted daily usage, notification counts, limit settings, and per-day history.
- **4-Phase Escalation & Hysteresis Cooldown engine** (`src/services/swarm.ts`):
  - Pre-limit nudge + 4 escalating notification phases (`buildPhaseOffsets`, capped at ≤ 48 alerts).
  - Hysteresis cooldown (`hysteresisSec`, `overageDecayRatio`, `fullResetAwayMin`).
  - Persisted config (`@distraction/swarm_config_v2`) synced to native modules via `setNativeSwarmConfig`.
- **Minimal native module** (`modules/instagram-timer/`):
  - **Android**: `InstagramWatcherService.kt` (`UsageStatsManager` foreground service) + `InstagramTimerModule.kt` reading custom offsets/messages from `SharedPreferences`.
  - **iOS**: `InstagramTimerModule.swift` (temporary `AppIntents` triggers reading from `UserDefaults` until `FamilyControls` is enabled).

### Removed
- Wiped all unshippable/inaccurate reel-counting prototypes and legacy native code (`ios/`, `modules/reel-tracker/`, `plugins/`):
  - Silent `AVAudioEngine` background keep-alive (App Store Guideline 2.5.4 violation).
  - Local VPN `NEPacketTunnelProvider` traffic/burst estimator (Guideline 5.4 + QUIC/HTTP3/ECH/prefetching inaccuracy).
  - Non-video PiP and ReplayKit Broadcast Upload hacks.
  - Android `AccessibilityService` and fake overlay stack.
