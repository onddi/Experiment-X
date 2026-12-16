// The Top layer: this page loaded a second time (in a see-through frame, with
// ?layer=top) over the field. Imported first, before anything reads storage,
// so that copy keeps every saved thing (its settings, panel state …) apart from
// the base page, and so it never reaches the microphone, the camera or the
// speakers: the base layer owns all of those.
// ?layer=bottom is the same, laid under the field instead (with its own saved
// things, and its own background: the field over it turns see-through).
const ROLE = new URLSearchParams(location.search).get('layer');
// Feed (experiments/particle-feed): the field with only Shuffle and Mute. Its
// page marks <html data-mode="feed">. It keeps every saved thing apart under
// its own names, so feeding never touches your scenes, locks or settings.
export const FEED = document.documentElement.dataset.mode === 'feed';
if (FEED) {
  const own = (k: string) => (/^(particle-field|pf-)/.test(k) ? `pffeed:${k}` : k);
  const S = Storage.prototype;
  const get = S.getItem;
  const put = S.setItem;
  const del = S.removeItem;
  S.getItem = function (k: string) {
    return get.call(this, own(k));
  };
  S.setItem = function (k: string, v: string) {
    put.call(this, own(k), v);
  };
  S.removeItem = function (k: string) {
    del.call(this, own(k));
  };
  document.documentElement.classList.add('feed');
}
export const LAYER_ROLE: 'top' | 'bottom' | '' = ROLE === 'top' || ROLE === 'bottom' ? ROLE : '';
export const TOP_LAYER = LAYER_ROLE !== '';

if (TOP_LAYER) {
  // Your saved scenes (and palettes) are one list for both layers: a scene
  // saved while editing the top layer shows up on the base too.
  const SHARED = new Set(['particle-field:my-presets', 'particle-field:my-palettes']);
  const ns = LAYER_ROLE === 'top' ? 'pftop:' : 'pfbot:';
  const own = (k: string) => (/^(particle-field|pf-)/.test(k) && !SHARED.has(k) ? `${ns}${k}` : k);
  const S = Storage.prototype;
  const get = S.getItem;
  const put = S.setItem;
  const del = S.removeItem;
  S.getItem = function (k: string) {
    return get.call(this, own(k));
  };
  S.setItem = function (k: string, v: string) {
    put.call(this, own(k), v);
  };
  S.removeItem = function (k: string) {
    del.call(this, own(k));
  };
  // No microphone, camera, screen or tab capture.
  const md = navigator.mediaDevices as MediaDevices | undefined;
  if (md) {
    const no = () => Promise.reject(new DOMException('The top layer has no media', 'NotAllowedError'));
    md.getUserMedia = no;
    if ('getDisplayMedia' in md) md.getDisplayMedia = no;
  }
  // Nothing it makes can be heard.
  if (typeof AudioContext !== 'undefined') {
    const AC = AudioContext;
    // Every context starts suspended and can't be resumed.
    window.AudioContext = class extends AC {
      constructor(o?: AudioContextOptions) {
        super(o);
        void AC.prototype.suspend.call(this);
      }
      resume() {
        return Promise.resolve();
      }
    };
  }
  document.documentElement.classList.add('top-layer');
}
