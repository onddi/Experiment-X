// Feed: the field with three buttons, Shuffle, Favorite and Mute (see layerboot's FEED).
// Shuffle: tap = new sound and visuals, double tap = sound only, hold = visuals
// only. The button sinks on press and a ring fills while you hold.
// Heart: tap keeps the scene and its song as a favorite (tap again to let it
// go); hold opens the favorites, to play one or remove it.
// Mute silences the sound and stops the field reacting to it.

export type FeedFav = { id: string; name: string; thumb: string; at: number; snap: Record<string, unknown> };

export type FeedApi = {
  both: () => void;
  sound: () => void;
  visuals: () => void;
  muted: () => boolean;
  setMuted: (on: boolean) => void;
  /** The scene and song playing now, with a small picture of the field. */
  capture: () => Omit<FeedFav, 'id' | 'at'>;
  play: (snap: Record<string, unknown>) => void;
};

const HOLD_MS = 480;
const DOUBLE_MS = 280;
const FAVS_KEY = 'particle-field:feed-favs';
const MAX_FAVS = 60;

const svg = (body: string, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const SHUFFLE = svg('<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>', 'feed-ico');
const HEART = svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', 'feed-ico');
const SPEAKER = '<path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor"/>';
const SOUND_ON = svg(`${SPEAKER}<path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>`);
const SOUND_OFF = svg(`${SPEAKER}<path d="M16 9l6 6M22 9l-6 6"/>`);
const CLOSE = svg('<path d="M6 6l12 12M18 6 6 18"/>');
// The hold ring: a circle drawn as it fills (circumference of r=30 is ~188.5).
const RING = '<svg class="feed-ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30"/></svg>';

const readFavs = (): FeedFav[] => {
  try {
    const v = JSON.parse(localStorage.getItem(FAVS_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
function writeFavs(list: FeedFav[]) {
  // Too big for storage: drop the oldest until it fits.
  for (let l = list.slice(0, MAX_FAVS); ; l = l.slice(0, -1)) {
    try {
      localStorage.setItem(FAVS_KEY, JSON.stringify(l));
      return l;
    } catch {
      if (!l.length) return l;
    }
  }
}

/**
 * Press handling shared by Shuffle and the heart: the button sinks, a ring
 * fills from a moment in, and a hold fires at HOLD_MS. `tap` gets the press
 * that ended before that; with `double`, a tap first waits for a second one.
 */
function gestures(btn: HTMLElement, on: { tap: () => void; hold: () => void; double?: () => void }) {
  let down = false;
  let held = false;
  let holdTimer = 0;
  let ringTimer = 0;
  let waitTimer = 0;
  const fired = () => {
    btn.classList.remove('fired');
    void btn.offsetWidth;
    btn.classList.add('fired');
  };
  const clear = () => {
    clearTimeout(holdTimer);
    clearTimeout(ringTimer);
    down = false;
    btn.classList.remove('pressing', 'holding');
  };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    if (waitTimer && on.double) {
      // The second tap of a double tap: at once, and its release does nothing.
      clearTimeout(waitTimer);
      waitTimer = 0;
      btn.classList.remove('waiting');
      held = true;
      down = true;
      btn.classList.add('pressing');
      fired();
      on.double();
      return;
    }
    btn.setPointerCapture(e.pointerId);
    down = true;
    held = false;
    btn.classList.add('pressing');
    ringTimer = window.setTimeout(() => btn.classList.add('holding'), 110);
    holdTimer = window.setTimeout(() => {
      held = true;
      btn.classList.remove('holding');
      fired();
      on.hold();
    }, HOLD_MS);
  });
  btn.addEventListener('pointerup', () => {
    if (!down) return;
    const wasHeld = held;
    clear();
    if (wasHeld) return;
    if (!on.double) {
      fired();
      return on.tap();
    }
    btn.classList.add('waiting');
    waitTimer = window.setTimeout(() => {
      waitTimer = 0;
      btn.classList.remove('waiting');
      fired();
      on.tap();
    }, DOUBLE_MS);
  });
  btn.addEventListener('pointercancel', clear);
  // Keyboard (Enter or Space on the focused button): a tap, no wait.
  btn.addEventListener('click', (e) => {
    if (e.detail === 0) {
      fired();
      on.tap();
    }
  });
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  return { busy: () => down || !!waitTimer };
}

export function mountFeed(stage: HTMLElement, api: FeedApi) {
  const bar = document.createElement('div');
  bar.className = 'feed-bar';
  bar.innerHTML = `<button type="button" class="feed-mute"></button><button type="button" class="feed-fav" aria-label="Favorite: tap to keep this scene, hold for your favorites">${RING}${HEART}</button><button type="button" class="feed-shuffle" aria-label="Shuffle: tap for sound and visuals, double tap for sound only, hold for visuals only">${RING}${SHUFFLE}</button>`;
  stage.append(bar);
  const mute = bar.querySelector<HTMLButtonElement>('.feed-mute')!;
  const fav = bar.querySelector<HTMLButtonElement>('.feed-fav')!;
  const shuf = bar.querySelector<HTMLButtonElement>('.feed-shuffle')!;

  // --- Favorites ---
  let favs = readFavs();
  // The favorite showing now (kept or played), until the next shuffle.
  let current: string | null = null;
  const paintFav = () => {
    fav.classList.toggle('on', !!current);
    fav.setAttribute('aria-pressed', String(!!current));
  };
  function toggleFav() {
    if (current) {
      favs = writeFavs(favs.filter((f) => f.id !== current));
      current = null;
    } else {
      const f: FeedFav = { ...api.capture(), id: Math.random().toString(36).slice(2, 10), at: Date.now() };
      favs = writeFavs([f, ...favs]);
      current = favs.some((x) => x.id === f.id) ? f.id : null;
    }
    paintFav();
    if (list.isConnected) drawList();
  }

  const list = document.createElement('div');
  list.className = 'feed-favs';
  list.setAttribute('role', 'dialog');
  list.setAttribute('aria-label', 'Favorites');
  function drawList() {
    list.innerHTML = `<header><b>Favorites</b><button type="button" class="feed-favs-x" aria-label="Close">${CLOSE}</button></header>`;
    list.querySelector('.feed-favs-x')!.addEventListener('click', closeList);
    const grid = document.createElement('div');
    grid.className = 'feed-favs-grid';
    if (!favs.length) grid.innerHTML = '<p class="feed-favs-empty">Nothing kept yet. Tap the heart to keep a scene.</p>';
    for (const f of favs) {
      const item = document.createElement('div');
      item.className = `feed-fav-item${f.id === current ? ' on' : ''}`;
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'feed-fav-play';
      play.setAttribute('aria-label', `Play ${f.name}`);
      play.innerHTML = `<img alt="" src="${f.thumb}"><span></span>`;
      play.querySelector('span')!.textContent = f.name;
      play.addEventListener('click', () => {
        api.play(f.snap);
        current = f.id;
        paintFav();
        closeList();
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'feed-fav-del';
      del.setAttribute('aria-label', `Remove ${f.name}`);
      del.innerHTML = CLOSE;
      del.addEventListener('click', () => {
        favs = writeFavs(favs.filter((x) => x.id !== f.id));
        if (current === f.id) current = null;
        paintFav();
        drawList();
      });
      item.append(play, del);
      grid.append(item);
    }
    list.append(grid);
  }
  function openList() {
    favs = readFavs();
    drawList();
    stage.append(list);
    document.documentElement.classList.add('feed-list-open');
  }
  function closeList() {
    list.remove();
    document.documentElement.classList.remove('feed-list-open');
    wake();
  }
  // A tap outside the list closes it (and does nothing else).
  window.addEventListener('pointerdown', (e) => {
    if (!list.isConnected || list.contains(e.target as Node) || fav.contains(e.target as Node)) return;
    e.stopPropagation();
    e.preventDefault();
    closeList();
  }, true);

  // --- Shuffle ---
  const shuffle = (what: 'both' | 'sound' | 'visuals') => {
    api[what]();
    // The sound alone keeps the look, but not the favorite it was.
    current = null;
    paintFav();
  };
  const shufG = gestures(shuf, { tap: () => shuffle('both'), double: () => shuffle('sound'), hold: () => shuffle('visuals') });
  const favG = gestures(fav, { tap: toggleFav, hold: () => (list.isConnected ? closeList() : openList()) });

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
  });
  paintMute();
  // The app can mute itself (when the phone struggles): keep the button true.
  setInterval(paintMute, 1000);

  // Keys: Space or D shuffles both, S sound, V visuals, F favorite, L the list,
  // M mutes, Escape closes the list. Nothing else.
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopPropagation();
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'd') shuffle('both');
    else if (k === 's') shuffle('sound');
    else if (k === 'v') shuffle('visuals');
    else if (k === 'f') toggleFav();
    else if (k === 'l') (list.isConnected ? closeList() : openList());
    else if (k === 'escape' && list.isConnected) closeList();
    else if (k === 'm') mute.click();
    else return;
    e.preventDefault();
  }, true);

  // The buttons fade after a few quiet seconds, never mid-gesture or while the
  // list is open. A touch, mouse move or key brings them back; while hidden
  // they let touches through to the field.
  const IDLE_MS = 3500;
  let idleTimer = 0;
  function wake() {
    bar.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      if (shufG.busy() || favG.busy() || list.isConnected) return wake();
      bar.classList.add('idle');
    }, IDLE_MS);
  }
  for (const ev of ['pointerdown', 'pointermove', 'keydown'] as const) window.addEventListener(ev, wake, { capture: true, passive: true });
  wake();
}
