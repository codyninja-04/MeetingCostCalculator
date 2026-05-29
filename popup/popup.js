'use strict';

// ─── Defaults ──────────────────────────────────────────────────────────────────
const DEFAULTS = {
  hourlyRate: 75,
  currency: 'USD',
  position: 'bottom-right',
  opacity: 0.92,
  manualCount: 0,
};

const SYMBOLS = { USD: '$', EUR: '€', GBP: '£', INR: '₹', CAD: 'C$', AUD: 'A$' };
const SCENARIOS = [0.25, 0.5, 1, 2]; // hours

let cfg = { ...DEFAULTS };

// ─── Helpers ───────────────────────────────────────────────────────────────────
function $(id) { return document.getElementById(id); }

function fmt(amount) {
  const sym = SYMBOLS[cfg.currency] || '$';
  if (amount >= 10_000) return `${sym}${(amount / 1_000).toFixed(1)}k`;
  if (amount >= 1_000)  return `${sym}${(amount / 1_000).toFixed(2)}k`;
  return `${sym}${amount.toFixed(0)}`;
}

// ─── Render helpers ────────────────────────────────────────────────────────────
function renderUI() {
  $('hourly-rate').value = cfg.hourlyRate;
  $('currency').value    = cfg.currency;
  $('rate-sym').textContent = SYMBOLS[cfg.currency] || '$';

  const opPct = Math.round(cfg.opacity * 100);
  $('opacity-range').value = cfg.opacity;
  $('opacity-val').textContent = `${opPct}%`;

  const manualOn = cfg.manualCount > 0;
  $('manual-toggle').checked = manualOn;
  $('manual-count').value = cfg.manualCount || '';
  $('manual-body').classList.toggle('visible', manualOn);

  document.querySelectorAll('.pos-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.pos === cfg.position);
  });

  renderEstimates();
}

function renderEstimates() {
  const n = cfg.manualCount > 0 ? cfg.manualCount : 4;
  const rate = cfg.hourlyRate;
  const sym = SYMBOLS[cfg.currency] || '$';

  $('estimate-basis').textContent = `${n} people · ${sym}${rate}/hr`;

  SCENARIOS.forEach((hours, i) => {
    const cost = rate * n * hours;
    $(`e${i}`).textContent = fmt(cost);
  });
}

// ─── Persist & Push ────────────────────────────────────────────────────────────
function save() {
  chrome.storage.local.set(cfg);
  pushToTab();
}

function pushToTab() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs?.[0];
    if (!tab?.url?.includes('meet.google.com')) return;
    chrome.tabs.sendMessage(tab.id, { type: 'CFG', data: cfg }).catch(() => {});
  });
}

// ─── Status ────────────────────────────────────────────────────────────────────
function checkStatus() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const inMeet = tabs?.[0]?.url?.includes('meet.google.com');
    $('status-dot').classList.toggle('live', !!inMeet);
    $('status-text').textContent = inMeet
      ? 'Tracking active — widget visible in Meet'
      : 'Open a Google Meet call to start';
  });
}

// ─── Event Wiring ──────────────────────────────────────────────────────────────
$('hourly-rate').addEventListener('input', function () {
  const v = parseInt(this.value);
  if (!isNaN(v) && v > 0) { cfg.hourlyRate = v; save(); renderEstimates(); }
});

$('currency').addEventListener('change', function () {
  cfg.currency = this.value;
  $('rate-sym').textContent = SYMBOLS[this.value] || '$';
  save();
  renderEstimates();
});

$('opacity-range').addEventListener('input', function () {
  cfg.opacity = parseFloat(this.value);
  $('opacity-val').textContent = `${Math.round(cfg.opacity * 100)}%`;
  save();
});

document.querySelectorAll('.pos-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.pos-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    cfg.position = btn.dataset.pos;
    save();
  });
});

$('manual-toggle').addEventListener('change', function () {
  $('manual-body').classList.toggle('visible', this.checked);
  if (!this.checked) {
    cfg.manualCount = 0;
    save();
    renderEstimates();
  }
});

$('manual-count').addEventListener('input', function () {
  const v = parseInt(this.value);
  if (!isNaN(v) && v >= 1) {
    cfg.manualCount = v;
    save();
    renderEstimates();
  }
});

// ─── Boot ──────────────────────────────────────────────────────────────────────
chrome.storage.local.get(DEFAULTS, (stored) => {
  cfg = { ...DEFAULTS, ...stored };
  renderUI();
  checkStatus();
});
