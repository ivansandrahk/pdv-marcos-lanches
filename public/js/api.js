export async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erro ${res.status}`);
  }
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    const m = path.match(/^\/api\/tenants\/([^/]+)/);
    if (m) triggerImmediateSync(decodeURIComponent(m[1]));
  }
  return data;
}

// Hybrid Real-Time Sync: Instant local BroadcastChannel (<5ms) + Non-blocking Versioned Poll (1.2s for cross-device Wi-Fi phones)
const sharedStreams = new Map();

export function subscribeTenantStream(slug, onEvent) {
  let entry = sharedStreams.get(slug);
  if (!entry) {
    entry = {
      listeners: new Set(),
      lastRev: 0,
      seenRevs: new Set(),
      timer: null,
      inFlight: false,
      bc: typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`mesapronta_${slug}`) : null
    };
    sharedStreams.set(slug, entry);

    const dispatch = (ev) => {
      if (!ev || !ev.type) return;
      if (ev.rev && entry.seenRevs.has(ev.rev)) return;
      if (ev.rev) {
        entry.seenRevs.add(ev.rev);
        if (ev.rev > entry.lastRev) entry.lastRev = ev.rev;
        if (entry.seenRevs.size > 100) {
          const first = entry.seenRevs.values().next().value;
          entry.seenRevs.delete(first);
        }
      }
      for (const fn of entry.listeners) {
        try { fn(ev.type, ev); } catch {}
      }
    };

    if (entry.bc) {
      entry.bc.onmessage = (msg) => {
        if (msg.data?.type === 'ping_sync') {
          pollOnce();
        } else {
          dispatch(msg.data);
        }
      };
    }

    const pollOnce = async () => {
      if (!sharedStreams.has(slug) || entry.inFlight) return;
      entry.inFlight = true;
      try {
        const res = await fetch(`/api/tenants/${encodeURIComponent(slug)}/events?since=${entry.lastRev}`, {
          cache: 'no-store'
        });
        if (res.ok) {
          const data = await res.json();
          if (entry.lastRev === 0) {
            entry.lastRev = data.rev || 1;
          } else if (Array.isArray(data.events) && data.events.length > 0) {
            for (const ev of data.events) {
              dispatch(ev);
              if (entry.bc) {
                try { entry.bc.postMessage(ev); } catch {}
              }
            }
          }
        }
      } catch {
        // Ignore transient network errors
      } finally {
        entry.inFlight = false;
      }
    };

    entry.pollOnce = pollOnce;
    // Initial rev sync + lightweight 1.2s cross-device polling
    setTimeout(() => {
      pollOnce();
      entry.timer = setInterval(pollOnce, 1200);
    }, 150);
  }

  entry.listeners.add(onEvent);

  return () => {
    entry.listeners.delete(onEvent);
    if (entry.listeners.size === 0) {
      clearInterval(entry.timer);
      if (entry.bc) entry.bc.close();
      sharedStreams.delete(slug);
    }
  };
}

export function triggerImmediateSync(slug) {
  const entry = sharedStreams.get(slug);
  if (entry?.pollOnce) entry.pollOnce();
  if (entry?.bc) {
    try { entry.bc.postMessage({ type: 'ping_sync' }); } catch {}
  }
}

export function showToast(message, type = 'info', duration = 3500) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const icons = { success: '✅', warning: '🔔', error: '⚠️', info: 'ℹ️' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${escapeHtml(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(16px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, duration);
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function formatBRL(value) {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

export function formatElapsed(fromTimestamp) {
  if (!fromTimestamp) return '00:00';
  const secs = Math.max(0, Math.floor((Date.now() - fromTimestamp) / 1000));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatDurationShort(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m}m ${r}s` : `${m}m`;
}

// Web Audio API Synthesized Chimes (zero external audio dependencies)
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx && typeof window !== 'undefined') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playSound(kind = 'order') {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const patterns = {
      order: [
        { freq: 660, start: 0, dur: 0.14, type: 'triangle' },
        { freq: 880, start: 0.14, dur: 0.24, type: 'triangle' }
      ],
      alert: [
        { freq: 780, start: 0, dur: 0.12, type: 'sine' },
        { freq: 580, start: 0.14, dur: 0.12, type: 'sine' },
        { freq: 780, start: 0.28, dur: 0.18, type: 'sine' }
      ],
      confirm: [
        { freq: 523.25, start: 0, dur: 0.1, type: 'sine' },
        { freq: 659.25, start: 0.09, dur: 0.1, type: 'sine' },
        { freq: 783.99, start: 0.18, dur: 0.22, type: 'sine' }
      ],
      status: [
        { freq: 587.33, start: 0, dur: 0.14, type: 'sine' }
      ]
    };

    const notes = patterns[kind] || patterns.order;
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.14, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Ignore autoplay blocks until first user interaction
  }
}

export function setThemeColor(hex) {
  if (!hex) return;
  document.documentElement.style.setProperty('--brand', hex);
  document.documentElement.style.setProperty('--brand-soft', `${hex}22`);
}
