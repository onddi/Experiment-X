// Feed: the field with only two buttons, Shuffle and Mute (see layerboot's FEED).
// Shuffle: tap = new sound and visuals, double tap = sound only, hold = visuals
// only. The ring fills while you hold and a caption says what will happen, so
// the three gestures teach themselves. Mute silences the sound and stops the
// field reacting to it.

export type FeedApi = {
  both: () => void;
  sound: () => void;
  visuals: () => void;
  muted: () => boolean;
  setMuted: (on: boolean) => void;
};

const HOLD_MS = 480;
const DOUBLE_MS = 280;

const svg = (body: string, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const SHUFFLE = svg('<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>', 'feed-ico');
const SPEAKER = '<path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor"/>';
const SOUND_ON = svg(`${SPEAKER}<path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>`);
const SOUND_OFF = svg(`${SPEAKER}<path d="M16 9l6 6M22 9l-6 6"/>`);
// The hold ring: a circle drawn as it fills (circumference of r=30 is ~188.5).
const RING = '<svg class="feed-ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30"/></svg>';

export function mountFeed(stage: HTMLElement, api: FeedApi) {
  const bar = document.createElement('div');
  bar.className = 'feed-bar';
  bar.innerHTML = `<div class="feed-cap" aria-live="polite"></div><button type="button" class="feed-mute"></button><button type="button" class="feed-shuffle" aria-label="Shuffle: tap for sound and visuals, double tap for sound only, hold for visuals only">${RING}${SHUFFLE}</button>`;
  stage.append(bar);
  const cap = bar.querySelector<HTMLElement>('.feed-cap')!;
  const mute = bar.querySelector<HTMLButtonElement>('.feed-mute')!;
  const shuf = bar.querySelector<HTMLButtonElement>('.feed-shuffle')!;

  let capTimer = 0;
  function say(text: string, ms = 1400) {
    clearTimeout(capTimer);
    cap.textContent = text;
    cap.classList.add('on');
    if (ms) capTimer = window.setTimeout(() => cap.classList.remove('on'), ms);
  }
  const hush = () => {
    clearTimeout(capTimer);
    cap.classList.remove('on');
  };

  // The button answers each gesture with a pulse.
  function fire(what: 'both' | 'sound' | 'visuals') {
    api[what]();
    shuf.classList.remove('fired');
    void shuf.offsetWidth;
    shuf.classList.add('fired');
    say(what === 'both' ? 'Sound + visuals' : what === 'sound' ? 'Sound only' : 'Visuals only');
  }

  // --- Shuffle gestures ---
  let down = false;
  let held = false;
  let holdTimer = 0;
  let hintTimer = 0;
  let waitTimer = 0;
  const clearPress = () => {
    clearTimeout(holdTimer);
    clearTimeout(hintTimer);
    down = false;
    shuf.classList.remove('pressing', 'holding');
  };
  shuf.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // The second tap of a double tap: sound only, at once.
    if (waitTimer) {
      clearTimeout(waitTimer);
      waitTimer = 0;
      shuf.classList.remove('waiting');
      held = true; // its release does nothing
      down = true;
      shuf.classList.add('pressing');
      fire('sound');
      return;
    }
    shuf.setPointerCapture(e.pointerId);
    down = true;
    held = false;
    shuf.classList.add('pressing');
    // A short moment in, the ring starts filling and the caption says what a hold does.
    hintTimer = window.setTimeout(() => {
      shuf.classList.add('holding');
      say('Keep holding: visuals only', 0);
    }, 110);
    holdTimer = window.setTimeout(() => {
      held = true;
      shuf.classList.remove('holding');
      fire('visuals');
    }, HOLD_MS);
  });
  shuf.addEventListener('pointerup', () => {
    if (!down) return;
    const wasHeld = held;
    clearPress();
    if (wasHeld) return;
    // A tap: wait a moment for a second one.
    shuf.classList.add('waiting');
    say('Tap again: sound only', 0);
    waitTimer = window.setTimeout(() => {
      waitTimer = 0;
      shuf.classList.remove('waiting');
      fire('both');
    }, DOUBLE_MS);
  });
  shuf.addEventListener('pointercancel', () => {
    clearPress();
    hush();
  });
  // Keyboard on the button: Enter or Space taps (the tap path, no wait).
  shuf.addEventListener('click', (e) => {
    if (e.detail === 0) fire('both');
  });
  shuf.addEventListener('contextmenu', (e) => e.preventDefault());

  // --- Mute ---
  function paintMute() {
    const m = api.muted();
    mute.innerHTML = m ? SOUND_OFF : SOUND_ON;
    mute.setAttribute('aria-pressed', String(m));
    mute.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
    mute.classList.toggle('on', m);
  }
  mute.addEventListener('click', () => {
    api.setMuted(!api.muted());
    paintMute();
    say(api.muted() ? 'Muted · the field rests' : 'Sound on');
  });
  paintMute();
  // The app can mute itself (when the phone struggles): keep the button true.
  setInterval(paintMute, 1000);

  // Keys: Space or D shuffles both, S sound, V visuals, M mutes. Nothing else.
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopPropagation();
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'd') fire('both');
    else if (k === 's') fire('sound');
    else if (k === 'v') fire('visuals');
    else if (k === 'm') mute.click();
    else return;
    e.preventDefault();
  }, true);

  // The buttons fade after a few quiet seconds, never mid-gesture or while a
  // caption shows. A touch, mouse move or key brings them back; while hidden
  // they let touches through to the field.
  const IDLE_MS = 3500;
  let idleTimer = 0;
  function wake() {
    bar.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      if (down || waitTimer || cap.classList.contains('on')) return wake();
      bar.classList.add('idle');
    }, IDLE_MS);
  }
  for (const ev of ['pointerdown', 'pointermove', 'keydown'] as const) window.addEventListener(ev, wake, { capture: true, passive: true });
  wake();

  // First visit: the gestures, once.
  try {
    if (!localStorage.getItem('pf-feed-hint')) {
      localStorage.setItem('pf-feed-hint', '1');
      setTimeout(() => say('Tap: both · Double tap: sound · Hold: visuals', 4200), 600);
    }
  } catch {
    // No storage: no hint.
  }
}
