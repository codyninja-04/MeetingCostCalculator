(function () {
  'use strict';

  // ─── Defaults ─────────────────────────────────────────────────────────────────
  const DEFAULTS = {
    hourlyRate: 75,
    currency: 'USD',
    position: 'bottom-right',
    opacity: 0.92,
    manualCount: 0,
  };

  let cfg = { ...DEFAULTS };

  const state = {
    running: false,
    startTime: null,
    attendees: 2,
    tickId: null,
    widgetEl: null,
  };

  // ─── Utilities ────────────────────────────────────────────────────────────────
  const CURRENCY_SYMBOLS = { USD: '$', EUR: '€', GBP: '£', INR: '₹', CAD: 'C$', AUD: 'A$' };

  function fmt(amount) {
    const sym = CURRENCY_SYMBOLS[cfg.currency] || '$';
    if (amount >= 1_000_000) return `${sym}${(amount / 1_000_000).toFixed(2)}M`;
    if (amount >= 10_000)    return `${sym}${(amount / 1_000).toFixed(1)}k`;
    if (amount >= 1_000)     return `${sym}${(amount / 1_000).toFixed(2)}k`;
    return `${sym}${amount.toFixed(2)}`;
  }

  function fmtTime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
    return `${s}s`;
  }

  function el(id) { return document.getElementById(id); }

  function setText(id, v) { const e = el(id); if (e) e.textContent = v; }

  // ─── Attendee Detection ───────────────────────────────────────────────────────
  function detectAttendees() {
    if (cfg.manualCount > 0) return cfg.manualCount;

    // 1. Participant tiles with known data attributes
    const tiles = document.querySelectorAll('[data-participant-id], [data-ssrc], [data-requested-participant-id]');
    if (tiles.length > 0) return tiles.length;

    // 2. Buttons with aria-label containing count "(N)"
    const btns = document.querySelectorAll('button[aria-label], [role="button"][aria-label]');
    for (const btn of btns) {
      const lbl = btn.getAttribute('aria-label') || '';
      const m = lbl.match(/\((\d+)\)|(\d+)\s+(?:participant|people|person)/i);
      if (m) {
        const n = parseInt(m[1] ?? m[2]);
        if (n > 0 && n < 1000) return n;
      }
    }

    // 3. Video allocation tiles
    const allocTiles = document.querySelectorAll('[data-allocation-index], [data-video-muted]');
    if (allocTiles.length > 0) return allocTiles.length;

    // 4. Active video streams
    const videos = Array.from(document.querySelectorAll('video')).filter(
      v => v.readyState >= HTMLMediaElement.HAVE_METADATA
    );
    if (videos.length > 0) return videos.length;

    return state.attendees || 2;
  }

  // ─── Call Detection ───────────────────────────────────────────────────────────
  function isInCall() {
    if (!/meet\.google\.com\/[a-z]+-[a-z]+-[a-z]+/.test(location.href)) return false;

    const leaveSignals = [
      '[aria-label*="Leave call"]',
      '[aria-label*="leave call"]',
      '[data-tooltip*="Leave"]',
      '[aria-label="Leave"]',
      '[aria-label="End call"]',
    ];
    for (const sel of leaveSignals) {
      if (document.querySelector(sel)) return true;
    }

    return document.querySelectorAll('video').length > 0;
  }

  // ─── Styles ───────────────────────────────────────────────────────────────────
  const CSS = `
    #_mcc {
      position: fixed;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', sans-serif;
      user-select: none;
      -webkit-user-select: none;
    }

    #_mcc * { box-sizing: border-box; margin: 0; padding: 0; border: none; background: none; }

    #_mcc .card {
      width: 214px;
      background: rgba(12, 12, 14, 0.94);
      backdrop-filter: blur(28px) saturate(170%);
      -webkit-backdrop-filter: blur(28px) saturate(170%);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 20px;
      padding: 14px 16px 13px;
      box-shadow:
        0 0 0 0.5px rgba(255,255,255,0.035) inset,
        0 16px 48px rgba(0,0,0,0.55),
        0 4px 12px rgba(0,0,0,0.3);
      cursor: grab;
      transition: box-shadow 0.25s ease;
    }

    #_mcc.dragging .card {
      cursor: grabbing;
      box-shadow:
        0 0 0 0.5px rgba(255,255,255,0.06) inset,
        0 28px 72px rgba(0,0,0,0.72),
        0 8px 24px rgba(0,0,0,0.45);
    }

    /* ── Header ── */
    #_mcc .hd {
      display: flex;
      align-items: center;
      gap: 7px;
      margin-bottom: 10px;
    }

    #_mcc .pulse-ring {
      position: relative;
      width: 7px;
      height: 7px;
      flex-shrink: 0;
    }

    #_mcc .pulse-ring::before,
    #_mcc .pulse-ring::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background: #4ade80;
    }

    #_mcc .pulse-ring::after {
      animation: _mcc_ripple 2.2s ease-out infinite;
      opacity: 0;
    }

    @keyframes _mcc_ripple {
      0%   { transform: scale(1);   opacity: 0.7; }
      100% { transform: scale(3.2); opacity: 0; }
    }

    #_mcc .title {
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: rgba(255,255,255,0.32);
      flex: 1;
    }

    #_mcc .toggle {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 7px;
      cursor: pointer;
      color: rgba(255,255,255,0.28);
      transition: background 0.15s, color 0.15s, transform 0.35s cubic-bezier(0.34,1.56,0.64,1);
    }

    #_mcc .toggle:hover { background: rgba(255,255,255,0.07); color: rgba(255,255,255,0.75); }
    #_mcc.open .toggle  { transform: rotate(180deg); }

    /* ── Cost Number ── */
    #_mcc .cost {
      font-size: 32px;
      font-weight: 800;
      letter-spacing: -0.035em;
      line-height: 1;
      font-variant-numeric: tabular-nums;
      font-family: 'SF Mono', 'Fira Code', 'Cascadia Code', ui-monospace, monospace;
      color: #ffffff;
      transition: color 0.7s ease;
      margin-bottom: 6px;
    }

    #_mcc .cost.t0 { color: #4ade80; }
    #_mcc .cost.t1 { color: #fbbf24; }
    #_mcc .cost.t2 { color: #fb923c; }
    #_mcc .cost.t3 { color: #f87171; }

    #_mcc.at-crit .cost {
      animation: _mcc_crit 1.9s ease-in-out infinite;
    }

    @keyframes _mcc_crit {
      0%, 100% { opacity: 1; }
      50%       { opacity: 0.6; }
    }

    /* ── Meta line ── */
    #_mcc .meta {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 11px;
      color: rgba(255,255,255,0.38);
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.01em;
    }

    #_mcc .meta-sep { color: rgba(255,255,255,0.15); font-size: 10px; }

    /* ── Expanded panel ── */
    #_mcc .panel {
      overflow: hidden;
      max-height: 0;
      opacity: 0;
      margin-top: 0;
      transition:
        max-height 0.42s cubic-bezier(0.4, 0, 0.2, 1),
        opacity    0.3s  ease,
        margin-top 0.35s ease;
    }

    #_mcc.open .panel {
      max-height: 140px;
      opacity: 1;
      margin-top: 11px;
    }

    #_mcc .rule {
      height: 1px;
      background: rgba(255,255,255,0.06);
      margin-bottom: 10px;
    }

    #_mcc .stat {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 5px;
    }

    #_mcc .stat-k {
      font-size: 10.5px;
      color: rgba(255,255,255,0.35);
    }

    #_mcc .stat-v {
      font-size: 11px;
      font-weight: 600;
      color: rgba(255,255,255,0.75);
      font-family: 'SF Mono', 'Fira Code', ui-monospace, monospace;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.01em;
    }

    #_mcc .track {
      margin-top: 10px;
      height: 3px;
      background: rgba(255,255,255,0.07);
      border-radius: 100px;
      overflow: hidden;
    }

    #_mcc .fill {
      height: 100%;
      width: 0%;
      border-radius: 100px;
      background: linear-gradient(90deg, #4ade80, #fbbf24, #fb923c, #f87171);
      transition: width 1.05s linear;
    }

    #_mcc .track-lbls {
      display: flex;
      justify-content: space-between;
      font-size: 8.5px;
      color: rgba(255,255,255,0.18);
      margin-top: 4px;
      font-variant-numeric: tabular-nums;
    }
  `;

  function injectCSS() {
    if (document.getElementById('_mcc_css')) return;
    const s = document.createElement('style');
    s.id = '_mcc_css';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  // ─── Widget DOM ───────────────────────────────────────────────────────────────
  function buildWidget() {
    if (document.getElementById('_mcc')) return;
    injectCSS();

    const root = document.createElement('div');
    root.id = '_mcc';
    root.innerHTML = `
      <div class="card">
        <div class="hd">
          <div class="pulse-ring"></div>
          <span class="title">Meeting Cost</span>
          <button class="toggle" id="_mcc_toggle" title="Details">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" stroke-width="1.6"
                    stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
        </div>
        <div class="cost t0" id="_mcc_cost">$0.00</div>
        <div class="meta">
          <span id="_mcc_ppl">2 people</span>
          <span class="meta-sep">·</span>
          <span id="_mcc_dur">0s</span>
        </div>
        <div class="panel" id="_mcc_panel">
          <div class="rule"></div>
          <div class="stat">
            <span class="stat-k">Per person</span>
            <span class="stat-v" id="_mcc_pp">$0.00</span>
          </div>
          <div class="stat">
            <span class="stat-k">Burn rate</span>
            <span class="stat-v" id="_mcc_rate">$0.00/min</span>
          </div>
          <div class="stat">
            <span class="stat-k">Projected (1h)</span>
            <span class="stat-v" id="_mcc_proj">$0.00</span>
          </div>
          <div class="track">
            <div class="fill" id="_mcc_fill"></div>
          </div>
          <div class="track-lbls">
            <span>0</span>
            <span>30m</span>
            <span id="_mcc_proj_lbl">1h</span>
          </div>
        </div>
      </div>
    `;

    placeWidget(root);
    root.style.opacity = cfg.opacity;
    document.body.appendChild(root);
    state.widgetEl = root;

    root.querySelector('#_mcc_toggle').addEventListener('click', (e) => {
      e.stopPropagation();
      root.classList.toggle('open');
    });

    enableDrag(root);
  }

  const POSITIONS = {
    'top-left':     { top: '80px',  left: '20px',  bottom: 'auto', right: 'auto' },
    'top-right':    { top: '80px',  right: '20px', bottom: 'auto', left: 'auto'  },
    'bottom-left':  { bottom: '90px', left: '20px',  top: 'auto', right: 'auto'  },
    'bottom-right': { bottom: '90px', right: '20px', top: 'auto',  left: 'auto'  },
  };

  function placeWidget(root) {
    Object.assign(root.style, POSITIONS[cfg.position] ?? POSITIONS['bottom-right']);
  }

  function enableDrag(root) {
    let active = false, ox = 0, oy = 0, rl = 0, rt = 0;

    root.querySelector('.card').addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      active = true;
      ox = e.clientX; oy = e.clientY;
      const r = root.getBoundingClientRect();
      rl = r.left; rt = r.top;
      root.style.left = `${rl}px`;
      root.style.top  = `${rt}px`;
      root.style.right  = 'auto';
      root.style.bottom = 'auto';
      root.classList.add('dragging');
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!active) return;
      root.style.left = `${rl + e.clientX - ox}px`;
      root.style.top  = `${rt + e.clientY - oy}px`;
    });

    document.addEventListener('mouseup', () => {
      if (!active) return;
      active = false;
      root.classList.remove('dragging');
    });
  }

  // ─── Render ───────────────────────────────────────────────────────────────────
  const TIERS = [
    { max: 100,      cls: 't0' },
    { max: 500,      cls: 't1' },
    { max: 1_000,    cls: 't2' },
    { max: Infinity, cls: 't3' },
  ];

  function render() {
    if (!state.startTime || !state.widgetEl) return;

    const elapsed = Math.floor((Date.now() - state.startTime) / 1000);
    const n       = state.attendees;
    const rate    = cfg.hourlyRate;
    const cost    = n * rate * (elapsed / 3600);
    const proj    = n * rate;
    const pct     = Math.min((elapsed / 3600) * 100, 100);
    const burnMin = (n * rate) / 60;

    const tier = TIERS.find(t => cost < t.max);
    const costEl = el('_mcc_cost');
    if (costEl) {
      costEl.textContent = fmt(cost);
      costEl.className   = `cost ${tier.cls}`;
    }
    state.widgetEl.classList.toggle('at-crit', tier.cls === 't3');

    setText('_mcc_ppl',  `${n} ${n === 1 ? 'person' : 'people'}`);
    setText('_mcc_dur',  fmtTime(elapsed));
    setText('_mcc_pp',   fmt(cost / Math.max(n, 1)));
    setText('_mcc_rate', `${fmt(burnMin)}/min`);
    setText('_mcc_proj', fmt(proj));
    setText('_mcc_proj_lbl', `1h — ${fmt(proj)}`);

    const fill = el('_mcc_fill');
    if (fill) fill.style.width = `${pct}%`;
  }

  // ─── Session ──────────────────────────────────────────────────────────────────
  function startSession() {
    if (state.running) return;
    state.running   = true;
    state.startTime = Date.now();
    state.attendees = detectAttendees();
    buildWidget();
    state.tickId = setInterval(() => {
      const elapsed = Math.floor((Date.now() - state.startTime) / 1000);
      if (elapsed % 5 === 0) state.attendees = detectAttendees();
      render();
    }, 1000);
    render();
  }

  function endSession() {
    if (!state.running) return;
    state.running   = false;
    state.startTime = null;
    clearInterval(state.tickId);
    state.tickId = null;
    const w = document.getElementById('_mcc');
    if (w) w.remove();
    state.widgetEl = null;
  }

  // ─── Call Watcher ─────────────────────────────────────────────────────────────
  let checkTimer = null;

  function scheduleCheck() {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(() => {
      const active = isInCall();
      if (active && !state.running)  startSession();
      if (!active && state.running)  endSession();
      // Re-inject if Meet's SPA removed our widget
      if (state.running && !document.getElementById('_mcc')) {
        state.widgetEl = null;
        buildWidget();
        render();
      }
    }, 450);
  }

  // Observe top-level DOM swaps (SPA navigation)
  const navObserver = new MutationObserver(scheduleCheck);
  navObserver.observe(document.body, { childList: true, subtree: false });

  // Polling safety net for gradual state changes
  setInterval(scheduleCheck, 4000);

  // ─── Config Updates from Popup ────────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type !== 'CFG') return;
    cfg = { ...cfg, ...msg.data };
    const w = document.getElementById('_mcc');
    if (w) {
      w.style.opacity = cfg.opacity;
      placeWidget(w);
    }
    if (state.running) render();
  });

  // ─── Boot ─────────────────────────────────────────────────────────────────────
  chrome.storage.local.get(DEFAULTS, (stored) => {
    cfg = { ...DEFAULTS, ...stored };
    scheduleCheck();
  });

  window.addEventListener('beforeunload', () => {
    navObserver.disconnect();
    endSession();
  });

})();
