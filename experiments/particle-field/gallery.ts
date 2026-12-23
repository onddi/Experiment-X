// A picture gallery for a long list of looks (Style, Head shape): opens from
// the setting's value in Studio as a popover on desktop and a sheet on
// phones. Groups as tabs, a search, a picture per choice from a sprite sheet
// (thumbs/), and Surprise me. Picking applies at once and leaves it open, so
// you can try a few; Esc, ✕ or a tap outside closes it.

export type GallerySpec = {
  label: string;
  sheet: string; // sprite sheet URL: one 128 px cell per option, in options order
  cols: number; // cells across the sheet
  options: [string, string][];
  groups: [string, string[]][]; // group name, option ids
};

const STYLE_SHEET = new URL('./thumbs/styles.webp', import.meta.url).href;
const HEAD_SHEET = new URL('./thumbs/heads.webp', import.meta.url).href;

// A choice's picture as a CSS background, from its place in the sheet.
export function thumbStyle(spec: GallerySpec, id: string, el: HTMLElement) {
  const i = spec.options.findIndex(([k]) => k === id);
  const rows = Math.ceil(spec.options.length / spec.cols);
  if (i < 0) {
    el.style.backgroundImage = '';
    return;
  }
  el.style.backgroundImage = `url("${spec.sheet}")`;
  el.style.backgroundSize = `${spec.cols * 100}% ${rows * 100}%`;
  el.style.backgroundPosition = `${((i % spec.cols) / Math.max(1, spec.cols - 1)) * 100}% ${(Math.floor(i / spec.cols) / Math.max(1, rows - 1)) * 100}%`;
}

export function styleGallery(options: [string, string][]): GallerySpec {
  return {
    label: 'Style',
    sheet: STYLE_SHEET,
    cols: 10,
    options,
    groups: [
      ['Basics', ['plain', 'lines', 'mesh', 'dots', 'shaded', 'camera']],
      ['Drawn', ['cartoon', 'anime', 'shonen', 'ghibli']],
      ['Characters', ['angel', 'demon', 'god', 'monk', 'oni', 'lion', 'eagle', 'bull', 'skull', 'gold']],
      ['Light and energy', ['light', 'dark', 'thermal', 'holo', 'biolum', 'xray', 'glitch']],
      ['Craft', ['kintsugi', 'glass', 'engrave', 'wood', 'stitch', 'mosaic', 'aztec', 'brush', 'ink']],
      ['Materials', ['marble', 'porcelain', 'chrome', 'wax', 'lava', 'clay']],
      ['Graphic', ['type', 'moire', 'circuit', 'mirror']],
      ['Art', ['sketch', 'popart', 'watercolour', 'cubist', 'pixel', 'blueprint', 'chalk']],
      ['Creatures', ['reptile', 'insect', 'treespirit', 'android', 'galaxy']],
      ['Masks and paint', ['tribal', 'venetian', 'noh', 'plague', 'kabuki', 'gasmask', 'calavera', 'doll', 'wireskull', 'luchador', 'warpaint', 'mummy']],
      ['Accessories', ['domino', 'masquerade', 'butterfly', 'opera', 'shades', 'monocle', 'goggles', 'bandana', 'jaw', 'chains', 'jewels']],
    ],
  };
}

export function headGallery(options: [string, string][]): GallerySpec {
  return {
    label: 'Head shape',
    sheet: HEAD_SHEET,
    cols: 10,
    options,
    groups: [
      ['Basics', ['face', 'round', 'egg', 'block']],
      ['Alive', ['shatter', 'melt', 'orbits', 'sliced', 'metal', 'perk', 'sun', 'antennae']],
      ['Horns and crowns', ['horns', 'ears', 'catears', 'crown', 'spikes', 'antlers', 'thorns', 'crystals', 'icespikes', 'unicorn', 'helm', 'circlet', 'laurel', 'flowers', 'candles', 'thornhalo']],
      ['Hats', ['hood', 'wizard', 'tophat', 'turban', 'beanie', 'phones', 'visor', 'veil']],
      ['Head swaps', ['tv', 'lantern', 'fishbowl', 'snowglobe', 'pumpkin', 'disco']],
      ['Materials', ['lowpoly', 'voxel', 'paper', 'balloon', 'knit', 'lattice', 'cage']],
      ['Nature and creatures', ['mushroom', 'coral', 'ivy', 'nest', 'bonsai', 'plumes', 'petals', 'cranes', 'fireflies', 'crest', 'frills', 'tentacles', 'jelly']],
      ['Elements', ['flame', 'waterhalo', 'storm', 'cloud', 'smoke', 'ribbon', 'shards']],
      ['Cosmic', ['halo', 'stars', 'atom', 'saturn', 'planets', 'eclipse', 'blackhole', 'gears', 'word', 'brain']],
      ['Hair and below', ['hair', 'mohawk', 'braids', 'beard', 'collar', 'scarf', 'ruff', 'pauldrons', 'mantle', 'wings']],
    ],
  };
}

// The popover itself. Returns its element; the caller places it on the page
// and closes it (main.ts keeps one menu open at a time).
export function buildGallery(spec: GallerySpec, cur: () => string, pick: (v: string) => void, close: () => void): HTMLElement {
  const m = document.createElement('div');
  m.className = 'gallery';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-label', spec.label);
  const head = document.createElement('div');
  head.className = 'gal-head';
  const title = document.createElement('b');
  title.textContent = spec.label;
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Search';
  search.setAttribute('aria-label', `Search ${spec.label.toLowerCase()}`);
  const surprise = document.createElement('button');
  surprise.type = 'button';
  surprise.className = 'gal-surprise';
  surprise.textContent = 'Surprise me';
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'gal-x';
  x.textContent = '✕';
  x.setAttribute('aria-label', 'Close');
  x.addEventListener('click', close);
  head.append(title, search, surprise, x);
  // Groups as tabs (the Music tab bar's look), All first.
  const tabs = document.createElement('div');
  tabs.className = 'mtabs gal-tabs';
  const grid = document.createElement('div');
  grid.className = 'gal-grid';
  const known = new Set(spec.options.map(([k]) => k));
  const groups: [string, string[]][] = [['All', spec.options.map(([k]) => k)], ...spec.groups.map(([n, ids]) => [n, ids.filter((k) => known.has(k))] as [string, string[]])];
  // Anything not in a group still shows, under its own tab.
  const grouped = new Set(spec.groups.flatMap(([, ids]) => ids));
  const rest = spec.options.map(([k]) => k).filter((k) => !grouped.has(k));
  if (rest.length) groups.push(['More', rest]);
  let tab = 0;
  const label = (id: string) => spec.options.find(([k]) => k === id)?.[1] ?? id;
  const tiles = new Map<string, HTMLButtonElement>();
  for (const [id, text] of spec.options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'gal-tile';
    const pic = document.createElement('i');
    thumbStyle(spec, id, pic);
    const t = document.createElement('span');
    t.textContent = text;
    b.append(pic, t);
    b.addEventListener('click', () => {
      pick(id);
      mark();
    });
    tiles.set(id, b);
  }
  const mark = () => {
    const c = cur();
    tiles.forEach((b, id) => {
      b.classList.toggle('on', id === c);
      b.setAttribute('aria-pressed', String(id === c));
    });
  };
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const ids = q ? spec.options.map(([k]) => k).filter((k) => label(k).toLowerCase().includes(q)) : groups[tab][1];
    grid.textContent = '';
    for (const id of ids) grid.append(tiles.get(id)!);
    tabs.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', !q && i === tab));
    if (!ids.length) {
      const none = document.createElement('p');
      none.className = 'gal-none';
      none.textContent = 'Nothing matches';
      grid.append(none);
    }
    mark();
  };
  groups.forEach(([name], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.addEventListener('click', () => {
      tab = i;
      search.value = '';
      draw();
      grid.scrollTop = 0;
    });
    tabs.append(b);
  });
  search.addEventListener('input', draw);
  // Surprise me: any other choice in the shown tab (or the search's results).
  surprise.addEventListener('click', () => {
    const shown = [...tiles.entries()].filter(([, b]) => b.isConnected).map(([id]) => id).filter((id) => id !== cur());
    if (!shown.length) return;
    const id = shown[Math.floor(Math.random() * shown.length)];
    pick(id);
    mark();
    tiles.get(id)!.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  m.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  });
  m.append(head, tabs, grid);
  // Open on the current choice's group.
  const c = cur();
  const g = groups.findIndex(([, ids], i) => i > 0 && ids.includes(c));
  tab = g > 0 ? g : 0;
  draw();
  requestAnimationFrame(() => tiles.get(c)?.scrollIntoView({ block: 'nearest' }));
  return m;
}
