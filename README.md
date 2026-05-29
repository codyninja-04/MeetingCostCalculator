# Meeting Cost Calculator

> That 1-hour meeting with 8 people just cost $1,200.

## What it does

Every developer has sat in a pointless meeting thinking "this could have been an email." This extension makes that thought visible — in real time, in dollars.

- Injects a live cost counter directly into Google Meet
- Detects attendee count automatically from the participants panel
- Lets you set average hourly salary per person
- Ticks up every second the meeting is running
- Shows a subtle but impossible to ignore cost overlay
- Completely local — no server, no data collection, no accounts

The number makes people uncomfortable in the best way. Meetings get shorter. Agendas appear. It works.

## Tech Stack

| Layer | Tech |
|-------|------|
| Extension | Chrome Manifest V3 |
| Content Script | Vanilla JS (injected into Google Meet) |
| Popup UI | HTML + CSS + Vanilla JS |
| Storage | Chrome Storage API (local) |
| DOM Observation | MutationObserver API |

No frameworks. No build step. No backend.

## Project Structure

```
meeting-cost-calculator/
├── manifest.json                   # Chrome extension config
├── content/
│   └── inject.js                   # Injected into Google Meet tab
├── popup/
│   ├── popup.html                  # Extension popup UI
│   ├── popup.js                    # Popup logic
│   └── popup.css                   # Popup styles
├── background/
│   └── service-worker.js           # Background service worker
├── icons/
│   └── generate-icons.html         # Canvas-based icon generator
└── README.md
```

## Getting Started

No npm. No build step. Load it directly into Chrome.

### 1 — Generate icons

Open `icons/generate-icons.html` in any browser and click **Download All Icons**. Move the three downloaded PNGs (`icon16.png`, `icon48.png`, `icon128.png`) into the `icons/` folder.

### 2 — Load in Chrome

1. Go to `chrome://extensions`
2. Enable **Developer mode** (toggle, top right)
3. Click **Load unpacked**
4. Select the `meeting-cost-calculator` folder
5. Join any Google Meet call — the counter appears automatically

## How It Works

```
You join a Google Meet call
        ↓
Content script (inject.js) fires on meet.google.com
        ↓
MutationObserver + polling watches DOM for call state
        ↓
Attendee count is read via 5 fallback detection strategies
        ↓
Glassmorphism counter widget is injected into the Meet UI
        ↓
Every second: cost = attendees × hourly_rate × (seconds_elapsed / 3600)
        ↓
Widget updates live — color shifts green → amber → orange → red
```

## Configuration

Click the extension icon to open the popup.

| Setting | Default | Description |
|---------|---------|-------------|
| Hourly rate | $75/hr | Estimated cost per person per hour |
| Currency | USD | Display currency symbol |
| Widget position | Bottom right | Corner placement |
| Widget opacity | 92% | Overlay visibility |
| Manual count | Off | Override auto-detection |

Settings persist to Chrome local storage across sessions.

## The Counter Widget

The widget sits in the corner of Google Meet without blocking controls. Click the chevron to expand details.

**Collapsed:**
```
● MEETING COST
$1,247.50
8 people · 1h 23m
```

**Expanded:**
```
● MEETING COST          ∧
$1,247.50
8 people · 1h 23m
─────────────────────────
Per person        $155.94
Burn rate         $10.00/min
Projected (1h)    $600.00
▓▓▓▓▓▓▓▓░░░░░░░░  1h — $600
```

**Cost tiers:**

| Cost | Color |
|------|-------|
| $0 – $100 | Green |
| $100 – $500 | Amber |
| $500 – $1,000 | Orange |
| $1,000+ | Red (pulsing) |

## Edge Cases Handled

- Attendee count updates live when people join or leave mid-call
- MutationObserver disconnects cleanly on tab close
- Widget re-injects if Google Meet's SPA navigation resets the DOM
- Works in grid view and spotlight view layouts
- Counter stops when the call ends (leave button disappears)
- 5 attendee detection strategies — resilient to Meet UI updates

## Attendee Detection Strategy

Since Google Meet uses obfuscated class names, the extension observes structure and attributes:

1. `[data-participant-id]` / `[data-ssrc]` on participant tiles
2. Button `aria-label` patterns like `"People (8)"`
3. `[data-allocation-index]` on video grid tiles
4. Active `<video>` element count
5. Manual override from popup

## Roadmap

- [ ] Firefox support (WebExtensions API)
- [ ] Per-person salary configuration
- [ ] Meeting history log with weekly totals
- [ ] Export weekly report as PDF
- [ ] Microsoft Teams and Zoom support

## License

MIT
