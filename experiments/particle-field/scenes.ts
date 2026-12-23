// Scenes and vibes: the ready-made recipes. Pure data.
import { DEFAULTS, type Settings } from './settings.ts';
import { SOUND_PRESETS } from './soundpresets.ts';

const anim = (m: Record<string, unknown>) => JSON.stringify(m);
export const PRESETS: [string, Partial<Settings>][] = [
  ['Drift', { ...DEFAULTS }],
  ['Silk', { count: 3000, size: 1, render: 'streaks', flow: 1, flowScale: 0.003, flowSpeed: 0.15, trail: 0.95, friction: 0.06, jitter: 0.01, palette: 'ocean', colorBy: 'direction', glow: true, pointerMode: 'vortex', radius: 180, force: 0.5 }],
  ['Embers', { count: 1500, size: 2.2, render: 'embers', flow: 0.5, flowScale: 0.008, flowSpeed: 0.6, trail: 0.85, friction: 0.03, jitter: 0.15, palette: 'ember', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 150, force: 1, click: 'emit' }],
  ['Constellation', { count: 500, size: 2, render: 'links', linkDist: 90, flow: 0.1, flowSpeed: 0.1, trail: 0, friction: 0.02, jitter: 0.04, palette: 'blueprint', colorBy: 'palette', glow: false, pointerMode: 'attract', radius: 200, force: 0.3, click: 'ripple' }],
  ['Neon storm', { count: 4000, size: 1.2, render: 'streaks', flow: 1.6, flowScale: 0.012, flowSpeed: 1, trail: 0.7, friction: 0.05, jitter: 0.05, speed: 1.6, palette: 'neon', colorBy: 'speed', glow: true, pointerMode: 'vortex', radius: 220, force: 1.2, click: 'shockwave' }],
  ['Dusk', { count: 2200, size: 1.3, render: 'streaks', flow: 0.7, flowScale: 0.004, flowSpeed: 0.25, trail: 0.92, friction: 0.05, jitter: 0.02, palette: 'sunset', colorBy: 'vertical', glow: true, pointerMode: 'vortex', radius: 160, force: 0.7 }],
  ['Heat', { count: 3500, size: 2, render: 'dots', flow: 0.4, flowScale: 0.006, flowSpeed: 0.3, trail: 0.85, friction: 0.04, jitter: 0.03, palette: 'infra', colorBy: 'pointer', glow: true, pointerMode: 'attract', radius: 160, force: 0.5, click: 'implode' }],
  ['Fireflies', { lifespan: 5, lifeFade: 'swell', count: 400, size: 1.6, render: 'glow', flow: 0.3, flowScale: 0.003, flowSpeed: 0.1, trail: 0.6, friction: 0.05, jitter: 0.08, palette: 'gold', colorBy: 'palette', glow: true, pointerMode: 'attract', radius: 220, force: 0.3, click: 'gather' }],
  ['Bokeh', { lifespan: 9, lifeFade: 'swell', lifeSize: 'grow', sizeVar: 0.5, count: 250, size: 3, render: 'bokeh', flow: 0.2, flowScale: 0.002, flowSpeed: 0.08, trail: 0, friction: 0.04, jitter: 0.02, palette: 'candy', colorBy: 'palette', glow: true, pointerMode: 'repel', radius: 200, force: 0.3, click: 'ripple' }],
  ['Confetti', { count: 700, size: 3.2, render: 'mixed', mixStyles: 'squares,petals,crosses,circles,sparkles', glyphSet: 'shapes', flow: 0.3, flowScale: 0.004, flowSpeed: 0.3, gravity: 0.15, trail: 0, friction: 0.04, jitter: 0.06, palette: 'risograph', colorBy: 'palette', glow: false, pointerMode: 'vortex', radius: 180, force: 0.7, click: 'emit' }],
  ['Digital rain', { count: 900, size: 2.4, render: 'glyphs', glyphSet: 'katakana', glyphPick: 'random', glyphChange: 'flicker', glyphRate: 0.02, glyphFont: 'mono', glyphScale: 1, glyphRotate: 'none', gravity: 1, flow: 0, trail: 0.88, friction: 0.03, jitter: 0, speed: 1, palette: 'toxic', colorBy: 'speed', glow: false, pointerMode: 'repel', radius: 120, force: 0.6, click: 'ripple' }],
  ['ASCII', { count: 2500, size: 2, render: 'glyphs', glyphSet: 'density', glyphPick: 'speed', glyphChange: 'fixed', glyphFont: 'mono', glyphScale: 1, glyphRotate: 'none', flow: 0.8, flowScale: 0.004, flowSpeed: 0.3, trail: 0, friction: 0.05, jitter: 0.02, palette: 'mono', colorBy: 'speed', glow: false, pointerMode: 'vortex', radius: 180, force: 0.8, click: 'gather' }],
  ['Compass', { count: 700, size: 2.2, render: 'glyphs', glyphSet: 'arrows', glyphPick: 'heading', glyphFont: 'sans', glyphScale: 1.2, glyphRotate: 'none', flow: 1, flowScale: 0.003, flowSpeed: 0.2, trail: 0.3, friction: 0.05, jitter: 0.01, palette: 'ice', colorBy: 'direction', glow: false, pointerMode: 'vortex', radius: 200, force: 0.6 }],
  ['Ink', { count: 2500, size: 1, render: 'streaks', flow: 1, flowScale: 0.003, flowSpeed: 0.12, trail: 0.96, friction: 0.06, jitter: 0.01, palette: 'paper', colorBy: 'speed', glow: false, pointerMode: 'vortex', radius: 180, force: 0.5, click: 'gather' }],
  ['Snowfall', { count: 1400, size: 3.4, render: 'circles', gravity: 0.25, flow: 0.25, flowScale: 0.002, flowSpeed: 0.1, trail: 0, friction: 0.05, jitter: 0.05, speed: 0.8, palette: 'ice', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 140, force: 0.5, click: 'ripple' }],
  ['Comet shower', { count: 600, size: 2, render: 'comets', flow: 0.9, flowScale: 0.003, flowSpeed: 0.3, speed: 1.8, trail: 0.5, friction: 0.02, jitter: 0.02, palette: 'cyber', colorBy: 'speed', glow: true, pointerMode: 'vortex', radius: 200, force: 0.8, click: 'shockwave' }],
  // Fluid: a real fluid carries them, so a swipe leaves a current that keeps going and curls.
  ['Stir the water', { count: 9000, size: 1.4, render: 'dots', flow: 1.5, flowType: 'fluid', flowScale: 0.003, flowSpeed: 0.3, trail: 0.92, friction: 0.04, jitter: 0.01, palette: 'ocean', colorBy: 'direction', glow: true, pointerMode: 'none', click: 'none' }],
  ['Ink in water', { count: 7000, size: 1, render: 'streaks', flow: 1.3, flowType: 'fluid', flowScale: 0.003, flowSpeed: 0.15, trail: 0.97, friction: 0.05, jitter: 0.01, palette: 'paper', colorBy: 'speed', glow: false, pointerMode: 'none', click: 'none' }],
  ['Smoke stirrer', { count: 12000, size: 1.2, render: 'smoke', flow: 1.4, flowType: 'fluid', flowScale: 0.004, flowSpeed: 0.4, trail: 0.6, friction: 0.04, jitter: 0.02, palette: 'aurora', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none' }],
  ['Paint pot', { count: 10000, size: 1.6, render: 'liquid', flow: 1.3, flowType: 'fluid', flowScale: 0.003, flowSpeed: 0.25, trail: 0.5, friction: 0.04, jitter: 0.01, palette: 'candy', colorBy: 'horizontal', glow: true, pointerMode: 'none', click: 'none' }],
  ['Plume', { count: 5000, size: 0.8, render: 'dots', emitter: 'line', emitMode: 'steady', emitRate: 0.6, emitX: 0.5, emitY: 0.97, emitSize: 120, emitOut: false, launchSpeed: 4, launchDir: 270, launchSpread: 20, lifespan: 7, lifeFade: 'out', gravity: -1.2, flow: 0.6, flowType: 'fluid', flowScale: 0.003, flowSpeed: 0.2, trail: 0.85, friction: 0.03, jitter: 0.01, palette: 'ember', colorBy: 'age', glow: true, pointerMode: 'none', click: 'none' }],
  // Animated: settings that move by themselves on the bar clock (see animate.ts).
  ['Tidal breath', { lifespan: 6, lifeFade: 'swell', count: 900, size: 2.9, render: 'glow', flow: 0.8, flowType: 'tide', flowScale: 0.003, flowSpeed: 0.12, trail: 0.5, friction: 0.05, jitter: 0.05, palette: 'ocean', colorBy: 'radial', glow: true, pointerMode: 'attract', radius: 220, force: 0.3, click: 'gather',
    anim: anim({ size: { m: 'wave', s: 'sine', b: 2, d: 0.26 }, flow: { m: 'wave', s: 'sine', b: 4, d: 0.38, p: 0.25 }, trail: { m: 'wave', s: 'sine', b: 4, d: 0.35, p: 0.5 }, hueShift: { m: 'wave', s: 'sine', b: 8, d: 0.3 } }) }],
  ['Colour wheel', { count: 2600, size: 1.6, render: 'sparkles', flow: 1, flowType: 'vortex', flowScale: 0.003, flowSpeed: 0.1, trail: 0.85, friction: 0.03, jitter: 0.02, palette: 'neon', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 320, force: 0.9, click: 'gather', lensTwirl: 0.3,
    anim: anim({ hueShift: { m: 'wave', s: 'ramp', b: 4, d: 0.5 }, size: { m: 'wave', s: 'sine', b: 1, d: 0.12 }, lensTwirl: { m: 'wave', s: 'sine', b: 8, d: 0.3 }, flow: { m: 'wave', s: 'tri', b: 4, d: 0.4 } }) }],
  ['Heartbeat lights', { count: 1800, size: 1.5, render: 'sparkles', shape: 'icon', shapeIcon: 'heart', shapeSize: 0.6, flow: 0.1, flowScale: 0.004, flowSpeed: 0.2, trail: 0.5, friction: 0.08, jitter: 0.03, palette: 'sunset', colorBy: 'radial', glow: true, pointerMode: 'repel', radius: 140, force: 0.6, click: 'shockwave',
    anim: anim({ size: { m: 'keys', b: 1, e: 'line', k: [[0, 0], [0.05, 0.45], [0.16, 0], [0.24, 0.32], [0.38, 0]] }, lensGlow: { m: 'keys', b: 1, e: 'line', k: [[0, 0], [0.05, 0.4], [0.16, 0], [0.24, 0.28], [0.38, 0]] }, jitter: { m: 'keys', b: 1, e: 'line', k: [[0, 0], [0.05, 0.3], [0.2, 0]] }, hueShift: { m: 'wave', s: 'drift', b: 8, d: 0.15 } }) }],
  ['Weather front', { count: 2400, size: 1.3, render: 'streaks', flow: 0.4, flowType: 'wind', flowScale: 0.003, flowSpeed: 0.2, wind: 0.35, windDir: 0, gravity: 0, trail: 0.85, friction: 0.03, jitter: 0.02, palette: 'aurora', colorBy: 'horizontal', glow: true, pointerMode: 'repel', radius: 160, force: 0.6, click: 'ripple',
    anim: anim({ wind: { m: 'keys', b: 8, e: 'smooth', k: [[0, -0.35], [0.25, 0.6], [0.4, 0.05], [0.6, 0.65], [0.85, -0.35]] }, windDir: { m: 'wave', s: 'drift', b: 8, d: 0.4 }, gravity: { m: 'wave', s: 'sine', b: 8, d: 0.35 }, trail: { m: 'keys', b: 8, e: 'smooth', k: [[0, -0.6], [0.3, 0.1], [0.6, 0.12], [0.85, -0.6]] } }) }],
  ['Tumbling globe', { count: 3500, size: 1.3, render: 'dots', shape: 'solid', shapeSolid: 'sphere', shapeSize: 0.75, shapeSpin: 0.2, entrance: 'centre', entranceTime: 2.5, flow: 0, trail: 0.4, friction: 0.05, jitter: 0, depth: 1, depthParallax: 0.4, palette: 'blueprint', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 0.7, click: 'shockwave',
    anim: anim({ shapeTilt: { m: 'wave', s: 'sine', b: 4, d: 0.5 }, shapeFacing: { m: 'wave', s: 'ramp', b: 8, d: 0.5 }, depth: { m: 'wave', s: 'tri', b: 4, d: 0.45 }, shapeX: { m: 'wave', s: 'sine', b: 8, d: 0.22 } }) }],
  ['Shifting flock', { count: 900, size: 2, render: 'arrows', flock: 1, flockAlign: 1.2, flockCohesion: 1, flockSep: 0.8, flockRange: 45, flow: 0.15, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.2, speed: 1.2, trail: 0.5, friction: 0.01, jitter: 0.06, palette: 'sunset', colorBy: 'direction', glow: false, pointerMode: 'repel', radius: 160, force: 1, click: 'shockwave',
    anim: anim({ flockCohesion: { m: 'keys', b: 4, e: 'smooth', k: [[0, -0.5], [0.35, 0.5], [0.6, 0.5], [0.8, -0.45]] }, flockSep: { m: 'keys', b: 4, e: 'smooth', k: [[0, 0.5], [0.35, -0.35], [0.6, -0.35], [0.8, 0.45]] }, speed: { m: 'wave', s: 'sine', b: 2, d: 0.18 }, trail: { m: 'wave', s: 'tri', b: 8, d: 0.4 }, hueShift: { m: 'wave', s: 'sine', b: 16, d: 0.25 } }) }],
  ['Glitch pulse', { count: 2600, size: 2.4, render: 'circles', flow: 0.6, flowType: 'cells', flowScale: 0.004, flowSpeed: 0.3, trail: 0.7, friction: 0.04, jitter: 0.03, palette: 'cyber', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 160, force: 0.7, click: 'shockwave',
    anim: anim({ lensSplit: { m: 'keys', b: 1, e: 'step', k: [[0, 0], [0.5, 0.8], [0.56, 0], [0.75, 0.55], [0.8, 0]] }, lensGlitch: { m: 'keys', b: 2, e: 'step', k: [[0, 0], [0.37, 0.7], [0.42, 0], [0.87, 0.9], [0.9, 0]] }, lensTiles: { m: 'keys', b: 4, e: 'step', k: [[0, 0], [0.75, 0.5]] }, hueShift: { m: 'wave', s: 'steps', b: 1, d: 0.4 } }) }],
  ['Orbiting ring', { count: 900, size: 1.6, render: 'dots', shape: 'geo', shapeGeo: 'circle', shapeSize: 0.35, homeStrength: 1.2, flow: 0.2, flowType: 'curl', trail: 0.85, friction: 0.04, jitter: 0.01, palette: 'neon', colorBy: 'horizontal', glow: false, pointerMode: 'repel', radius: 120, force: 0.6, click: 'shockwave',
    anim: anim({ shapeX: { m: 'wave', s: 'sine', b: 4, d: 0.3 }, shapeY: { m: 'wave', s: 'sine', b: 2, d: 0.22, p: 0.25 }, hueShift: { m: 'wave', s: 'ramp', b: 8, d: 0.5 } }) }],
  ['Kaleido bloom', { count: 2200, size: 1.8, render: 'petals', shape: 'pattern', shapePattern: 'sunflower', shapeSize: 0.8, flow: 0.2, flowType: 'curl', trail: 0.6, friction: 0.04, jitter: 0.02, palette: 'sunset', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 160, force: 0.8, click: 'ripple', lensTiles: 3,
    anim: anim({ lensTwirl: { m: 'wave', s: 'sine', b: 8, d: 0.5, p: 0.75 }, shapeAngle: { m: 'wave', s: 'ramp', b: 16, d: 0.5 }, lensRipple: { m: 'wave', s: 'sine', b: 2, d: 0.3, p: 0.75 }, hueShift: { m: 'wave', s: 'sine', b: 8, d: 0.35 } }) }],
  ['Stop motion', { count: 1600, size: 2.6, render: 'squares', flow: 1, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.3, speed: 2, trail: 0.2, friction: 0.04, jitter: 0.02, palette: 'risograph', colorBy: 'direction', glow: false, pointerMode: 'vortex', radius: 180, force: 0.8, click: 'shockwave',
    anim: anim({ speed: { m: 'keys', b: 1, e: 'step', k: [[0, 0.5], [0.25, -0.5], [0.5, 0.5], [0.625, -0.5], [0.75, 0.5], [0.875, -0.5]] }, trail: { m: 'keys', b: 2, e: 'step', k: [[0, 0], [0.5, 0.75]] } }) }],
  ['Warp drive', { count: 2600, size: 1.6, render: 'stars', depth: 1.2, depthParallax: 1, flow: 0.2, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.1, wind: 0.15, windDir: 180, speed: 1, trail: 0.5, friction: 0.03, jitter: 0.01, palette: 'cosmic', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 160, force: 0.5, click: 'ripple',
    anim: anim({ wind: { m: 'keys', b: 8, e: 'smooth', k: [[0, 0], [0.4, 0.7], [0.6, 0.7], [0.9, 0]] }, speed: { m: 'keys', b: 8, e: 'smooth', k: [[0, 0], [0.4, 0.6], [0.6, 0.6], [0.9, 0]] }, trail: { m: 'keys', b: 8, e: 'smooth', k: [[0, 0], [0.4, 0.45], [0.6, 0.45], [0.9, 0]] }, depthParallax: { m: 'wave', s: 'sine', b: 4, d: 0.3 } }) }],
  ['Ribbon dance', { count: 900, size: 2.6, render: 'ribbons', ribbonLen: 24, flow: 1, flowType: 'curl', flowScale: 0.006, flowSpeed: 0.2, trail: 0.4, friction: 0.05, jitter: 0.01, palette: 'neon', colorBy: 'direction', glow: true, pointerMode: 'vortex', radius: 200, force: 0.7, click: 'ripple',
    anim: anim({ ribbonLen: { m: 'wave', s: 'sine', b: 4, d: 0.45 }, flowScale: { m: 'keys', b: 8, e: 'smooth', k: [[0, -0.25], [0.5, 0.35]] }, flow: { m: 'wave', s: 'sine', b: 2, d: 0.35, p: 0.5 }, hueShift: { m: 'wave', s: 'drift', b: 8, d: 0.35 } }) }],
  ['Monsoon', { count: 3000, size: 1.2, render: 'streaks', gravity: 0.6, wind: 0.2, windDir: 0, flow: 0.15, flowType: 'curl', trail: 0.75, friction: 0.02, jitter: 0.01, speed: 1.4, palette: 'ice', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 140, force: 0.7, click: 'ripple',
    anim: anim({ gravity: { m: 'keys', b: 8, e: 'smooth', k: [[0, -0.5], [0.3, 0.4], [0.7, 0.4], [0.9, -0.5]] }, wind: { m: 'wave', s: 'steps', b: 2, d: 0.5 }, windDir: { m: 'keys', b: 8, e: 'smooth', k: [[0, 0], [0.5, 0.5]] }, size: { m: 'wave', s: 'sine', b: 8, d: 0.12 } }) }],
  ['Spinning top', { count: 3200, size: 1.3, render: 'neon', shape: 'solid', shapeSolid: 'saturn', shapeSize: 0.7, shapeSpin: 0.3, flow: 0, trail: 0.7, friction: 0.05, jitter: 0, depth: 1, depthParallax: 0.6, palette: 'vapor', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 0.7, click: 'shockwave',
    anim: anim({ shapeSpin: { m: 'keys', b: 8, e: 'smooth', k: [[0, -0.3], [0.6, 0.7], [0.8, 0.7], [1, -0.3]] }, shapeTilt: { m: 'wave', s: 'sine', b: 2, d: 0.35 }, shapeAngle: { m: 'wave', s: 'sine', b: 4, d: 0.12 }, trail: { m: 'keys', b: 8, e: 'smooth', k: [[0, -0.5], [0.6, 0.25], [0.8, 0.25], [1, -0.5]] } }) }],
  ['Galaxy', { count: 3000, size: 1.4, render: 'sparkles', flow: 0.2, flowScale: 0.003, flowSpeed: 0.1, trail: 0.8, friction: 0.03, jitter: 0.02, palette: 'cosmic', colorBy: 'pointer', glow: true, pointerMode: 'vortex', radius: 320, force: 0.9, click: 'gather' }],
  ['Bubbles', { count: 260, size: 5.5, render: 'bubbles', lifespan: 9, lifeFade: 'edges', gravity: -0.15, flow: 0.3, flowScale: 0.003, flowSpeed: 0.1, trail: 0, friction: 0.05, jitter: 0.04, palette: 'pastel', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 160, force: 0.5, click: 'emit' }],
  ['Campfire', { count: 1300, size: 1.8, sizeVar: 0.5, render: 'embers', emitter: 'point', emitMode: 'steady', emitRate: 0.3, emitX: 0.5, emitY: 0.85, emitOut: false, launchSpeed: 3.5, launchDir: 270, launchSpread: 35, lifespan: 4, lifeFade: 'out', lifeSize: 'shrink', flow: 0.3, flowType: 'waves', flowScale: 0.006, flowSpeed: 0.5, trail: 0.7, friction: 0.03, jitter: 0.1, gravity: -0.2, palette: 'ember', colorBy: 'age', glow: true, pointerMode: 'repel', radius: 120, force: 0.6 }],
  ['Pulse rings', { count: 3000, size: 1.4, render: 'streaks', emitter: 'ring', emitMode: 'burst', burstEvery: 1.6, burstSize: 0.3, emitSize: 60, emitOut: true, launchSpeed: 3, launchSpread: 0, lifespan: 3, lifeFade: 'out', flow: 0.2, flowType: 'curl', trail: 0.8, friction: 0.02, jitter: 0, palette: 'neon', colorBy: 'age', glow: true, pointerMode: 'vortex', radius: 200, force: 0.6 }],
  ['Hello', { count: 4000, size: 1.4, render: 'dots', shape: 'text', shapeText: 'HELLO', shapeSize: 0.8, shapeCycle: 10, flow: 0.6, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.3, trail: 0.75, friction: 0.04, jitter: 0.02, palette: 'aurora', colorBy: 'horizontal', glow: true, pointerMode: 'repel', radius: 120, force: 1, click: 'shockwave' }],
  ['Starlings', { count: 700, size: 2, render: 'arrows', flock: 1, flockAlign: 1.2, flockCohesion: 1, flockSep: 0.8, flockRange: 45, flow: 0.15, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.2, trail: 0.55, friction: 0.01, jitter: 0.06, palette: 'ice', colorBy: 'direction', glow: false, pointerMode: 'repel', radius: 160, force: 1, click: 'shockwave' }],
  ['Silk ribbons', { count: 600, size: 1.6, render: 'ribbons', ribbonLen: 24, flow: 1, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, trail: 0, friction: 0.05, jitter: 0.01, palette: 'tealorange', colorBy: 'direction', glow: true, pointerMode: 'vortex', radius: 200, force: 0.7, click: 'ripple' }],
  ['Deep space', { count: 2000, size: 2, render: 'stars', depth: 1, depthParallax: 0.8, flow: 0.2, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.1, speed: 0.8, trail: 0.3, friction: 0.03, jitter: 0.01, wind: 0.15, windDir: 180, palette: 'cosmic', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 160, force: 0.5, click: 'ripple' }],
  ['Prism', { count: 2500, size: 1.4, render: 'dots', flow: 0.8, flowScale: 0.005, flowSpeed: 0.3, trail: 0.9, friction: 0.04, jitter: 0.02, palette: 'rainbow', colorBy: 'direction', glow: true, pointerMode: 'repel', radius: 140, force: 0.8 }],
  // Newer engine features: obstacles, placed points, home shapes and
  // entrances, line / edge / pointer emitters, bounce and personal space.
  ['Riverstones', { count: 3000, size: 1.2, render: 'streaks', obstacles: 'circles', obsCircles: '0.22,0.35;0.4,0.68;0.58,0.3;0.78,0.62', obsRadius: 65, obsForce: 1.2, obsShow: true, obsPlace: true, flow: 0.4, flowType: 'waves', flowScale: 0.004, flowSpeed: 0.2, wind: 0.35, windDir: 0, edges: 'enter', trail: 0.9, friction: 0.04, jitter: 0.01, palette: 'forest', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none' }],
  ['Windbreak', { count: 3500, size: 1.1, render: 'streaks', obstacles: 'text', obsText: 'CALM', obsSize: 0.7, obsForce: 1.4, obsShow: false, flow: 0.25, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, wind: 0.45, windDir: 0, trail: 0.88, friction: 0.04, jitter: 0.01, palette: 'ocean', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 120, force: 0.6, click: 'ripple' }],
  ['Orbit', { count: 1800, size: 1.6, render: 'comets', wells: '0.5,0.5,vortex;0.25,0.3,attract;0.75,0.7,attract', wellForce: 1.2, wellRange: 260, showWells: false, flow: 0.1, flowType: 'curl', trail: 0.75, friction: 0.01, jitter: 0.01, palette: 'vapor', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'shockwave' }],
  ['Marquee', { count: 4500, size: 1.3, render: 'dots', shape: 'text', shapeText: 'MARQUEE', shapeSize: 0.85, entrance: 'sweep', entranceTime: 3, depth: 0.6, depthParallax: 0.5, flow: 0.15, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.3, trail: 0.6, friction: 0.04, jitter: 0.02, palette: 'lavender', colorBy: 'cycle', glow: true, pointerMode: 'repel', radius: 110, force: 1, click: 'shockwave' }],
  ['Sunflower', { count: 2600, size: 1.8, render: 'sparkles', shape: 'pattern', shapePattern: 'sunflower', shapeSize: 0.85, entrance: 'centre', entranceTime: 3.5, flow: 0.1, flowType: 'curl', trail: 0.5, friction: 0.04, jitter: 0.01, palette: 'desert', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 160, force: 0.8, click: 'ripple' }],
  ['Lattice', { count: 1600, size: 1.6, render: 'links', linkDist: 45, shape: 'pattern', shapePattern: 'grid', shapeSize: 0.9, entrance: 'rain', entranceTime: 3, homeStrength: 1.4, flow: 0, trail: 0, friction: 0.05, jitter: 0, palette: 'cyber', colorBy: 'pointer', glow: true, pointerMode: 'repel', radius: 140, force: 1.4, click: 'shockwave' }],
  ['Halo', { count: 2400, size: 1.5, render: 'glow', shape: 'geo', shapeGeo: 'circle', shapeSpin: 0, shapeSize: 0.7, shapeCycle: 8, entrance: 'edges', entranceTime: 2.5, flow: 0.5, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.3, trail: 0.8, friction: 0.04, jitter: 0.02, palette: 'gold', colorBy: 'radial', glow: true, pointerMode: 'attract', radius: 180, force: 0.5, click: 'implode' }],
  ['Waterfall', { count: 2600, size: 1.3, render: 'streaks', emitter: 'line', emitMode: 'steady', emitRate: 0.4, emitX: 0.5, emitY: 0.08, emitSize: 700, emitAngle: 0, emitOut: false, launchSpeed: 1, launchDir: 90, launchSpread: 20, lifespan: 5, lifeFade: 'out', gravity: 1, flow: 0.15, flowType: 'waves', flowScale: 0.006, flowSpeed: 0.4, obstacles: 'circles', obsCircles: '0.35,0.55;0.62,0.72', obsRadius: 55, obsShow: true, trail: 0.85, friction: 0.02, jitter: 0.02, palette: 'ocean', colorBy: 'age', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'none' }],
  ['Sparkler', { count: 1500, size: 1.4, render: 'sparkles', emitter: 'pointer', emitMode: 'steady', emitRate: 0.5, launchSpeed: 2.5, launchSpread: 360, lifespan: 1.6, lifeFade: 'out', lifeSize: 'shrink', gravity: 0.2, flow: 0.1, trail: 0.6, friction: 0.04, jitter: 0.1, palette: 'ember', colorBy: 'age', glow: true, pointerMode: 'none', click: 'shockwave' }],
  ['Marbles', { count: 300, size: 6, render: 'circles', space: 1, spaceDist: 16, edges: 'bounce', gravity: 0.3, flow: 0, trail: 0, friction: 0.01, jitter: 0.02, palette: 'crimson', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 140, force: 1.2, click: 'shockwave' }],
  // --- Words ---
  ['Neon sign', { count: 3000, size: 1, render: 'neon', shape: 'text', shapeText: 'OPEN', shapeSize: 0.7, entrance: 'formed', flow: 0.05, flowType: 'curl', trail: 0.5, friction: 0.05, jitter: 0.04, palette: 'neon', colorBy: 'horizontal', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'ripple',
    anim: anim({ lensGlow: { m: 'keys', b: 4, e: 'step', k: [[0, 0.35], [0.6, 0], [0.63, 0.35], [0.66, 0], [0.7, 0.35]] } }) }],
  ['Typewriter', { count: 2500, size: 2.2, render: 'glyphs', glyphSet: 'latin', glyphPick: 'random', glyphChange: 'fixed', glyphFont: 'mono', glyphScale: 1, glyphRotate: 'none', shape: 'text', shapeText: 'TYPEWRITER', shapeSize: 0.9, entrance: 'sweep', entranceTime: 2.5, flow: 0, trail: 0, friction: 0.05, jitter: 0, palette: 'paper', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 90, force: 0.8, click: 'shockwave' }],
  ['Smoke writing', { count: 5000, size: 1, render: 'dots', shape: 'text', shapeText: 'SMOKE', shapeSize: 0.8, shapeCycle: 6, entrance: 'drift', flow: 1.2, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.4, trail: 0.92, friction: 0.04, jitter: 0.03, palette: 'mono', colorBy: 'speed', glow: true, pointerMode: 'vortex', radius: 160, force: 0.6, click: 'none' }],
  ['Shatter', { count: 4000, size: 1.6, render: 'shards', shape: 'text', shapeText: 'SHATTER', shapeSize: 0.85, entrance: 'centre', flow: 0, trail: 0.4, friction: 0.02, jitter: 0, palette: 'ice', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'shockwave', clickForce: 2 }],
  ['Glyph word', { count: 2200, size: 2, render: 'glyphs', glyphSet: 'katakana', glyphPick: 'random', glyphChange: 'flicker', glyphRate: 0.03, glyphFont: 'mono', glyphScale: 1, glyphRotate: 'none', shape: 'text', shapeText: 'MATRIX', shapeSize: 0.85, entrance: 'rain', entranceTime: 3, flow: 0.1, flowType: 'curl', trail: 0.6, friction: 0.05, jitter: 0.01, palette: 'toxic', colorBy: 'speed', glow: false, pointerMode: 'repel', radius: 110, force: 0.8, click: 'ripple' }],
  ['Dot matrix', { count: 3500, size: 1.8, sizeVar: 0, render: 'circles', shape: 'text', shapeText: 'DOTS', shapeSize: 0.75, entrance: 'sweep', entranceTime: 2.5, flow: 0, trail: 0, friction: 0.05, jitter: 0, palette: 'cyber', colorBy: 'horizontal', glow: false, pointerMode: 'repel', radius: 90, force: 1.2, click: 'ripple' }],
  ['Breathing word', { count: 4500, size: 1.4, render: 'glow', shape: 'text', shapeText: 'BREATHE', shapeSize: 0.85, shapeCycle: 7, entrance: 'centre', depth: 0.8, depthParallax: 0.7, flow: 0.4, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.2, trail: 0.7, friction: 0.04, jitter: 0.02, palette: 'lavender', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 0.6, click: 'none' }],
  // --- Patterns ---
  ['Mandala', { count: 3000, size: 1.5, render: 'sparkles', shape: 'pattern', shapePattern: 'sunflower', shapeSize: 0.9, entrance: 'centre', entranceTime: 3, flow: 0, trail: 0.6, friction: 0.04, jitter: 0, palette: 'candy', colorBy: 'cycle', glow: true, pointerMode: 'vortex', radius: 260, force: 1, click: 'ripple' }],
  ['Pond', { count: 1800, size: 2.6, render: 'dots', shape: 'pattern', shapePattern: 'grid', shapeSize: 1, entrance: 'formed', flow: 0, trail: 0.3, friction: 0.04, jitter: 0, palette: 'ocean', colorBy: 'radial', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'ripple', clickForce: 1.6 }],
  ['Face mesh', { count: 4000, size: 1.5, render: 'dots', shape: 'camera', camMode: 'face', camCentre: true, shapeSize: 0.9, homeStrength: 2, flow: 0, trail: 0.35, friction: 0.12, jitter: 0, palette: 'ice', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 90, force: 0.8, click: 'shockwave', links: 'mouth>explode;blink>colours;smile>warm;brows>ripple;pucker>gather;wink>look;tilt>roll@1' }],
  ['Glow face', { count: 2500, size: 1.6, render: 'glow', shape: 'camera', camMode: 'features', camCentre: true, shapeSize: 0.9, homeStrength: 2, flow: 0.05, flowType: 'curl', trail: 0.6, friction: 0.12, jitter: 0.01, palette: 'cyber', colorBy: 'palette', glow: true, pointerMode: 'repel', radius: 90, force: 0.8, click: 'ripple', links: 'mouth>explode;blink>colours;smile>warm;brows>ripple;pucker>gather;wink>look;tilt>roll@1' }],
  ['Live sketch', { count: 5000, size: 1.3, render: 'dots', shape: 'camera', camMode: 'edges', camRate: 5, shapeSize: 1, homeStrength: 1.6, flow: 0, trail: 0.2, friction: 0.1, jitter: 0.02, palette: 'paper', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 90, force: 0.8, click: 'none' }],
  ['Two faces', { count: 4000, size: 1.6, render: 'glow', shape: 'camera', camMode: 'features', camCentre: true, shapeSize: 0.9, flow: 0, trail: 0.5, friction: 0.12, jitter: 0, palette: 'rainbow', colorBy: 'face', glow: true, pointerMode: 'repel', radius: 90, force: 0.8, click: 'ripple', links: 'mouth>explode;blink>colours;smile>warm;brows>ripple;pucker>gather;wink>look;tilt>roll@1' }],
  ['Silhouette', { count: 5000, size: 1.2, render: 'glow', shape: 'camera', camMode: 'body', camRate: 10, shapeSize: 1, flow: 0.15, flowType: 'curl', trail: 0.75, friction: 0.08, jitter: 0.02, palette: 'neon', colorBy: 'cycle', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'shockwave' }],
  ['Portrait colours', { count: 6000, size: 1.8, render: 'dots', shape: 'camera', camMode: 'face', camCentre: true, shapeSize: 0.9, flow: 0, trail: 0.2, friction: 0.12, jitter: 0, palette: 'mono', colorBy: 'camera', glow: false, pointerMode: 'repel', radius: 80, force: 0.6, click: 'ripple' }],
  ['Deep face', { count: 4500, size: 1.3, render: 'dots', shape: 'camera', camMode: 'mixed', camMix: 0.5, camDepth: true, depth: 0.9, depthParallax: 0.3, camCentre: true, shapeSize: 0.9, flow: 0, trail: 0.4, friction: 0.12, jitter: 0, palette: 'infra', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 90, force: 0.8, click: 'shockwave', links: 'mouth>explode;blink>colours;smile>warm;brows>ripple;pucker>gather;wink>look;tilt>roll@1' }],
  ['Breath', { count: 3000, size: 1.5, render: 'glow', shape: 'camera', camMode: 'features', camCentre: true, shapeSize: 0.85, flow: 0.2, flowType: 'curl', trail: 0.8, friction: 0.08, jitter: 0.01, palette: 'ice', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none', links: 'mouth>emit@1;smile>speed@0.8;brows>size@0.6;pucker>gather;tilt>roll@1' }],
  ['Light painting', { count: 8000, size: 1.4, render: 'glow', camHands: 'draw', flow: 0, jitter: 0.002, friction: 0.2, trail: 0.6, renew: 0, palette: 'rainbow', colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none' }],
  ['Smoke drawing', { count: 6000, size: 1.1, render: 'streaks', camHands: 'draw', flow: 0.35, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, jitter: 0.01, friction: 0.05, trail: 0.9, renew: 0, palette: 'ice', colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none' }],
  ['Neon graffiti', { count: 5000, size: 2.2, render: 'circles', camHands: 'draw', flow: 0, jitter: 0, friction: 0.3, trail: 0.2, renew: 0, palette: 'neon', colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none' }],
  ['Finger sparks', { count: 2500, size: 1.4, render: 'sparkles', camHands: 'spray', gravity: 1, edges: 'bounce', flow: 0, jitter: 0.02, friction: 0.02, trail: 0.75, renew: 0, palette: 'ember', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none' }],
  ['Hand magnets', { count: 3000, size: 1.2, render: 'comets', camHands: 'attract', camHandReach: 250, camHandForce: 1.4, flow: 0.2, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, trail: 0.85, friction: 0.03, jitter: 0.01, palette: 'cosmic', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none' }],
  ['Force field', { count: 1800, size: 1.6, render: 'links', linkDist: 45, shape: 'pattern', shapePattern: 'grid', shapeSize: 0.95, camHands: 'repel', camHandReach: 130, camHandForce: 2, flow: 0, trail: 0, friction: 0.06, jitter: 0, palette: 'cyber', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 120, force: 1.2, click: 'none' }],
  ['Gesture DJ', { count: 3500, size: 1.3, render: 'comets', gestOn: true, twoDist: 'zoom', twoAngle: 'turn', camHands: 'off', flow: 0.5, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.15, trail: 0.88, friction: 0.03, jitter: 0.01, palette: 'neon', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none', links: 'fist>explode;palm>freeze;point>ripple;thumbUp>save;thumbDown>scatter;victory>colours;love>shockwave' }],
  ['Stretch', { count: 3000, size: 1.5, render: 'glow', shape: 'pattern', shapePattern: 'sunflower', shapeSize: 0.7, homeStrength: 1, gestOn: true, twoDist: 'size', twoAngle: 'hue', flow: 0.1, flowType: 'curl', trail: 0.6, friction: 0.08, jitter: 0, palette: 'aurora', colorBy: 'radial', glow: true, pointerMode: 'none', click: 'none', links: 'fist>gather' }],
  ['Hand skeleton', { count: 3000, size: 1.4, render: 'glow', shape: 'camera', camMode: 'hands', camSnap: 0.8, homeStrength: 2, flow: 0.05, flowType: 'curl', trail: 0.6, friction: 0.1, jitter: 0.01, palette: 'cyber', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none' }],
  ['Throw', { count: 2500, size: 1.6, render: 'comets', shape: 'pattern', shapePattern: 'grid', shapeSize: 0.85, homeStrength: 0.6, camHands: 'repel', camHandReach: 120, camHandForce: 0.6, flow: 0, trail: 0.8, friction: 0.025, jitter: 0, palette: 'ember', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none' }],
  ['Finger paint', { count: 9000, size: 1.6, render: 'circles', camHands: 'draw', drawColour: 'finger', drawWidth: true, drawErase: true, flow: 0, jitter: 0, friction: 0.3, trail: 0.3, renew: 0, palette: 'candy', colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none' }],
  ['Flame head', { count: 4500, size: 1.4, render: 'glow', shape: 'camera', camMode: 'features', camCentre: true, shapeSize: 0.75, homeStrength: 2, flow: 0, friction: 0.08, jitter: 0, colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none', maskFx: 'flames', maskShare: 0.45, trail: 0.75, palette: 'ember' }],
  ['Crying rainbow', { count: 4000, size: 1.4, render: 'glow', shape: 'camera', camMode: 'face', camCentre: true, shapeSize: 0.75, homeStrength: 2, flow: 0, friction: 0.08, jitter: 0, colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none', maskFx: 'tears', maskShare: 0.3, trail: 0.7, palette: 'rainbow' }],
  ['Laser eyes', { count: 4000, size: 1.3, render: 'streaks', shape: 'camera', camMode: 'features', camCentre: true, shapeSize: 0.75, homeStrength: 2, flow: 0, friction: 0.08, jitter: 0, colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none', maskFx: 'lasers', maskShare: 0.4, trail: 0.7, palette: 'infra' }],
  ['Wizard beard', { count: 4500, size: 1.3, render: 'glow', shape: 'camera', camMode: 'face', camCentre: true, shapeSize: 0.75, homeStrength: 2, flow: 0, friction: 0.08, jitter: 0, colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none', maskFx: 'beard', maskShare: 0.45, trail: 0.6, palette: 'rainbow' }],
  ['Angel halo', { count: 4000, size: 1.3, render: 'sparkles', shape: 'camera', camMode: 'features', camCentre: true, shapeSize: 0.75, homeStrength: 2, flow: 0, friction: 0.08, jitter: 0, colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none', maskFx: 'halo', maskShare: 0.35, trail: 0.7, palette: 'gold' }],
  ['Crown', { count: 4000, size: 1.3, render: 'sparkles', shape: 'camera', camMode: 'mixed', camCentre: true, shapeSize: 0.75, homeStrength: 2, flow: 0, friction: 0.08, jitter: 0, colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none', maskFx: 'crown', maskShare: 0.35, trail: 0.6, palette: 'gold' }],
  ['Singer', { count: 4500, size: 1.4, render: 'glow', shape: 'camera', camMode: 'features', camCentre: true, shapeSize: 0.75, homeStrength: 2, flow: 0, friction: 0.08, jitter: 0, colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none', voice: true, maskShare: 0.45, trail: 0.75, palette: 'aurora' }],
  ['Eye contact', { count: 3000, size: 1.2, render: 'comets', gaze: 'drift', flow: 0.3, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, trail: 0.88, friction: 0.03, jitter: 0.01, palette: 'cosmic', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none' }],
  ['Dancer', { count: 4000, size: 1.5, render: 'glow', shape: 'camera', camMode: 'pose', camSnap: 0.7, homeStrength: 2, poseOn: true, poseSweep: 1, flow: 0.05, flowType: 'curl', trail: 0.7, friction: 0.08, jitter: 0.01, palette: 'neon', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none', links: 'jump>explode' }],
  ['Arm sweep', { count: 4000, size: 1.1, render: 'streaks', poseOn: true, poseSweep: 1.6, flow: 0.3, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, trail: 0.88, friction: 0.03, jitter: 0.01, palette: 'ocean', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none', links: 'jump>shockwave' }],
  ['Rain on me', { count: 3500, size: 1.2, render: 'streaks', obstacles: 'you', obsYouShow: 'body', obsYouStyle: 'plain', obsYouOpen: false, obsShow: true, obsForce: 1.6, camRate: 10, emitter: 'line', emitMode: 'steady', emitRate: 0.5, emitX: 0.5, emitY: 0.02, emitSize: 2400, emitAngle: 0, emitOut: false, launchSpeed: 1.5, launchDir: 90, launchSpread: 10, lifespan: 4, lifeFade: 'out', gravity: 1, flow: 0, trail: 0.8, friction: 0.01, jitter: 0.02, palette: 'ocean', colorBy: 'age', glow: true, pointerMode: 'none', click: 'none' }],
  ['Twins', { count: 4000, size: 1.4, render: 'glow', shape: 'camera', camMode: 'features', camCentre: true, shapeSize: 0.75, homeStrength: 2, flow: 0, friction: 0.08, jitter: 0, colorBy: 'palette', glow: true, pointerMode: 'none', click: 'none', mirrorWorld: true, trail: 0.6, palette: 'cyber', links: 'mouth>explode;blink>colours;smile>warm;brows>ripple;pucker>gather;wink>look;tilt>roll@1' }],
  ['Hand play', { count: 3500, size: 1.4, render: 'glow', shape: 'text', shapeText: 'HANDS', camHands: 'repel', camHandReach: 170, camHandForce: 1.4, flow: 0, trail: 0.6, friction: 0.08, jitter: 0.01, palette: 'cyber', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 120, force: 1, click: 'shockwave' }],
  ['Hand swirl', { count: 3000, size: 1.1, render: 'streaks', camHands: 'vortex', camHandReach: 220, camHandForce: 1.2, flow: 0.4, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.15, trail: 0.9, friction: 0.04, jitter: 0.01, palette: 'cosmic', colorBy: 'speed', glow: true, pointerMode: 'vortex', radius: 160, force: 0.6, click: 'ripple' }],
  ['Paint by hand', { count: 10000, size: 1.6, render: 'liquid', camHands: 'stir', camHandReach: 160, camHandForce: 1.2, flow: 1.3, flowType: 'fluid', flowScale: 0.003, flowSpeed: 0.25, trail: 0.5, friction: 0.04, jitter: 0.01, palette: 'candy', colorBy: 'horizontal', glow: true, pointerMode: 'none', click: 'none' }],
  ['Portrait', { count: 6000, size: 1.2, render: 'dots', shape: 'image', imageMode: 'auto', shapeSize: 0.9, entrance: 'drift', flow: 0.05, flowType: 'curl', trail: 0.3, friction: 0.05, jitter: 0.01, palette: 'mono', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 90, force: 0.8, click: 'shockwave' }],
  // --- Currents ---
  ['Marbled paper', { count: 3000, size: 1.2, render: 'streaks', flow: 1.2, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, trail: 0.97, friction: 0.06, jitter: 0.01, palette: 'paper', colorBy: 'direction', glow: false, pointerMode: 'vortex', radius: 180, force: 0.5, click: 'none' }],
  ['Northern lights', { count: 3500, size: 1.2, render: 'streaks', flow: 0.9, flowType: 'waves', flowScale: 0.0025, flowSpeed: 0.12, wind: 0.1, windDir: 0, trail: 0.94, friction: 0.05, jitter: 0.01, palette: 'aurora', colorBy: 'horizontal', glow: true, pointerMode: 'vortex', radius: 200, force: 0.4, click: 'none',
    anim: anim({ hueShift: { m: 'wave', s: 'drift', b: 16, d: 0.12 }, wind: { m: 'wave', s: 'sine', b: 8, d: 0.08, p: 0.25 } }) }],
  // --- Weather ---
  ['Rainstorm', { count: 2500, size: 1, render: 'streaks', gravity: 1.5, wind: 0.4, windDir: 0, flow: 0.3, flowType: 'waves', flowScale: 0.003, flowSpeed: 0.8, speed: 1.6, trail: 0.5, friction: 0.03, jitter: 0.02, palette: 'ice', colorBy: 'speed', glow: false, pointerMode: 'repel', radius: 120, force: 0.8, click: 'ripple' }],
  ['Sandstorm', { count: 4000, size: 1.2, render: 'dots', wind: 0.9, windDir: 0, flow: 0.9, flowType: 'curl', flowScale: 0.006, flowSpeed: 0.8, speed: 1.5, trail: 0.8, friction: 0.04, jitter: 0.2, palette: 'desert', colorBy: 'speed', glow: false, pointerMode: 'repel', radius: 140, force: 0.8, click: 'shockwave' }],
  ['Pollen', { count: 500, size: 2, sizeVar: 0.6, render: 'glow', gravity: -0.03, flow: 0.2, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.05, speed: 0.6, trail: 0.4, friction: 0.05, jitter: 0.08, palette: 'gold', colorBy: 'palette', glow: true, pointerMode: 'attract', radius: 260, force: 0.25, click: 'ripple' }],
  // --- Swarms ---
  ['School of fish', { count: 900, size: 2, render: 'arrows', flock: 1, flockAlign: 1.5, flockCohesion: 1.2, flockSep: 1, flockRange: 40, flow: 0.1, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.2, trail: 0.5, friction: 0.01, jitter: 0.04, palette: 'ocean', colorBy: 'direction', glow: false, pointerMode: 'vortex', radius: 220, force: 0.8, click: 'shockwave' }],
  ['Midges', { count: 450, size: 1.6, render: 'glow', flock: 0.8, flockAlign: 0.2, flockCohesion: 2, flockSep: 0.5, flockRange: 100, flow: 0, speed: 1.4, trail: 0.3, friction: 0.02, jitter: 0.5, palette: 'gold', colorBy: 'speed', glow: true, pointerMode: 'attract', radius: 400, force: 0.5, click: 'shockwave' }],
  ['Crowd', { count: 900, size: 2.6, render: 'circles', space: 1, spaceDist: 14, flow: 0.15, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, trail: 0, friction: 0.08, jitter: 0.02, palette: 'pastel', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 140, force: 1.2, click: 'ripple' }],
  // --- Fountains ---
  ['Fireworks', { count: 3000, size: 1.4, render: 'mixed', mixStyles: 'flare,sparkles,stars', emitter: 'point', emitMode: 'burst', burstEvery: 1.2, burstSize: 0.12, emitX: 0.5, emitY: 0.35, emitOut: true, launchSpeed: 4, launchSpread: 360, lifespan: 2.2, lifeFade: 'out', lifeSize: 'shrink', gravity: 0.35, flow: 0, trail: 0.75, friction: 0.03, jitter: 0.02, palette: 'rainbow', colorBy: 'age', glow: true, pointerMode: 'none', click: 'emit' }],
  ['Geyser', { count: 2500, size: 1.4, render: 'glow', emitter: 'point', emitMode: 'steady', emitRate: 0.4, emitX: 0.5, emitY: 0.98, emitOut: false, launchSpeed: 6, launchDir: 270, launchSpread: 12, lifespan: 3.5, lifeFade: 'out', gravity: 0.6, flow: 0, trail: 0.7, friction: 0.01, jitter: 0.03, palette: 'ocean', colorBy: 'age', glow: true, pointerMode: 'repel', radius: 120, force: 0.8, click: 'none' }],
  // --- Forces ---
  ['Black hole', { count: 3000, size: 1.3, render: 'comets', wells: '0.5,0.5,attract;0.5,0.5,vortex', wellForce: 1.6, wellRange: 350, showWells: false, depth: 0.6, flow: 0.1, flowType: 'curl', trail: 0.8, friction: 0.005, jitter: 0.01, palette: 'cosmic', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'shockwave' }],
  ['Slalom', { count: 2500, size: 1.1, render: 'streaks', obstacles: 'circles', obsCircles: '0.2,0.25;0.45,0.25;0.7,0.25;0.32,0.5;0.57,0.5;0.82,0.5;0.2,0.75;0.45,0.75;0.7,0.75', obsRadius: 28, obsForce: 1.2, obsShow: true, wind: 0.6, windDir: 0, flow: 0.2, flowType: 'waves', flowScale: 0.004, flowSpeed: 0.3, edges: 'enter', trail: 0.85, friction: 0.03, jitter: 0.01, palette: 'cyber', colorBy: 'speed', glow: true, pointerMode: 'none', click: 'none' }],
  ['Wind tunnel', { count: 3500, size: 1, render: 'streaks', obstacles: 'text', obsText: 'AERO', obsSize: 0.6, obsForce: 1.4, obsShow: true, wind: 0.7, windDir: 0, flow: 0, trail: 0.93, friction: 0.03, jitter: 0.005, palette: 'blueprint', colorBy: 'speed', glow: false, pointerMode: 'none', click: 'none' }],
  // --- Space ---
  ['Warp speed', { count: 2500, size: 1.4, render: 'streaks', depth: 1, depthParallax: 0, wells: '0.5,0.5,repel', wellForce: 1.5, wellRange: 500, showWells: false, lifespan: 3, lifeFade: 'swell', speed: 2, flow: 0, trail: 0.6, friction: 0.005, jitter: 0.01, palette: 'ice', colorBy: 'depth', glow: true, pointerMode: 'none', click: 'none' }],
  ['Nebula', { count: 220, size: 6, sizeVar: 0.8, render: 'bokeh', depth: 1, depthParallax: 0.6, flow: 0.15, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.05, speed: 0.5, trail: 0, friction: 0.04, jitter: 0.01, palette: 'cosmic', colorBy: 'palette', glow: true, pointerMode: 'repel', radius: 200, force: 0.3, click: 'ripple' }],
  // --- Symbols ---
  ['Runes', { count: 900, size: 2.2, render: 'glyphs', glyphSet: 'runes', glyphPick: 'random', glyphChange: 'flicker', glyphRate: 0.01, glyphFont: 'serif', glyphScale: 1.4, glyphRotate: 'none', flow: 0.4, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.15, trail: 0.5, friction: 0.05, jitter: 0.02, palette: 'ember', colorBy: 'palette', glow: true, pointerMode: 'vortex', radius: 180, force: 0.6, click: 'ripple' }],
  ['Weather map', { count: 1400, size: 2.6, render: 'glyphs', glyphSet: 'arrows', glyphPick: 'heading', glyphChange: 'fixed', glyphFont: 'sans', glyphScale: 1, glyphRotate: 'none', wind: 0.25, windDir: 20, flow: 0.7, flowType: 'curl', flowScale: 0.0025, flowSpeed: 0.08, trail: 0, friction: 0.05, jitter: 0.01, palette: 'paper', colorBy: 'speed', glow: false, pointerMode: 'vortex', radius: 200, force: 0.5, click: 'none' }],
  // --- Shapes (icons, geometry, turning solids, live readouts, sequences, your drawing) ---
  ['Heartbeat', { count: 3200, size: 1.6, render: 'glow', shape: 'icon', shapeIcon: 'heart', shapeSize: 0.75, shapeCycle: 1, entrance: 'centre', entranceTime: 2, flow: 0.15, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.2, trail: 0.6, friction: 0.05, jitter: 0.02, palette: 'crimson', colorBy: 'radial', glow: true, pointerMode: 'repel', radius: 120, force: 0.8, click: 'shockwave' }],
  ['Spirograph', { count: 4500, size: 1, render: 'streaks', shape: 'geo', shapeGeo: 'spiro', shapeSize: 0.9, shapeSpin: 0.15, entrance: 'drift', flow: 0.05, trail: 0.88, friction: 0.05, jitter: 0, palette: 'neon', colorBy: 'cycle', glow: true, pointerMode: 'vortex', radius: 160, force: 0.6, click: 'ripple' }],
  ['DNA', { count: 700, size: 2, render: 'links', linkDist: 46, shape: 'solid', shapeSolid: 'helix', shapeSize: 0.85, shapeSpin: 0.35, entrance: 'formed', flow: 0, trail: 0.3, friction: 0.05, jitter: 0, depth: 0.8, palette: 'toxic', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 110, force: 0.8, click: 'ripple' }],
  ['Globe', { count: 3500, size: 1.3, render: 'dots', shape: 'solid', shapeSolid: 'sphere', shapeSize: 0.75, shapeSpin: 0.2, entrance: 'centre', entranceTime: 2.5, flow: 0, trail: 0.4, friction: 0.05, jitter: 0, depth: 1, depthParallax: 0.4, palette: 'blueprint', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 0.7, click: 'shockwave' }],
  ['Equalizer', { count: 4000, size: 1.5, render: 'dots', shape: 'live', shapeLive: 'bars', shapeSize: 0.85, entrance: 'formed', flow: 0.05, trail: 0.5, friction: 0.08, jitter: 0.01, palette: 'cyber', colorBy: 'vertical', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'ripple' }],
  ['Spectrum floor', { count: 4500, size: 1.4, render: 'dots', shape: 'live', shapeLive: 'bars', specLayout: 'floor', specBands: 48, specGap: 0.3, specPeaks: true, specFall: 0.2, shapeSize: 0.9, entrance: 'formed', flow: 0, trail: 0.4, friction: 0.1, jitter: 0, palette: 'neon', colorBy: 'spectrum', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'ripple' }],
  ['Peak ring', { count: 4000, size: 1.3, render: 'glow', shape: 'live', shapeLive: 'ring', specBands: 64, specGap: 0.5, specPeaks: true, specRise: 0.8, shapeSpin: 0.1, shapeSize: 0.75, entrance: 'formed', flow: 0, trail: 0.6, friction: 0.1, jitter: 0, palette: 'vapor', colorBy: 'spectrum', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'ripple' }],
  ['Sound line', { count: 3000, size: 1.6, render: 'glow', shape: 'live', shapeLive: 'bars', specLayout: 'line', specBands: 64, specGap: 0.2, specRise: 0.7, specFall: 0.3, shapeSize: 0.85, entrance: 'formed', flow: 0, trail: 0.8, friction: 0.08, jitter: 0, palette: 'ice', colorBy: 'spectrum', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'ripple' }],
  ['Midnight clock', { count: 3500, size: 1.3, render: 'glow', shape: 'live', shapeLive: 'clock', shapeSize: 0.8, entrance: 'drift', flow: 0.25, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.15, trail: 0.75, friction: 0.04, jitter: 0.03, palette: 'ice', colorBy: 'horizontal', glow: true, pointerMode: 'repel', radius: 120, force: 0.8, click: 'shockwave' }],
  ['Oscilloscope', { count: 2500, size: 1.2, render: 'streaks', shape: 'geo', shapeGeo: 'lissajous', shapeSize: 0.85, entrance: 'formed', flow: 0, trail: 0.9, friction: 0.06, jitter: 0, palette: 'toxic', colorBy: 'palette', glow: true, pointerMode: 'attract', radius: 140, force: 0.5, click: 'ripple' }],
  ['Hive', { count: 1400, size: 1.8, render: 'arrows', shape: 'geo', shapeGeo: 'hexagon', shapeSize: 0.8, shapeSpin: 0.05, entrance: 'drift', flock: 0.6, flockAlign: 1, flockCohesion: 0.6, flockSep: 0.8, flockRange: 30, flow: 0.1, trail: 0.55, friction: 0.03, jitter: 0.04, palette: 'gold', colorBy: 'direction', glow: false, pointerMode: 'repel', radius: 140, force: 1, click: 'shockwave' }],
  ['Shapeshift', { count: 4000, size: 1.4, render: 'sparkles', shape: 'sequence', shapeSeq: 'heart, star, moon, flower', shapeSeqEvery: '4bars', shapeSeqSec: 5, shapeSize: 0.75, entrance: 'centre', flow: 0.2, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.2, trail: 0.6, friction: 0.05, jitter: 0.02, palette: 'pastel', colorBy: 'radial', glow: true, pointerMode: 'repel', radius: 120, force: 0.8, click: 'shockwave' }],
  ['Doodle', { count: 4000, size: 1.3, render: 'glow', shape: 'drawing', shapeSize: 0.8, entrance: 'drift', flow: 0.2, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.2, trail: 0.7, friction: 0.05, jitter: 0.02, palette: 'vapor', colorBy: 'cycle', glow: true, pointerMode: 'repel', radius: 120, force: 0.8, click: 'ripple' }],
  ['Atom', { count: 2600, size: 1.4, render: 'glow', shape: 'solid', shapeSolid: 'atom', shapeSize: 0.85, shapeSpin: 0.3, entrance: 'centre', flow: 0, trail: 0.75, friction: 0.05, jitter: 0, depth: 0.8, palette: 'cyber', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 110, force: 0.8, click: 'shockwave' }],
  ['Saturn', { count: 4000, size: 1.2, render: 'dots', shape: 'solid', shapeSolid: 'saturn', shapeSize: 0.9, shapeSpin: 0.15, entrance: 'drift', flow: 0, trail: 0.5, friction: 0.05, jitter: 0, depth: 1, depthParallax: 0.5, palette: 'desert', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 0.7, click: 'shockwave' }],
  ['Snowflake', { count: 3500, size: 1.3, render: 'sparkles', shape: 'icon', shapeIcon: 'snowflake', shapeSize: 0.85, entrance: 'centre', flow: 0.1, flowType: 'curl', trail: 0.6, friction: 0.05, jitter: 0.01, palette: 'ice', colorBy: 'radial', glow: true, pointerMode: 'repel', radius: 120, force: 0.8, click: 'shockwave' }],
  ['Möbius', { count: 4000, size: 1.1, render: 'dots', shape: 'solid', shapeSolid: 'mobius', shapeSize: 0.9, shapeSpin: 0.25, entrance: 'formed', flow: 0, trail: 0.55, friction: 0.05, jitter: 0, depth: 1, palette: 'vapor', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 110, force: 0.7, click: 'ripple' }],
  ['Flower of life', { count: 4500, size: 1, render: 'sparkles', shape: 'geo', shapeGeo: 'flowerlife', shapeSize: 0.9, shapeSpin: 0.05, entrance: 'centre', entranceTime: 3, flow: 0, trail: 0.75, friction: 0.05, jitter: 0, palette: 'gold', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 160, force: 0.6, click: 'ripple' }],
  ['Crystal', { count: 1800, size: 1.6, render: 'glow', shape: 'solid', shapeSolid: 'icosa', shapeSize: 0.85, shapeSpin: 0.25, entrance: 'formed', flow: 0, trail: 0.8, friction: 0.05, jitter: 0, depth: 0.8, palette: 'cosmic', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 110, force: 0.8, click: 'shockwave' }],
  // For the "Sacred geometry" timeline set.
  ['Triangle', { count: 3000, size: 1.3, render: 'sparkles', shape: 'geo', shapeGeo: 'triangle', shapeSize: 0.8, shapeSpin: 0.1, entrance: 'centre', flow: 0, trail: 0.7, friction: 0.05, jitter: 0, palette: 'gold', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 160, force: 0.6, click: 'ripple' }],
  ['Hexagram', { count: 3500, size: 1.3, render: 'sparkles', shape: 'geo', shapeGeo: 'star6', shapeSize: 0.85, shapeSpin: -0.1, entrance: 'centre', flow: 0, trail: 0.7, friction: 0.05, jitter: 0, palette: 'cosmic', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 160, force: 0.6, click: 'ripple' }],
  ['Rose curve', { count: 4000, size: 1.1, render: 'streaks', shape: 'geo', shapeGeo: 'rose', shapeSize: 0.9, shapeSpin: 0.12, entrance: 'drift', flow: 0, trail: 0.85, friction: 0.05, jitter: 0, palette: 'candy', colorBy: 'cycle', glow: true, pointerMode: 'vortex', radius: 160, force: 0.6, click: 'ripple' }],
  // Showcase scenes (Nov 2026): fill patterns, more solids, the lenses,
  // the newer renders, symbol sets and emitters that no scene used yet.
  ['Honeycomb', { count: 2400, size: 1.4, render: 'links', linkDist: 34, shape: 'pattern', shapePattern: 'honeycomb', shapeSize: 0.9, entrance: 'rain', entranceTime: 3, homeStrength: 1.2, flow: 0.05, flowType: 'curl', trail: 0.3, friction: 0.05, jitter: 0, palette: 'gold', colorBy: 'radial', glow: true, pointerMode: 'repel', radius: 130, force: 1.2, click: 'shockwave' }],
  ['Spiral arms', { count: 4000, size: 1.2, render: 'sparkles', shape: 'pattern', shapePattern: 'galaxy', patForm: 0.4, patVary: 0.6, shapeSize: 0.95, entrance: 'centre', entranceTime: 3, homeStrength: 0.7, flow: 0.4, flowType: 'spiral', flowScale: 0.003, flowSpeed: 0.15, trail: 0.85, friction: 0.04, jitter: 0.01, depth: 0.6, palette: 'cosmic', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 240, force: 0.8, click: 'gather',
    anim: anim({ shapeAngle: { m: 'wave', s: 'ramp', b: 16, d: 0.5 } }) }],
  ['Maze runner', { count: 2600, size: 1.2, render: 'threads', shape: 'pattern', shapePattern: 'maze', shapeSize: 0.92, entrance: 'edges', entranceTime: 3, homeStrength: 0.9, flow: 0.25, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.3, trail: 0.6, friction: 0.05, jitter: 0.02, palette: 'toxic', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 120, force: 1, click: 'shockwave', lensCrt: 0.4 }],
  ['Ripple tank', { count: 3600, size: 2, render: 'halftone', shape: 'pattern', shapePattern: 'rings', shapeSize: 0.95, entrance: 'centre', homeStrength: 0.6, flow: 0.5, flowType: 'waves', flowScale: 0.004, flowSpeed: 0.4, trail: 0.4, friction: 0.05, jitter: 0.01, palette: 'ocean', colorBy: 'radial', glow: false, pointerMode: 'repel', radius: 150, force: 0.8, click: 'ripple', lensRipple: 0.35,
    anim: anim({ patForm: { m: 'wave', s: 'sine', b: 8, d: 0.3 } }) }],
  ['Checkerboard', { count: 3000, size: 2.4, render: 'bigpixels', shape: 'pattern', shapePattern: 'checker', shapeSize: 1, entrance: 'rain', homeStrength: 1, flow: 0.15, flowType: 'cells', trail: 0.2, friction: 0.05, jitter: 0, palette: 'risograph', colorBy: 'horizontal', glow: false, pointerMode: 'repel', radius: 140, force: 1.2, click: 'shockwave', lensMirror: 'quad',
    anim: anim({ hueShift: { m: 'wave', s: 'steps', b: 4, d: 0.5 } }) }],
  ['Sunburst', { count: 3200, size: 1.5, render: 'streaks', shape: 'pattern', shapePattern: 'sunburst', shapeSize: 1, entrance: 'centre', entranceTime: 2, homeStrength: 0.8, flow: 0.2, flowType: 'rise', trail: 0.8, friction: 0.04, jitter: 0.01, palette: 'sunset', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 200, force: 0.8, click: 'ripple', lensFan: 0.5 }],
  ['Torus knot', { count: 4000, size: 1.1, render: 'ribbons', ribbonLen: 0.5, shape: 'solid', shapeSolid: 'torusknot', shapeSize: 0.85, shapeSpin: 0.25, entrance: 'formed', flow: 0, trail: 0.5, friction: 0.05, jitter: 0, depth: 1, depthParallax: 0.4, palette: 'vapor', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 0.7, click: 'shockwave',
    anim: anim({ shapeTilt: { m: 'wave', s: 'sine', b: 8, d: 0.4 } }) }],
  ['Jellyfish', { count: 2400, size: 1.1, render: 'sparkles', shape: 'solid', shapeSolid: 'jelly', shapeSize: 0.8, shapeSpin: 0.1, entrance: 'drift', lifespan: 7, lifeFade: 'flash', lifeSize: 'swell', flow: 0.25, flowType: 'rise', flowScale: 0.003, flowSpeed: 0.1, trail: 0.7, friction: 0.05, jitter: 0.02, depth: 0.8, palette: 'vapor', colorBy: 'depth', glow: false, pointerMode: 'attract', radius: 200, force: 0.3, click: 'gather',
    anim: anim({ shapeY: { m: 'wave', s: 'sine', b: 8, d: 0.15 }, size: { m: 'wave', s: 'sine', b: 2, d: 0.2 } }) }],
  ['Tornado', { count: 4000, size: 1.2, render: 'streaks', shape: 'solid', shapeSolid: 'tornado', shapeSize: 0.95, shapeSpin: 0.6, entrance: 'edges', flow: 0.3, flowType: 'spiral', flowScale: 0.004, flowSpeed: 0.5, wind: 0.2, windDir: 0, trail: 0.8, friction: 0.04, jitter: 0.03, depth: 0.8, palette: 'desert', colorBy: 'vertical', glow: false, pointerMode: 'vortex', radius: 200, force: 1, click: 'shockwave' }],
  ['Klein bottle', { count: 4200, size: 1, render: 'hair', shape: 'solid', shapeSolid: 'klein', shapeSize: 0.85, shapeSpin: 0.2, entrance: 'formed', flow: 0, trail: 0.6, friction: 0.05, jitter: 0, depth: 1, depthParallax: 0.3, palette: 'pastel', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 0.6, click: 'ripple', lensGlow: 0.3 }],
  ['Sound ring', { count: 3500, size: 1.4, render: 'sparkles', shape: 'live', shapeLive: 'ring', shapeSize: 0.75, entrance: 'formed', flow: 0.05, trail: 0.7, friction: 0.08, jitter: 0.01, palette: 'neon', colorBy: 'radial', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'ripple', lensEcho: 0.4 }],
  ['Metronome', { count: 3000, size: 1.6, render: 'dots', shape: 'live', shapeLive: 'tempo', shapeSize: 0.8, entrance: 'formed', flow: 0.05, trail: 0.5, friction: 0.08, jitter: 0.01, palette: 'tealorange', colorBy: 'horizontal', glow: true, pointerMode: 'repel', radius: 100, force: 0.8, click: 'ripple', lensDots: 8 }],
  ['Terminal', { count: 1300, size: 2.2, render: 'glyphs', glyphSet: 'binary', glyphPick: 'random', glyphChange: 'flicker', glyphRate: 0.03, glyphFont: 'bold', glyphScale: 1, glyphRotate: 'none', gravity: 0.7, flow: 0, trail: 0.85, friction: 0.03, jitter: 0, palette: 'toxic', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 120, force: 0.6, click: 'ripple', lensCrt: 0.8 }],
  ['Sheet music', { count: 600, size: 2.6, render: 'glyphs', glyphSet: 'notes', glyphPick: 'random', glyphChange: 'fixed', glyphFont: 'serif', glyphScale: 1.4, glyphRotate: 'spin', flow: 0.6, flowType: 'waves', flowScale: 0.003, flowSpeed: 0.25, trail: 0.3, friction: 0.05, jitter: 0.02, palette: 'paper', colorBy: 'horizontal', glow: false, pointerMode: 'vortex', radius: 180, force: 0.6, click: 'emit' }],
  ['Hex dump', { count: 1600, size: 2, render: 'glyphs', glyphSet: 'hex', glyphPick: 'sequence', glyphChange: 'fixed', glyphFont: 'mono', glyphScale: 1, glyphRotate: 'heading', flow: 0.9, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, trail: 0, friction: 0.04, jitter: 0.01, palette: 'cyber', colorBy: 'direction', glow: false, pointerMode: 'vortex', radius: 180, force: 0.8, click: 'gather', lensSlices: 0.4 }],
  ['Equations', { count: 900, size: 2.2, render: 'glyphs', glyphSet: 'math', glyphPick: 'random', glyphChange: 'flicker', glyphRate: 0.005, glyphFont: 'serif', glyphScale: 1.2, glyphRotate: 'none', flow: 0.4, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.12, trail: 0.4, friction: 0.05, jitter: 0.01, palette: 'blueprint', colorBy: 'vertical', glow: false, pointerMode: 'repel', radius: 160, force: 0.6, click: 'ripple', lensMirror: 'lr' }],
  ['Shattered glass', { count: 1600, size: 2.4, render: 'shards', flow: 0.6, flowType: 'cells', flowScale: 0.004, flowSpeed: 0.3, trail: 0.4, friction: 0.04, jitter: 0.03, palette: 'ice', colorBy: 'direction', glow: true, pointerMode: 'repel', radius: 160, force: 1, click: 'shockwave', lensShatter: 0.6 }],
  ['Time slices', { count: 2800, size: 1.4, render: 'streaks', flow: 1, flowType: 'vortex', flowScale: 0.003, flowSpeed: 0.2, trail: 0.85, friction: 0.04, jitter: 0.01, palette: 'rainbow', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 220, force: 0.9, click: 'gather', lensSlices: 0.7 }],
  ['Tunnel', { count: 3000, size: 1.5, render: 'sparkles', flow: 0.8, flowType: 'spiral', flowScale: 0.003, flowSpeed: 0.3, trail: 0.75, friction: 0.03, jitter: 0.02, palette: 'neon', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 240, force: 0.8, click: 'gather', lensZoom: 0.55,
    anim: anim({ lensTwirl: { m: 'wave', s: 'sine', b: 8, d: 0.4 }, hueShift: { m: 'wave', s: 'ramp', b: 8, d: 0.5 } }) }],
  ['Hall of mirrors', { count: 800, size: 2, render: 'arrows', flock: 1, flockAlign: 1.2, flockCohesion: 1, flockSep: 0.8, flockRange: 45, flow: 0.1, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.2, trail: 0.6, friction: 0.01, jitter: 0.05, palette: 'vapor', colorBy: 'direction', glow: true, pointerMode: 'repel', radius: 160, force: 1, click: 'shockwave', lensMirror: 'quad', lensEcho: 0.5 }],
  ['Fan dance', { count: 1800, size: 2.6, render: 'petals', flow: 0.5, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, trail: 0.5, friction: 0.04, jitter: 0.03, palette: 'candy', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 200, force: 0.7, click: 'emit', lensFan: 0.7 }],
  ['LED wall', { count: 3000, size: 2.4, render: 'glow', flow: 0.8, flowType: 'cells', flowScale: 0.004, flowSpeed: 0.4, trail: 0.6, friction: 0.04, jitter: 0.02, palette: 'crimson', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 160, force: 0.9, click: 'shockwave', lensDots: 14 }],
  ['Fountain ring', { count: 1600, size: 1.8, render: 'sparkles', emitter: 'circle', emitMode: 'steady', emitRate: 0.5, emitX: 0.5, emitY: 0.5, emitSize: 150, emitOut: true, launchSpeed: 3.2, launchSpread: 6, lifespan: 2.5, lifeFade: 'flash', lifeSize: 'shrink', flow: 0.2, flowType: 'curl', trail: 0.75, friction: 0.03, jitter: 0.03, gravity: 0, palette: 'tealorange', colorBy: 'age', glow: true, pointerMode: 'repel', radius: 120, force: 0.6, click: 'emit' }],
  ['Edge light', { count: 2200, size: 1.4, render: 'streaks', emitter: 'edges', emitMode: 'steady', emitOut: true, emitRate: 0.6, launchSpeed: 3, launchSpread: 30, lifespan: 8, lifeFade: 'out', flow: 0.6, flowType: 'rise', flowScale: 0.003, flowSpeed: 0.3, trail: 0.85, friction: 0.03, jitter: 0.02, palette: 'aurora', colorBy: 'age', glow: true, pointerMode: 'attract', radius: 220, force: 0.5, click: 'gather' }],
  ['Tesla coil', { count: 700, size: 1.4, render: 'lightning', obstacles: 'circles', obsCircles: '0.3,0.5;0.7,0.5', obsRadius: 55, obsForce: 1.2, obsShow: true, obsPlace: true, flow: 0.8, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.6, trail: 0.4, friction: 0.03, jitter: 0.08, palette: 'vapor', colorBy: 'speed', glow: true, pointerMode: 'attract', radius: 220, force: 0.9, click: 'shockwave' }],
  ['Sumi ink', { count: 2600, size: 1.6, render: 'ink', flow: 0.8, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, trail: 0.94, friction: 0.06, jitter: 0.01, palette: 'paper', colorBy: 'speed', glow: false, pointerMode: 'vortex', radius: 180, force: 0.5, click: 'gather' }],
  ['Reef', { count: 900, size: 2, render: 'arrows', flock: 1, flockAlign: 1.1, flockCohesion: 0.9, flockSep: 0.9, flockRange: 40, obstacles: 'circles', obsCircles: '0.25,0.7;0.55,0.4;0.8,0.72', obsRadius: 60, obsForce: 1.3, obsShow: true, obsPlace: true, flow: 0.2, flowType: 'tide', flowScale: 0.002, flowSpeed: 0.15, trail: 0.5, friction: 0.01, jitter: 0.05, palette: 'ocean', colorBy: 'direction', glow: true, pointerMode: 'repel', radius: 150, force: 1, click: 'thumb' }],
  // Spawning and collisions (the Physics family).
  ['Chain fireworks', { count: 4000, size: 1.1, render: 'sparkles', emitter: 'point', emitMode: 'burst', burstEvery: 0.9, burstSize: 0.02, emitX: 0.5, emitY: 0.97, emitOut: false, launchSpeed: 6.5, launchDir: 270, launchSpread: 30, lifespan: 1.2, lifeFade: 'edges', gravity: 0.25, spawnOn: 'death', spawnCount: 26, spawnSpeed: 3, spawnLife: 1.2, spawnSize: 0.8, spawnTone: 0.08, spawnShare: 0.94, spawnChain: true, flow: 0, trail: 0.8, friction: 0.015, jitter: 0, palette: 'rainbow', colorBy: 'palette', glow: false, pointerMode: 'none', click: 'shockwave' }],
  ['Rain splash', { count: 5000, size: 1.2, render: 'streaks', emitter: 'line', emitMode: 'steady', emitRate: 0.6, emitX: 0.5, emitY: 0.005, emitSize: 2000, emitAngle: 0, emitOut: false, launchSpeed: 4, launchDir: 96, launchSpread: 4, lifespan: 2.2, lifeFade: 'edges', gravity: 0.7, hitWalls: 'floor', hitFloor: 0.88, hitDo: 'bounce', hitBounce: 0.1, hitFriction: 0.6, spawnOn: 'hit', spawnCount: 5, spawnSpeed: 2.2, spawnLife: 0.45, spawnSize: 0.7, spawnTone: 0.1, spawnShare: 0.5, flow: 0, trail: 0.55, friction: 0.01, jitter: 0, palette: 'ice', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 140, force: 0.8, click: 'ripple' }],
  ['Sand heap', { count: 8000, size: 2, render: 'squares', emitter: 'point', emitMode: 'steady', emitRate: 0.06, emitX: 0.5, emitY: 0.04, emitOut: false, launchSpeed: 0.6, launchDir: 90, launchSpread: 40, lifespan: 0, gravity: 0.6, hitWalls: 'box', hitFloor: 0.97, hitDo: 'pile', flow: 0, trail: 0, friction: 0.003, jitter: 0, palette: 'sunset', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 120, force: 1.4, click: 'shockwave' }],
  ['Snow on words', { count: 5000, size: 2.2, render: 'circles', obstacles: 'text', obsText: 'WINTER', obsSize: 0.75, obsShow: false, hitObstacles: true, hitWalls: 'floor', hitFloor: 0.985, hitDo: 'stick', gravity: 0.12, wind: 0.04, windDir: 0, flow: 0.25, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.15, lifespan: 16, lifeFade: 'edges', trail: 0, friction: 0.05, jitter: 0.05, speed: 0.9, palette: 'ice', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 140, force: 1, click: 'ripple' }],
  ['Pinball', { count: 500, size: 3.5, render: 'circles', emitter: 'point', emitMode: 'steady', emitRate: 0.2, emitX: 0.5, emitY: 0.95, emitOut: false, launchSpeed: 10, launchDir: 270, launchSpread: 60, lifespan: 7, lifeFade: 'edges', hitWalls: 'box', hitFloor: 0.97, hitDo: 'bounce', hitBounce: 0.85, hitFriction: 0.02, obstacles: 'circles', obsCircles: '0.25,0.35;0.5,0.5;0.75,0.35;0.38,0.7;0.62,0.7', obsRadius: 50, obsShow: true, hitObstacles: true, gravity: 0.35, flow: 0, trail: 0.5, friction: 0.002, jitter: 0, palette: 'neon', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 160, force: 2, click: 'shockwave' }],
  ['Comet trails', { count: 6000, size: 1.8, render: 'sparkles', flow: 0.9, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, speed: 1.6, spawnOn: 'trail', spawnCount: 10, spawnSpeed: 0.6, spawnLife: 1.2, spawnSize: 0.6, spawnTone: 0.25, spawnShare: 0.92, trail: 0.4, friction: 0.02, jitter: 0, palette: 'cosmic', colorBy: 'palette', glow: true, pointerMode: 'vortex', radius: 200, force: 0.8, click: 'shockwave' }],
  ['Marble bowl', { count: 900, size: 3, render: 'bubbles', hitWalls: 'bowl', hitFloor: 0.95, hitDo: 'bounce', hitBounce: 0.5, hitFriction: 0.01, gravity: 0.35, flow: 0, trail: 0, friction: 0.004, jitter: 0, space: 0.6, spaceDist: 10, palette: 'pastel', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 160, force: 1.5, click: 'shockwave' }],
  // Media emitters: sprites, 3D models, video.
  ['Butterflies', { count: 260, size: 3, render: 'sprite', spriteScale: 5, spriteTurn: 'heading', spriteTint: true, spriteFps: 12, flock: 0.6, flockAlign: 0.8, flockCohesion: 0.6, flockSep: 1.2, flockRange: 60, flow: 0.4, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, speed: 0.9, trail: 0, friction: 0.03, jitter: 0.1, sizeVar: 0.4, palette: 'candy', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 160, force: 0.8, click: 'gather' }],
  ['Rocket launch', { count: 9000, size: 1.3, render: 'dots', shape: 'solid', shapeSolid: 'model', shapeSize: 0.62, shapeSpin: 0.4, shapeTilt: 0, entrance: 'centre', homeStrength: 1.4, spawnOn: 'trail', spawnFrom: 'bottom', spawnCount: 10, spawnSpeed: 7, spawnLife: 1.1, spawnSize: 1.1, spawnTone: 0.12, spawnShare: 0.55, spawnChain: true, gravity: 0.3, flow: 0, trail: 0.7, friction: 0.02, jitter: 0, depth: 0.8, palette: 'ember', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 0.8, click: 'shockwave' }],
  ['Running fox', { count: 9000, size: 1.2, render: 'dots', shape: 'solid', shapeSolid: 'fox', modelClip: 3, modelSpeed: 1, modelBeat: true, shapeSize: 0.85, shapeSpin: 0, shapeFacing: 60, shapeTilt: -10, entrance: 'centre', homeStrength: 1.8, flow: 0, trail: 0.55, friction: 0.05, jitter: 0, depth: 0.6, palette: 'ember', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 1, click: 'shockwave' }],
  ['Night walker', { count: 9000, size: 1.2, render: 'dots', shape: 'solid', shapeSolid: 'walker', modelClip: 1, modelSpeed: 1, modelBeat: true, shapeSize: 0.9, shapeSpin: 0.25, shapeFacing: 0, shapeTilt: -15, entrance: 'centre', homeStrength: 1.8, flow: 0, trail: 0.5, friction: 0.05, jitter: 0, depth: 0.7, palette: 'ocean', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 1, click: 'shockwave' }],
  ['Your video', { count: 5000, size: 1.4, render: 'dots', shape: 'image', imageMode: 'bright', imageRate: 12, shapeSize: 0.95, homeStrength: 1.5, colorBy: 'camera', flow: 0, trail: 0.4, friction: 0.06, jitter: 0, palette: 'mono', glow: false, pointerMode: 'repel', radius: 120, force: 1, click: 'shockwave' }],
];

// --- Growth: "seed to tree" ---
// One look that grows, stage by stage, from a handful of particles into
// everything at once. Each stage adds to the last; newcomers bud off the
// particles already there. The timeline set "Seed to tree" plays them in order.
const LENS_OFF: Partial<Settings> = {
  lensMirror: 'off', lensTiles: 0, lensZoom: 0, lensSplit: 0, lensGlitch: 0, lensDots: 0, lensTwirl: 0, lensWave: 0,
  lensRipple: 0, lensFan: 0, lensShatter: 0, lensSlices: 0, lensEcho: 0, lensGlow: 0, lensCrt: 0, audioKaleido: 0,
};
const seed: Partial<Settings> = {
  ...LENS_OFF, budding: true, count: 7, size: 2.6, sizeVar: 0.2, render: 'glow', shape: 'pattern', shapePattern: 'sunflower', shapeSize: 0.04, entrance: 'formed',
  flow: 0.05, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.05, speed: 0.4, trail: 0.75, friction: 0.05, jitter: 0.03,
  palette: 'gold', colorBy: 'palette', glow: false, pointerMode: 'attract', radius: 200, force: 0.3, click: 'ripple',
};
const sprout: Partial<Settings> = { ...seed, count: 40, size: 2, shapeSize: 0.12, jitter: 0.05, palette: 'desert', colorBy: 'radial' };
const bud: Partial<Settings> = { ...sprout, count: 220, size: 1.6, render: 'sparkles', shapeSize: 0.34, flow: 0.15, trail: 0.8, glow: true, palette: 'desert' };
const roots: Partial<Settings> = {
  ...bud, count: 700, size: 1.4, render: 'streaks', shape: 'none', flow: 0.6, flowSpeed: 0.2, speed: 0.9, trail: 0.88,
  jitter: 0.01, palette: 'forest', colorBy: 'direction', pointerMode: 'vortex', force: 0.6,
};
const branches: Partial<Settings> = {
  ...roots, count: 1100, size: 1.6, render: 'ribbons', ribbonLen: 18, trail: 0, flow: 0.8, flowSpeed: 0.25,
  flock: 0.6, flockAlign: 1, flockCohesion: 0.8, flockSep: 0.8, flockRange: 40, palette: 'tealorange',
};
const canopy: Partial<Settings> = {
  ...branches, count: 2600, size: 1.6, render: 'sparkles', ribbonLen: 12, trail: 0.7, flock: 0, depth: 1, depthParallax: 1,
  wells: '0.5,0.5,vortex', wellForce: 0.7, wellRange: 360, showWells: false, palette: 'aurora', colorBy: 'depth', click: 'shockwave',
};
const blossom: Partial<Settings> = {
  ...canopy, count: 4500, size: 1.3, render: 'streaks', flow: 1.1, flowSpeed: 0.35, speed: 1.3, trail: 0.82, depth: 1.4,
  wells: '0.5,0.5,vortex;0.3,0.35,attract;0.7,0.65,attract', wellForce: 1, palette: 'cosmic', colorBy: 'speed',
  lensGlow: 0.45, lensTwirl: 0.25,
};
const extravaganza: Partial<Settings> = {
  ...blossom, count: 7000, size: 1.5, render: 'mixed', mixStyles: 'sparkles,streaks,glow,comets', flow: 1.4, speed: 1.6,
  trail: 0.8, depth: 1.8, depthParallax: 1.4, wellForce: 1.3, palette: 'neon', colorBy: 'cycle',
  audioKaleido: 6, lensGlow: 0.7, lensTwirl: 0.4, lensEcho: 0.3, lensSplit: 0.25,
};
PRESETS.push(
  ['Seed', seed], ['Sprout', sprout], ['Bud', bud], ['Roots', roots],
  ['Branches', branches], ['Canopy', canopy], ['Blossom', blossom], ['Extravaganza', extravaganza],
);
// --- Stories: more timelines that tell one ---
// Each stage starts from the one before and changes a few things, so a
// story reads as one world changing. `chapter` keeps the lenses and the
// stage-specific extras (emitters, wells, obstacles, flocks) from leaking.
const CLEAN: Partial<Settings> = {
  ...LENS_OFF, budding: false, shape: 'none', shapeCycle: 0, emitter: 'none', wells: '', obstacles: 'none', flock: 0, depth: 0,
  gravity: 0, wind: 0, lifespan: 0, edges: 'wrap', entrance: 'drift', pointerMode: 'repel', radius: 140, force: 0.6, click: 'shockwave',
};
function story(...stages: [string, Partial<Settings>][]) {
  let at: Partial<Settings> = { ...CLEAN };
  for (const [name, d] of stages) {
    at = { ...at, ...d };
    PRESETS.push([name, at]);
  }
}
story(
  ['Singularity', { budding: true, count: 5, size: 3, render: 'glow', shape: 'pattern', shapePattern: 'sunflower', shapeSize: 0.01, entrance: 'formed', flow: 0, speed: 0.3, trail: 0.7, friction: 0.05, jitter: 0.05, palette: 'ice', colorBy: 'palette', glow: true }],
  ['Big bang', { count: 6000, size: 1.3, render: 'streaks', shape: 'none', wells: '0.5,0.5,repel', wellForce: 1, wellRange: 500, showWells: false, speed: 2.4, friction: 0.01, flow: 0.2, flowType: 'curl', palette: 'infra', colorBy: 'speed', trail: 0.6, lensGlow: 0.6 }],
  ['Primordial gas', { budding: false, count: 4000, size: 2, render: 'glow', wells: '', flow: 0.6, flowScale: 0.002, flowSpeed: 0.15, speed: 0.6, friction: 0.04, palette: 'vapor', colorBy: 'direction', trail: 0.85, lensGlow: 0.3 }],
  ['First stars', { count: 3000, size: 1.5, render: 'sparkles', flow: 0.2, flock: 0.5, flockCohesion: 1.6, flockSep: 0.5, flockAlign: 0.2, flockRange: 50, palette: 'cosmic', colorBy: 'speed', trail: 0.6 }],
  ['Galaxies', { count: 4500, size: 1.4, flock: 0, wells: '0.3,0.4,vortex;0.72,0.6,vortex', wellForce: 1, wellRange: 260, depth: 1, depthParallax: 0.8, colorBy: 'depth', trail: 0.75 }],
  ['Event horizon', { count: 5000, size: 1.3, render: 'comets', wells: '0.5,0.5,attract;0.5,0.5,vortex', wellForce: 1.8, wellRange: 700, palette: 'infra', colorBy: 'speed', lensTwirl: 0.5, lensGlow: 0.5 }],
);
story(
  ['Dawn', { count: 600, size: 4, sizeVar: 0.6, render: 'bokeh', flow: 0.2, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.08, speed: 0.5, friction: 0.04, jitter: 0.02, palette: 'pastel', colorBy: 'vertical', trail: 0, glow: true, depth: 0.6, depthParallax: 0.5 }],
  ['Morning', { count: 2500, size: 1.6, sizeVar: 0.3, render: 'dots', flow: 0.6, flowType: 'waves', flowScale: 0.004, flowSpeed: 0.25, speed: 0.9, wind: 0.2, windDir: 0, palette: 'ice', colorBy: 'direction', trail: 0.8, depth: 0 }],
  ['Midday', { count: 4500, size: 1.2, render: 'streaks', flow: 1.2, flowType: 'curl', flowSpeed: 0.5, speed: 1.6, wind: 0, palette: 'desert', colorBy: 'speed', trail: 0.85, lensGlow: 0.2 }],
  ['Golden hour', { count: 3000, size: 1.3, flow: 0.8, flowSpeed: 0.25, speed: 1, wind: 0.3, palette: 'sunset', colorBy: 'vertical', trail: 0.92, lensGlow: 0.5 }],
  ['Dusk embers', { count: 1500, size: 1.8, render: 'glow', flow: 0.4, wind: 0, gravity: -0.1, palette: 'ember', colorBy: 'speed', trail: 0.85, lensGlow: 0.3 }],
  ['Firefly night', { count: 300, size: 1.6, render: 'glow', gravity: 0, lifespan: 5, lifeFade: 'swell', flow: 0.3, flowScale: 0.003, flowSpeed: 0.1, speed: 0.6, palette: 'gold', colorBy: 'palette', pointerMode: 'attract', radius: 220, force: 0.3, trail: 0.6, lensGlow: 0.4 }],
  ['Starry night', { count: 1800, size: 1.2, render: 'sparkles', lifespan: 0, depth: 1, depthParallax: 0.6, flow: 0.05, speed: 0.3, wind: 0.05, windDir: 180, palette: 'ice', colorBy: 'depth', trail: 0.3, lensGlow: 0.2 }],
);
story(
  ['Still pond', { count: 2000, size: 1.2, render: 'dots', flow: 0.1, flowType: 'waves', flowScale: 0.003, flowSpeed: 0.1, speed: 0.3, friction: 0.08, jitter: 0.01, palette: 'ocean', colorBy: 'horizontal', trail: 0.9, glow: true, click: 'ripple' }],
  ['Wind rises', { count: 3000, render: 'streaks', wind: 0.6, windDir: 0, flow: 0.6, flowSpeed: 0.4, speed: 1.2, friction: 0.04, palette: 'ice', colorBy: 'speed', trail: 0.85 }],
  ['Rain', { count: 3500, gravity: 1.2, wind: 0.3, flow: 0.2, speed: 1.5, palette: 'ocean', trail: 0.7 }],
  ['Lightning', { palette: 'mono', lensGlitch: 0.5, lensSplit: 0.3, lensGlow: 0.3 }],
  ['Full storm', { count: 6000, speed: 2.2, wind: 0.9, flow: 1.8, flowType: 'curl', flowSpeed: 1, gravity: 0.8, palette: 'ice', lensWave: 0.35, lensGlitch: 0.4, lensSplit: 0.3 }],
  ['Clearing', { count: 1500, size: 1.5, render: 'dots', gravity: 0, wind: 0.1, flow: 0.2, flowType: 'waves', flowSpeed: 0.1, speed: 0.4, palette: 'ice', colorBy: 'vertical', trail: 0.8, lensGlitch: 0, lensSplit: 0, lensWave: 0, lensGlow: 0.3 }],
);
story(
  ['Raindrop', { count: 30, size: 2, render: 'glow', shape: 'pattern', shapePattern: 'sunflower', shapeSize: 0.03, entrance: 'formed', flow: 0, speed: 0.3, trail: 0.7, friction: 0.05, jitter: 0.02, palette: 'ocean', colorBy: 'palette', glow: true }],
  ['Ripples', { count: 1500, size: 1.2, render: 'dots', shape: 'geo', shapeGeo: 'circle', shapeSpin: 0, shapeSize: 0.6, shapeCycle: 4, flow: 0.1, flowType: 'waves', colorBy: 'radial', trail: 0.85, click: 'ripple' }],
  ['Streams', { count: 2500, render: 'streaks', shape: 'none', shapeCycle: 0, obstacles: 'circles', obsCircles: '0.3,0.4;0.6,0.62;0.78,0.3', obsRadius: 50, obsForce: 1.2, obsShow: true, wind: 0.4, windDir: 0, edges: 'enter', flow: 0.4, flowSpeed: 0.2, speed: 0.9, colorBy: 'speed', trail: 0.88 }],
  ['River', { count: 4000, wind: 0.8, flow: 0.8, flowScale: 0.003, speed: 1.3, palette: 'ice' }],
  ['Falls', { count: 3000, emitter: 'line', emitMode: 'steady', emitRate: 0.4, emitX: 0.5, emitY: 0.08, emitSize: 700, emitAngle: 0, emitOut: false, launchSpeed: 1, launchDir: 90, launchSpread: 20, lifespan: 5, lifeFade: 'out', gravity: 1, wind: 0, edges: 'wrap', obsCircles: '0.35,0.55;0.62,0.72', obsRadius: 55, flow: 0.15, palette: 'ocean', colorBy: 'age' }],
  ['Open ocean', { count: 6000, emitter: 'none', lifespan: 0, gravity: 0, obstacles: 'none', flow: 1, flowType: 'waves', flowScale: 0.0015, flowSpeed: 0.4, speed: 1, depth: 1, depthParallax: 0.6, colorBy: 'depth', trail: 0.85, lensWave: 0.4, lensGlow: 0.3 }],
);
story(
  ['Star cloud', { count: 4000, size: 1.6, render: 'glow', flow: 0.5, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.15, speed: 0.6, friction: 0.04, palette: 'lavender', colorBy: 'direction', trail: 0.8, glow: true }],
  ['Collapse', { wells: '0.5,0.5,attract', wellForce: 1.4, wellRange: 800, showWells: false, palette: 'ember', colorBy: 'speed' }],
  ['Young star', { count: 2500, size: 1.2, render: 'dots', wells: '', shape: 'pattern', shapePattern: 'sunflower', shapeSize: 0.25, entrance: 'formed', palette: 'gold', colorBy: 'radial', jitter: 0.08, lensGlow: 0.35 }],
  ['Red giant', { count: 3000, shapeSize: 0.7, size: 1.6, palette: 'crimson', jitter: 0.12, lensGlow: 0.4 }],
  ['Supernova', { count: 7000, shape: 'none', wells: '0.5,0.5,repel', wellForce: 2, wellRange: 900, speed: 2.5, friction: 0.015, render: 'streaks', size: 1.3, palette: 'rainbow', colorBy: 'speed', lensSplit: 0.3 }],
  ['Remnant', { count: 260, size: 5.5, sizeVar: 0.7, render: 'bokeh', wells: '', flow: 0.2, speed: 0.5, friction: 0.04, depth: 1, depthParallax: 0.6, palette: 'vapor', colorBy: 'depth', lensSplit: 0, lensGlow: 0.15 }],
);
story(
  ['A few birds', { count: 25, size: 2.6, render: 'arrows', flock: 1, flockAlign: 1.2, flockCohesion: 1, flockSep: 0.8, flockRange: 60, flow: 0.15, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.2, speed: 1, friction: 0.01, jitter: 0.06, palette: 'ice', colorBy: 'direction', trail: 0.5, glow: false }],
  ['Flock', { count: 400, size: 2.2 }],
  ['Murmuration', { count: 1500, size: 1.6, flockRange: 45, trail: 0.6, palette: 'sunset' }],
  ['The split', { obstacles: 'circles', obsCircles: '0.5,0.5', obsRadius: 140, obsForce: 1.4, obsShow: false }],
  ['Sky shapes', { obstacles: 'none', shape: 'geo', shapeGeo: 'circle', shapeSpin: 0, shapeSize: 0.7, entrance: 'drift', flock: 0.5 }],
  ['Scatter', { shape: 'none', flock: 0.3, speed: 2, render: 'streaks', trail: 0.75 }],
);


// --- FX: scenes built around the GPU looks (the FX folder) ---
const FX: [string, Partial<Settings>][] = [
  ['Starburst bloom', { ...CLEAN, count: 4500, size: 1.3, render: 'sparkles', wells: '0.5,0.5,repel', wellForce: 0.8, wellRange: 420, showWells: false, flow: 0.4, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.3, speed: 1.4, trail: 0.7, friction: 0.02, jitter: 0.03, palette: 'infra', colorBy: 'radial', glow: true, click: 'shockwave',
    gfxBloom: 1.3, gfxSpread: 0.7, gfxRays: 0.75, gfxVignette: 0.5, gfxKick: 0.8 }],
  ['Hyperspace', { ...CLEAN, count: 3500, size: 1.2, render: 'streaks', flow: 1, flowType: 'vortex', flowScale: 0.003, flowSpeed: 0.5, speed: 1.6, friction: 0.03, jitter: 0.02, palette: 'ice', colorBy: 'radial', trail: 0.6, glow: true, pointerMode: 'vortex', radius: 220, force: 0.8,
    gfxFeedback: 'tunnel', gfxZoom: 0.6, gfxSpin: 0.25, gfxLength: 0.9, gfxBloom: 0.7, gfxSplit: 0.5, gfxKick: 0.8,
    anim: anim({ gfxSpin: { m: 'wave', s: 'sine', b: 16, d: 0.6 } }) }],
  ['Liquid dream', { ...CLEAN, count: 200, size: 4.5, sizeVar: 0.6, render: 'bokeh', flow: 0.4, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.08, speed: 0.5, friction: 0.04, jitter: 0.02, palette: 'candy', colorBy: 'palette', trail: 0.2, glow: true, depth: 0.8, depthParallax: 0.5,
    gfxLens: 'liquid', gfxShock: 1.1, gfxBloom: 0.5, gfxGrade: 'sunset', gfxGradeAmt: 0.4, gfxGrain: 0.3, gfxVignette: 0.5 }],
  ['Retro arcade', { ...CLEAN, count: 1800, size: 2.6, render: 'squares', flow: 0.9, flowType: 'cells', flowScale: 0.004, flowSpeed: 0.4, speed: 1.1, trail: 0.5, friction: 0.04, jitter: 0.02, palette: 'neon', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 160, force: 0.9,
    gfxSurface: 'crt', gfxCell: 8, gfxBloom: 0.7, gfxSplit: 0.5, gfxKick: 0.7 }],
  ['Green screen', { ...CLEAN, count: 2200, size: 2.2, render: 'glow', gravity: 0.6, flow: 0.15, flowType: 'rise', speed: 0.9, trail: 0.85, friction: 0.03, jitter: 0, palette: 'forest', colorBy: 'vertical', glow: true, pointerMode: 'repel', radius: 140,
    gfxSurface: 'ascii', gfxCell: 12, gfxGrade: 'acid', gfxGradeAmt: 0.85, gfxBloom: 0.5, gfxVignette: 0.5 }],
  ['Heat signature', { ...CLEAN, count: 700, size: 2.4, sizeVar: 0.4, render: 'glow', flow: 0.6, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, speed: 0.8, trail: 0.5, friction: 0.04, jitter: 0.03, palette: 'ice', colorBy: 'speed', glow: true, pointerMode: 'attract', radius: 200, force: 0.6, click: 'implode',
    gfxSurface: 'thermal', gfxGrain: 0.25 }],
  ['Rose window', { ...CLEAN, count: 1400, size: 5, sizeVar: 0.5, render: 'glow', flow: 0.5, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.15, speed: 0.7, trail: 0.7, friction: 0.04, jitter: 0.02, palette: 'rainbow', colorBy: 'radial', glow: true,
    gfxLens: 'kaleido', gfxSlices: 8, gfxLensMix: 0.85, gfxSurface: 'mosaic', gfxCell: 10, gfxBloom: 0.5, gfxVignette: 0.6 }],
  ['Mirror dimension', { ...CLEAN, count: 1200, size: 1.6, render: 'ribbons', ribbonLen: 16, flock: 0.7, flockAlign: 1, flockCohesion: 0.8, flockSep: 0.8, flockRange: 40, flow: 0.6, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.25, speed: 1.1, trail: 0, friction: 0.03, palette: 'vapor', colorBy: 'direction', glow: true,
    gfxFeedback: 'mirror', gfxZoom: 0.55, gfxSpin: 0.5, gfxLength: 0.92, gfxBloom: 0.7, gfxVignette: 0.45,
    anim: anim({ gfxSpin: { m: 'wave', s: 'sine', b: 16, d: 1 } }) }],
  ['Candle melt', { ...CLEAN, count: 800, size: 2, render: 'embers', gravity: -0.25, flow: 0.5, flowType: 'rise', flowScale: 0.004, flowSpeed: 0.4, speed: 0.8, trail: 0.5, friction: 0.03, jitter: 0.12, palette: 'ember', colorBy: 'speed', glow: true, pointerMode: 'repel', radius: 150, click: 'emit',
    gfxFeedback: 'melt', gfxFlow: 1.2, gfxLength: 0.9, gfxBloom: 0.6, gfxGrain: 0.4, gfxVignette: 0.65 }],
  ['Pixel rain', { ...CLEAN, count: 2400, size: 1.6, render: 'sparkles', gravity: 0.3, flow: 0.3, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, speed: 0.8, trail: 0.6, friction: 0.03, jitter: 0.02, palette: 'cosmic', colorBy: 'horizontal', glow: true,
    gfxLens: 'sort', gfxShock: 1.6, gfxBloom: 0.6, gfxGrade: 'ocean', gfxGradeAmt: 0.35 }],
  ['Magnifiers', { ...CLEAN, count: 500, size: 2, render: 'links', linkDist: 90, flow: 0.15, flowType: 'curl', flowSpeed: 0.1, speed: 0.6, trail: 0, friction: 0.02, jitter: 0.04, palette: 'blueprint', colorBy: 'palette', pointerMode: 'attract', radius: 200, force: 0.3, click: 'ripple',
    gfxLens: 'glass', gfxCount: 3, gfxFollow: 'wander', gfxLensSize: 0.9, gfxBend: 0.85, gfxBloom: 0.45 }],
  ['Peephole rave', { ...CLEAN, count: 4000, size: 1.3, render: 'streaks', flow: 1.4, flowType: 'vortex', flowScale: 0.004, flowSpeed: 0.8, speed: 1.6, trail: 0.7, friction: 0.04, jitter: 0.04, palette: 'neon', colorBy: 'speed', glow: true, pointerMode: 'vortex', radius: 220, force: 1.1,
    gfxLens: 'fisheye', gfxShock: 1.4, gfxSurface: 'led', gfxCell: 7, gfxSurfMix: 0.55, gfxSplit: 0.6, gfxBloom: 0.7, gfxKick: 1 }],
  ['Silent film', { ...CLEAN, count: 2000, size: 1.6, render: 'ink', flow: 0.8, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.12, speed: 0.7, trail: 0.9, friction: 0.06, jitter: 0.01, palette: 'ice', colorBy: 'speed', glow: false, pointerMode: 'vortex', radius: 180, force: 0.5,
    gfxFeedback: 'smear', gfxFlow: 0.6, gfxLength: 0.9, gfxGrade: 'mono', gfxGradeAmt: 1, gfxGrain: 0.7, gfxVignette: 0.85 }],
  ['Pop art', { ...CLEAN, count: 1600, size: 3.2, render: 'petals', flow: 0.5, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, speed: 0.8, trail: 0.5, friction: 0.04, jitter: 0.03, palette: 'candy', colorBy: 'radial', glow: true, pointerMode: 'vortex', radius: 200, force: 0.7,
    gfxSurface: 'halftone', gfxCell: 11, gfxBloom: 0.35 }],
  ['Bass drop', { ...CLEAN, count: 4500, size: 1.3, render: 'comets', wells: '0.5,0.5,vortex', wellForce: 1, wellRange: 500, showWells: false, flow: 0.5, flowType: 'curl', speed: 1.4, trail: 0.75, friction: 0.03, palette: 'crimson', colorBy: 'speed', glow: true, click: 'shockwave',
    gfxLens: 'shock', gfxShock: 1.5, gfxBloom: 1, gfxRays: 0.45, gfxSplit: 0.4, gfxKick: 1 }],
  ['VHS tape', { ...CLEAN, count: 2200, size: 1.6, render: 'streaks', flow: 0.8, flowType: 'waves', flowScale: 0.003, flowSpeed: 0.3, speed: 1, trail: 0.8, friction: 0.04, jitter: 0.02, palette: 'vapor', colorBy: 'horizontal', glow: true, pointerMode: 'vortex', radius: 180, force: 0.6,
    gfxSurface: 'vhs', gfxBloom: 0.6, gfxGrain: 0.35, gfxVignette: 0.5, gfxGlitch: 0.35, gfxGlitchOn: 'random' }],
  ['Oil painting', { ...CLEAN, count: 1200, size: 3, sizeVar: 0.5, render: 'glow', flow: 0.6, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.12, speed: 0.6, trail: 0.8, friction: 0.05, jitter: 0.02, palette: 'sunset', colorBy: 'direction', glow: true, pointerMode: 'vortex', radius: 200, force: 0.5,
    gfxSurface: 'oil', gfxCell: 12, gfxVignette: 0.35, gfxGrain: 0.15 }],
  ['Datamosh', { ...CLEAN, count: 3000, size: 1.5, render: 'comets', flow: 1.2, flowType: 'cells', flowScale: 0.004, flowSpeed: 0.6, speed: 1.5, trail: 0.6, friction: 0.03, jitter: 0.03, palette: 'neon', colorBy: 'speed', glow: true, click: 'shockwave',
    gfxEcho: 4, gfxEchoDelay: 4, gfxEchoSpread: 0.5, gfxGlitch: 0.7, gfxGlitchOn: 'snare', gfxSplit: 0.5, gfxKick: 0.9 }],
  ['Neon outline', { ...CLEAN, count: 1200, size: 2.2, sizeVar: 0.4, render: 'streaks', flow: 0.5, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, speed: 0.8, trail: 0.5, friction: 0.04, jitter: 0.02, palette: 'candy', colorBy: 'radial', glow: true,
    gfxSurface: 'neon', gfxCell: 8, gfxBloom: 0.5, gfxSpread: 0.7, gfxTint: 'pink', gfxHueCycle: 0.3 }],
  ['Miniature city', { ...CLEAN, count: 2500, size: 1.8, render: 'squares', flow: 0.9, flowType: 'wind', flowScale: 0.003, flowSpeed: 0.3, speed: 1, trail: 0.5, friction: 0.04, jitter: 0.02, palette: 'tealorange', colorBy: 'horizontal', glow: true,
    gfxLens: 'tilt', gfxShock: 1.3, gfxBloom: 0.35, gfxDisplace: 0.2 }],
];
PRESETS.push(...FX);

// --- Light & world: material lighting, shadows, floors, skies, masks, print finishes, focus and orbit ---
const WORLD: [string, Partial<Settings>][] = [
  ['Chrome beads', { ...CLEAN, count: 900, size: 3.4, sizeVar: 0.5, render: 'marbles', flow: 0.4, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.12, speed: 0.6, trail: 0, friction: 0.05, jitter: 0.01, palette: 'mono', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 160, force: 0.7,
    partMaterial: 'metal', lightFrom: 'finger', lightRelief: 0.7, floorAmt: 0.6, skyMode: 'night' }],
  ['Glass marbles', { ...CLEAN, count: 600, size: 4, sizeVar: 0.6, render: 'marbles', gravity: 0.6, edges: 'bounce', flow: 0.1, speed: 0.6, trail: 0, friction: 0.04, jitter: 0.01, palette: 'candy', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 180, force: 1,
    partMaterial: 'glass', lightFrom: 'topleft', lightRelief: 0.6, shadowAmt: 0.7, palBg: 'light' }],
  ['Soap film', { ...CLEAN, count: 220, size: 7, sizeVar: 0.6, render: 'bubbles', gravity: -0.15, flow: 0.3, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.08, speed: 0.4, trail: 0, friction: 0.04, jitter: 0.02, palette: 'pastel', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 160, force: 0.5, click: 'ripple',
    partMaterial: 'soap', lightFrom: 'circle', lightRelief: 0.5, skyMode: 'dawn', skyHaze: 0.4 }],
  ['Clay figures', { ...CLEAN, count: 1400, size: 2.6, render: 'circles', shape: 'text', shapeText: 'CLAY', entrance: 'formed', homeStrength: 1.2, flow: 0, trail: 0, friction: 0.06, jitter: 0, palette: 'terracotta', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 120, force: 0.8,
    partMaterial: 'matte', lightFrom: 'finger', lightRelief: 0.8, shadowAmt: 0.6, palBg: 'light' }],
  ['Beach at dusk', { ...CLEAN, count: 1800, size: 1.6, sizeVar: 0.5, render: 'glow', flow: 0.5, flowType: 'waves', flowScale: 0.002, flowSpeed: 0.15, speed: 0.6, trail: 0.6, friction: 0.04, jitter: 0.02, palette: 'sunset', colorBy: 'vertical', glow: true, pointerMode: 'vortex', radius: 180, force: 0.5,
    skyMode: 'dusk', skyHaze: 0.6, floorAmt: 0.5, gfxBurn: 0.4 }],
  ['Undersea', { ...CLEAN, count: 1500, size: 1.8, sizeVar: 0.6, render: 'bubbles', gravity: -0.2, flow: 0.4, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, speed: 0.5, trail: 0.3, friction: 0.04, jitter: 0.03, palette: 'deepsea', colorBy: 'depth', glow: true, depth: 1, depthFog: 0.5, pointerMode: 'repel', radius: 150, force: 0.6,
    skyMode: 'ocean', skyHaze: 0.5, partMaterial: 'glass', lightFrom: 'top' }],
  ['Forest light', { ...CLEAN, count: 1200, size: 1.6, render: 'fireflies', flow: 0.3, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.08, speed: 0.4, trail: 0.5, friction: 0.05, jitter: 0.03, palette: 'forest', colorBy: 'palette', glow: true, pointerMode: 'attract', radius: 180, force: 0.4,
    skyMode: 'forest', skyHaze: 0.5, gfxBurn: 0.5 }],
  ['Light through words', { ...CLEAN, count: 3200, size: 1.6, render: 'streaks', flow: 1, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.3, speed: 1.2, trail: 0.6, friction: 0.03, jitter: 0.02, palette: 'aurora', colorBy: 'direction', glow: true, pointerMode: 'vortex', radius: 200, force: 0.6,
    maskMode: 'inside', maskShape: 'word', maskText: 'LIGHT' }],
  ['Cut-out heart', { ...CLEAN, count: 2600, size: 1.8, render: 'glow', flow: 0.7, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, speed: 0.8, trail: 0.5, friction: 0.04, jitter: 0.02, palette: 'blush', colorBy: 'radial', glow: true, pointerMode: 'repel', radius: 150, force: 0.6,
    maskMode: 'outside', maskShape: 'heart' }],
  ['Riso poster', { ...CLEAN, count: 1600, size: 2.6, sizeVar: 0.5, render: 'circles', flow: 0.6, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.12, speed: 0.6, trail: 0.4, friction: 0.05, jitter: 0.02, palette: 'risograph', colorBy: 'palette', glow: false, pointerMode: 'vortex', radius: 180, force: 0.5,
    gfxSurface: 'riso', gfxCell: 8 }],
  ['Ink sketchbook', { ...CLEAN, count: 2200, size: 1.6, render: 'streaks', flow: 0.8, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.12, speed: 0.7, trail: 0.85, friction: 0.05, jitter: 0.01, palette: 'mono', colorBy: 'speed', glow: false, pointerMode: 'vortex', radius: 180, force: 0.5,
    gfxSurface: 'paper', gfxCell: 8 }],
  ['Woodblock', { ...CLEAN, count: 1800, size: 2.4, render: 'ribbons', flow: 0.7, flowType: 'waves', flowScale: 0.002, flowSpeed: 0.15, speed: 0.6, trail: 0.7, friction: 0.05, jitter: 0.01, palette: 'ocean', colorBy: 'vertical', glow: false, pointerMode: 'repel', radius: 150, force: 0.6,
    gfxSurface: 'linocut', gfxCell: 8 }],
  ['Focus pull', { ...CLEAN, count: 1400, size: 2.4, sizeVar: 0.5, render: 'bokeh', flow: 0.2, flowScale: 0.002, flowSpeed: 0.06, speed: 0.4, trail: 0, friction: 0.04, jitter: 0.02, palette: 'gold', colorBy: 'depth', glow: true, depth: 1, depthParallax: 0.6, depthSoft: 0.8, depthFocus: 0.5, depthOrbit: 0.3, pointerMode: 'repel', radius: 160, force: 0.4 }],
  // Plays its own Sound (house drums, bass, steps) and the light follows it.
  ['Lit by the beat', { ...CLEAN, count: 900, size: 3.6, sizeVar: 0.5, render: 'circles', flow: 0.4, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.12, speed: 0.6, trail: 0, friction: 0.05, jitter: 0.01, palette: 'neon', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 160, force: 0.6,
    partMaterial: 'gloss', lightFrom: 'top', lightRelief: 0.5, shadowAmt: 0.5, skyMode: 'night',
    audioBurn: 1, audioShine: 1, audioLight: 1,
    sndVol: 0.6, sndGenre: 'house', sndDrums: 0.8, sndMove: true, sndBass: 0.7, sndBassDrive: true, sndSeq: 0.6, sndNoteDrive: true }],
  ['Orbiting cloud', { ...CLEAN, count: 3500, size: 1.3, render: 'dots', shape: 'solid', shapeSolid: 'sphere', shapeSize: 0.7, entrance: 'centre', entranceTime: 2.5, flow: 0, trail: 0.4, friction: 0.05, jitter: 0, depth: 1, depthParallax: 0.5, depthFog: 0.4, depthOrbit: 0.6, palette: 'twilight', colorBy: 'depth', glow: true, pointerMode: 'repel', radius: 120, force: 0.7,
    floorAmt: 0.4, skyMode: 'night' }],
];
PRESETS.push(...WORLD);

// --- Polish showcases: lit spheres, long exposure, motion blur, shaped bokeh,
// sunbeams from the light, and liquid surfaces lit by Light & material ---
const SHOWCASE: [string, Partial<Settings>][] = [
  ['Lamp-lit spheres', { ...CLEAN, count: 700, size: 4.2, sizeVar: 0.6, render: 'marbles', flow: 0.35, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.1, speed: 0.5, trail: 0, friction: 0.05, jitter: 0.01, palette: 'candy', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 170, force: 0.7,
    partMaterial: 'gloss', lightFrom: 'circle', shadowAmt: 0.5, aoAmt: 0.6, skyMode: 'night' }],
  ['Long exposure', { ...CLEAN, count: 160, size: 1.3, sizeVar: 0.4, render: 'circles', flow: 0.9, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.2, speed: 1.4, trail: 0, friction: 0.03, jitter: 0.01, palette: 'synthwave', colorBy: 'palette', glow: true, pointerMode: 'vortex', radius: 220, force: 0.7,
    gfxFeedback: 'expose', gfxLength: 0.96, gfxBloom: 0.2 }],
  ['Speed blur', { ...CLEAN, count: 2600, size: 1.6, sizeVar: 0.5, render: 'circles', flow: 1, flowType: 'curl', flowScale: 0.0025, flowSpeed: 0.35, speed: 2.6, trail: 0, friction: 0.02, jitter: 0.01, palette: 'cyber', colorBy: 'speed', glow: true, pointerMode: 'vortex', radius: 220, force: 0.9,
    motionBlur: 0.8, gfxBloom: 0.3 }],
  ['Hexagon city lights', { ...CLEAN, count: 320, size: 2.6, sizeVar: 0.6, render: 'bokeh', bokehShape: 'hex', flow: 0.2, flowScale: 0.002, flowSpeed: 0.05, speed: 0.3, trail: 0, friction: 0.04, jitter: 0.02, palette: 'tealorange', colorBy: 'depth', glow: true, depth: 1, depthParallax: 0.5, depthSoft: 0.6, depthFocus: 0.4, depthOrbit: 0.2, depthFog: 0.5, pointerMode: 'repel', radius: 160, force: 0.4,
    skyMode: 'dusk', skyHaze: 0.4 }],
  ['Sunbeams', { ...CLEAN, count: 900, size: 1.8, sizeVar: 0.5, render: 'glow', flow: 0.3, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, speed: 0.35, trail: 0.3, friction: 0.05, jitter: 0.03, palette: 'gold', colorBy: 'palette', glow: true, pointerMode: 'attract', radius: 180, force: 0.3,
    partMaterial: 'matte', lightFrom: 'circle', lightRelief: 0.3, lightTint: 'gold', gfxRays: 1, skyMode: 'forest', skyHaze: 0.4 }],
  ['Mercury pool', { ...CLEAN, count: 2400, size: 2.2, render: 'liquid', flow: 0.5, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.1, speed: 0.6, trail: 0, friction: 0.05, jitter: 0.01, palette: 'ice', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 160, force: 0.7,
    partMaterial: 'metal', lightFrom: 'finger', lightRelief: 0.5, lightTint: 'cool', floorAmt: 0.4, skyMode: 'night' }],
  ['Ferro under a lamp', { ...CLEAN, count: 2600, size: 2.4, render: 'ferro', flow: 0.25, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, speed: 0.4, trail: 0, friction: 0.05, jitter: 0.01, palette: 'magma', colorBy: 'palette', glow: false, pointerMode: 'attract', radius: 200, force: 0.6,
    partMaterial: 'gloss', lightFrom: 'circle', lightRelief: 0.3, lightTint: 'warm', aoAmt: 0.4 }],
];
PRESETS.push(...SHOWCASE);

// --- Surfaces: liquids shaded per pixel, caustics, mirrors that reflect the sky, glass that splits light ---
const SURFACES: [string, Partial<Settings>][] = [
  ['Caustic pool', { ...CLEAN, count: 1800, size: 2.4, render: 'liquid', fieldSoft: 0.4, flow: 0.4, flowType: 'curl', flowScale: 0.0018, flowSpeed: 0.08, speed: 0.5, trail: 0, friction: 0.05, jitter: 0.01, palette: 'ocean', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 170, force: 0.7,
    causticsAmt: 0.6 }],
  ['Chrome at dusk', { ...CLEAN, count: 320, size: 4.5, sizeVar: 0.5, render: 'marbles', flow: 0.35, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.1, speed: 0.5, trail: 0, friction: 0.05, jitter: 0.01, palette: 'mono', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 170, force: 0.7,
    partMaterial: 'metal', lightFrom: 'circle', lightRelief: 0.8, skyMode: 'dusk', skyHaze: 0.3, floorAmt: 0.4 }],
  ['Prism glass', { ...CLEAN, count: 220, size: 9, sizeVar: 0.6, render: 'circles', flow: 0.3, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.08, speed: 0.45, trail: 0, friction: 0.05, jitter: 0.01, palette: 'pastel', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 180, force: 0.7,
    partMaterial: 'glass', lightFrom: 'finger', lightRelief: 1, skyMode: 'dawn', skyHaze: 0.3 }],
];
PRESETS.push(...SURFACES);

// --- Materials on surfaces: Light & material shapes the liquids themselves, and smoke takes the light ---
const MATERIAL_SURFACES: [string, Partial<Settings>][] = [
  ['Water glass', { ...CLEAN, count: 2200, size: 2.4, render: 'liquid', fieldSoft: 0.4, flow: 0.4, flowType: 'curl', flowScale: 0.0018, flowSpeed: 0.08, speed: 0.5, trail: 0, friction: 0.05, jitter: 0.01, palette: 'glacier', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 170, force: 0.7,
    partMaterial: 'glass', lightFrom: 'circle', lightRelief: 0.6, causticsAmt: 0.5, skyMode: 'ocean' }],
  ['Chrome ferro', { ...CLEAN, count: 2600, size: 2.4, render: 'ferro', flow: 0.25, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, speed: 0.4, trail: 0, friction: 0.05, jitter: 0.01, palette: 'mono', colorBy: 'palette', glow: false, pointerMode: 'attract', radius: 200, force: 0.6,
    partMaterial: 'metal', lightFrom: 'finger', lightRelief: 0.5, skyMode: 'dusk' }],
  ['Obsidian flow', { ...CLEAN, count: 2400, size: 2.4, render: 'lava', flow: 0.3, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, speed: 0.4, trail: 0, friction: 0.05, jitter: 0.01, palette: 'magma', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 170, force: 0.6,
    partMaterial: 'gloss', lightFrom: 'circle', lightRelief: 0.6, rimAmt: 0.4, rimTint: 'cool' }],
  ['Backlit smoke', { ...CLEAN, count: 2400, size: 2, render: 'smoke', flow: 0.5, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.1, speed: 0.6, trail: 0, friction: 0.04, jitter: 0.02, palette: 'mono', colorBy: 'palette', glow: false, pointerMode: 'vortex', radius: 200, force: 0.5,
    partMaterial: 'matte', lightFrom: 'circle', lightTint: 'warm', aoAmt: 0.4, gfxRays: 0.6, skyMode: 'night' }],
  ['Milk swirl', { ...CLEAN, count: 2600, size: 2.4, render: 'liquid', fieldSoft: 0.5, flow: 0.6, flowType: 'curl', flowScale: 0.0018, flowSpeed: 0.1, speed: 0.6, trail: 0, friction: 0.05, jitter: 0.01, palette: 'sorbet', colorBy: 'palette', glow: false, pointerMode: 'vortex', radius: 190, force: 0.6,
    partMaterial: 'pearl', lightFrom: 'topleft', lightRelief: 0.5, aoAmt: 0.5 }],
];
PRESETS.push(...MATERIAL_SURFACES);
// The field styles drawn sharp on the GPU, the finger in the water, real
// depth of field and highlights that burn past white.
const GPU_FIELDS: [string, Partial<Settings>][] = [
  ['Touch pool', { ...CLEAN, count: 2000, size: 2.4, render: 'liquid', fieldSoft: 0.3, flow: 0.3, flowType: 'curl', flowScale: 0.0018, flowSpeed: 0.06, speed: 0.4, trail: 0, friction: 0.05, jitter: 0.01, palette: 'ocean', colorBy: 'palette', glow: false, pointerMode: 'vortex', radius: 120, force: 0.2,
    partMaterial: 'glass', lightFrom: 'topleft', lightRelief: 0.7, causticsAmt: 0.6, skyMode: 'ocean' }],
  ['Parting smoke', { ...CLEAN, count: 2600, size: 2, render: 'smoke', flow: 0.5, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.1, speed: 0.6, trail: 0, friction: 0.04, jitter: 0.02, palette: 'aurora', colorBy: 'palette', glow: false, pointerMode: 'vortex', radius: 160, force: 0.3,
    partMaterial: 'velvet', lightFrom: 'circle', lightTint: 'cool', rimAmt: 0.5, rimTint: 'warm', gfxRays: 0.4, skyMode: 'night' }],
  ['Topo lines', { ...CLEAN, count: 2400, size: 2.4, render: 'contours', flow: 0.35, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, speed: 0.5, trail: 0, friction: 0.05, jitter: 0.01, palette: 'blueprint', colorBy: 'palette', glow: false, pointerMode: 'attract', radius: 180, force: 0.5 }],
  ['Island maker', { ...CLEAN, count: 450, size: 2.4, render: 'terrain', flow: 0.2, flowType: 'curl', flowScale: 0.0015, flowSpeed: 0.04, speed: 0.3, trail: 0, friction: 0.05, jitter: 0.01, palette: 'forest', colorBy: 'palette', glow: false, pointerMode: 'attract', radius: 200, force: 0.6 }],
  ['Cathedral glass', { ...CLEAN, count: 260, size: 2, render: 'stained', flow: 0.15, flowType: 'curl', flowScale: 0.0015, flowSpeed: 0.04, speed: 0.25, trail: 0, friction: 0.05, jitter: 0.01, palette: 'rainbow', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 160, force: 0.5, gfxBloom: 0.5, gfxSpread: 0.5 }],
  ['Living coral', { ...CLEAN, count: 2200, size: 2.2, render: 'turing', flow: 0.3, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.05, speed: 0.4, trail: 0, friction: 0.05, jitter: 0.01, palette: 'candy', colorBy: 'palette', glow: false, pointerMode: 'attract', radius: 180, force: 0.5 }],
  ['Deep field', { ...CLEAN, count: 1600, size: 2.2, sizeVar: 0.5, render: 'glow', flow: 0.2, flowScale: 0.002, flowSpeed: 0.06, speed: 0.4, trail: 0, friction: 0.04, jitter: 0.02, palette: 'cosmic', colorBy: 'depth', glow: true, depth: 1, depthParallax: 0.6, depthSoft: 0.9, depthFocus: 0.6, depthOrbit: 0.25, gfxBloom: 0.9, gfxSpread: 0.6, pointerMode: 'repel', radius: 160, force: 0.4 }],
];
PRESETS.push(...GPU_FIELDS);

// Fractals: one scene for each fractal feature (fractals.ts).
const FRAC: Partial<Settings> = { ...CLEAN, shapeSpin: 0, shapeSize: 0.85, fracDepth: 3, fracZoom: 0, fracSplit: 'off', juliaShape: 0.47, juliaBass: 0.5, entranceTime: 2.5, flowOctaves: 4, gfxLens: 'off' };
const FRACTALS: [string, Partial<Settings>][] = [
  ['Growing snowflake', { ...FRAC, count: 6000, size: 1.2, render: 'glow', shape: 'geo', shapeGeo: 'koch', fracDepth: 4, shapeSpin: 0.05, flow: 0.05, trail: 0.7, friction: 0.06, jitter: 0, palette: 'ice', colorBy: 'radial', glow: true,
    anim: anim({ fracDepth: { m: 'wave', s: 'ramp', b: 4, d: 0.5 } }) }],
  ['Dragon fold', { ...FRAC, count: 6000, size: 1.1, render: 'glow', shape: 'geo', shapeGeo: 'dragon', fracDepth: 4, shapeSpin: 0.08, flow: 0, trail: 0.5, friction: 0.06, jitter: 0, palette: 'ember', colorBy: 'cycle', glow: true }],
  ['Hilbert maze', { ...FRAC, count: 5000, size: 1.3, render: 'streaks', shape: 'geo', shapeGeo: 'hilbert', fracDepth: 4, flow: 0, trail: 0.85, friction: 0.05, jitter: 0, palette: 'toxic', colorBy: 'horizontal', glow: true }],
  ['Fern dive', { ...FRAC, count: 9000, size: 1, render: 'dots', shape: 'geo', shapeGeo: 'fern', fracZoom: 0.5, flow: 0, trail: 0.6, friction: 0.07, jitter: 0, palette: 'forest', colorBy: 'vertical', glow: true }],
  ['Fractal tree', { ...FRAC, count: 3500, size: 1.4, render: 'dots', shape: 'geo', shapeGeo: 'ftree', fracDepth: 4, flow: 0, trail: 0.5, friction: 0.05, jitter: 0.01, palette: 'sunset', colorBy: 'vertical', glow: true }],
  ['Carpet dive', { ...FRAC, count: 8000, size: 1.1, render: 'dots', shape: 'geo', shapeGeo: 'carpet', fracDepth: 3, fracZoom: 0.4, flow: 0, trail: 0.7, friction: 0.06, jitter: 0, palette: 'gold', colorBy: 'radial', glow: true }],
  ['Julia bass', { ...FRAC, count: 8000, size: 1.1, render: 'glow', shape: 'geo', shapeGeo: 'julia', juliaShape: 0.47, juliaBass: 0.8, shapeSpin: 0.1, flow: 0, trail: 0.75, friction: 0.06, jitter: 0, palette: 'vapor', colorBy: 'radial', glow: true }],
  ['Split triangle', { ...FRAC, count: 6000, size: 1.2, render: 'sparkles', shape: 'geo', shapeGeo: 'sierpinski', fracDepth: 3, fracSplit: '4bars', flow: 0, trail: 0.6, friction: 0.06, jitter: 0, palette: 'neon', colorBy: 'cycle', glow: true }],
  ['Through the triangle', { ...FRAC, count: 9000, size: 1.6, render: 'streaks', obstacles: 'fractal', obsFractal: 'f-sierpinski', obsSize: 0.85, obsForce: 1.4, obsShow: true, obsStyle: 'outline', obsColour: 'palette', obsAlpha: 0.6, flow: 0.3, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, wind: 0.45, windDir: 90, trail: 0.88, friction: 0.04, jitter: 0.01, palette: 'ocean', colorBy: 'speed', glow: true }],
  ['Turbulence', { ...FRAC, count: 10000, size: 1.6, render: 'streaks', flow: 1.2, flowType: 'fractal', flowOctaves: 5, flowScale: 0.003, flowSpeed: 0.25, trail: 0.92, friction: 0.05, jitter: 0.01, palette: 'aurora', colorBy: 'direction', glow: true }],
  ['Triangle of mirrors', { ...FRAC, count: 5000, size: 1.4, render: 'glow', shape: 'geo', shapeGeo: 'rose', shapeSpin: 0.2, flow: 0.1, trail: 0.6, friction: 0.05, jitter: 0.01, palette: 'candy', colorBy: 'cycle', glow: true, gfxLens: 'fractal', gfxShock: 0.6 }],
  ['Maze walk', { ...FRAC, count: 6000, size: 1.3, render: 'glow', shape: 'text', shapeText: 'FRACTAL', entrance: 'hilbert', entranceTime: 5, flow: 0, trail: 0.5, friction: 0.05, jitter: 0, palette: 'cyber', colorBy: 'horizontal', glow: true }],
];
PRESETS.push(...FRACTALS);

// --- Big crowds: scenes the GPU makes possible ---------------------------------
// Tens or hundreds of thousands of particles that stay on the GPU, particle
// life, water, pitches, lit spheres at scale and a fluid the crowd pushes.
// Particle life's rules as a 6 × 6 table (row: the one pulled, column: whom it looks at).
const rules = (f: (a: number, b: number) => number) => Array.from({ length: 36 }, (_, k) => Math.round(f(Math.floor(k / 6), k % 6) * 100) / 100).join(',');
const CELLS3 = [[0.8, -0.3, 0.5], [0.5, 0.6, -0.4], [-0.4, 0.6, 0.7]];
export const CROWDS: [string, Partial<Settings>][] = [
  ['Primordial soup', { count: 40000, size: 1.2, render: 'glow', plife: 0.8, plifeKinds: 5, plifeReach: 36, plifeRules: rules((a, b) => (a === b ? 0.5 : Math.sin(a * 2.1 + b * 3.7) * 0.8)), flow: 0, jitter: 0, renew: 0, friction: 0.08, trail: 0.5, palette: 'neon', colorBy: 'kind', glow: true, pointerMode: 'repel', radius: 120, force: 0.8, click: 'shockwave' }],
  ['Cell colonies', { count: 12000, size: 1.8, render: 'circles', plife: 1, plifeKinds: 3, plifeReach: 70, plifeRules: rules((a, b) => (a < 3 && b < 3 ? CELLS3[a][b] : 0)), flow: 0, jitter: 0, renew: 0, friction: 0.1, trail: 0.3, palette: 'candy', colorBy: 'kind', glow: true, pointerMode: 'attract', radius: 160, force: 0.5, click: 'shockwave' }],
  ['Chasers', { count: 30000, size: 1.1, render: 'sparkles', plife: 0.9, plifeKinds: 6, plifeReach: 45, plifeRules: rules((a, b) => (a === b ? 0.3 : b === (a + 1) % 6 ? 0.7 : b === (a + 5) % 6 ? -0.6 : 0)), flow: 0, jitter: 0, renew: 0, friction: 0.06, trail: 0.75, palette: 'sunset', colorBy: 'kind', glow: true, pointerMode: 'vortex', radius: 180, force: 0.7, click: 'gather' }],
  ['Water tank', { count: 15000, size: 1.6, render: 'liquid', water: 0.8, waterSize: 5, waterThick: 0.4, gravity: 0.6, hitWalls: 'box', hitDo: 'slide', flow: 0, jitter: 0, renew: 0, friction: 0.01, trail: 0, palette: 'ocean', colorBy: 'vertical', glow: true, pointerMode: 'repel', radius: 110, force: 2, click: 'shockwave' }],
  ['Bead pool', { count: 9000, size: 2.6, render: 'marbles', partMaterial: 'pearl', water: 0.7, waterSize: 6, waterThick: 0.6, gravity: 0.6, hitWalls: 'box', hitDo: 'slide', flow: 0, jitter: 0, renew: 0, friction: 0.01, trail: 0, palette: 'pastel', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 120, force: 2, click: 'shockwave' }],
  ['Living spectrum', { count: 60000, size: 0.9, render: 'dots', pitch: 1, pitchMap: 'across', pitchMove: 'jump', gravity: 0.6, hitWalls: 'floor', hitDo: 'bounce', hitBounce: 0.3, hitFloor: 0.96, flow: 0, jitter: 0.01, renew: 0, friction: 0.01, trail: 0.6, palette: 'neon', colorBy: 'pitch', glow: true, pointerMode: 'repel', radius: 120, force: 1, click: 'shockwave',
    // The pitches alone move it: no pulses, waves, drops or bursts from the centre to scramble the columns.
    audioKick: 'none', audioSnare: 'none', audioHats: 'none', audioDrop: 0, audioCrash: 0, audioSpeed: 0, audioFlow: 0 }],
  ['Sound bloom', { count: 80000, size: 1, render: 'glow', pitch: 0.8, pitchMap: 'rings', pitchMove: 'burst', shape: 'geo', shapeGeo: 'circle', shapeSize: 0.7, homeStrength: 0.4, flow: 0.05, jitter: 0, renew: 0, friction: 0.06, trail: 0.7, palette: 'aurora', colorBy: 'pitch', glow: true, pointerMode: 'repel', radius: 140, force: 0.8, click: 'shockwave' }],
  ['Shimmer', { count: 120000, size: 0.8, render: 'sparkles', pitch: 0.7, pitchMap: 'mixed', pitchMove: 'shiver', flow: 0.5, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.1, jitter: 0, friction: 0.05, trail: 0.5, palette: 'gold', colorBy: 'pitch', glow: true, pointerMode: 'vortex', radius: 200, force: 0.6, click: 'gather' }],
  ['Half a million', { count: 500000, size: 0.5, render: 'dots', flow: 1, flowType: 'curl', flowScale: 0.0025, flowSpeed: 0.12, jitter: 0, friction: 0.05, trail: 0.85, palette: 'aurora', colorBy: 'direction', glow: true, pointerMode: 'vortex', radius: 220, force: 0.8, click: 'shockwave' }],
  ['Dust galaxy', { count: 400000, size: 0.6, render: 'sparkles', flow: 0.9, flowType: 'vortex', flowScale: 0.003, flowSpeed: 0.1, jitter: 0, friction: 0.03, trail: 0.8, palette: 'cosmic', colorBy: 'radial', glow: true, pointerMode: 'attract', radius: 260, force: 0.6, click: 'gather' }],
  ['Fine print', { count: 200000, size: 0.6, render: 'dots', shape: 'text', shapeText: 'GPU', shapeSize: 0.9, homeStrength: 0.6, flow: 0.15, flowScale: 0.004, flowSpeed: 0.2, jitter: 0, friction: 0.05, trail: 0.5, palette: 'ice', colorBy: 'horizontal', glow: true, pointerMode: 'repel', radius: 120, force: 1.2, click: 'shockwave' }],
  ['Ball pit', { count: 60000, size: 2.4, render: 'marbles', partMaterial: 'mix', gravity: 0.5, hitWalls: 'box', hitDo: 'bounce', hitBounce: 0.4, space: 0.6, spaceDist: 5, flow: 0, jitter: 0, renew: 0, friction: 0.01, trail: 0, palette: 'risograph', colorBy: 'palette', glow: false, pointerMode: 'repel', radius: 140, force: 2, click: 'shockwave' }],
  ['Push the tide', { count: 150000, size: 0.7, render: 'dots', flow: 1.2, flowType: 'fluid', fluidPush: 0.8, flowScale: 0.003, flowSpeed: 0.2, jitter: 0, friction: 0.04, trail: 0.9, palette: 'ocean', colorBy: 'direction', glow: true, pointerMode: 'repel', radius: 120, force: 1.5, click: 'shockwave' }],
  ['Sand painting', { count: 300000, size: 0.6, render: 'ink', flow: 1, flowType: 'fluid', fluidPush: 0.5, flowScale: 0.003, flowSpeed: 0.1, gravity: 0.15, jitter: 0, friction: 0.05, trail: 0.95, palette: 'desert', colorBy: 'horizontal', glow: true, pointerMode: 'none', click: 'none' }],
];
PRESETS.push(...CROWDS);

// --- Generative: the engine's own systems growing a picture ---------------------
// Strange attractors (attractors.ts), slime mould, reaction-diffusion and Lenia,
// ink and heat in the fluid, and shadows inside the crowd.
const ATTR: Partial<Settings> = { ...CLEAN, shape: 'solid', shapeSize: 0.75, homeStrength: 0.7, entrance: 'formed', flow: 0, jitter: 0, friction: 0.08, pointerMode: 'repel', radius: 120, force: 0.5 };
const GROW: Partial<Settings> = { ...CLEAN, flow: 0, jitter: 0, friction: 0.04, trail: 0, pointerMode: 'attract', radius: 160, force: 0.4, click: 'none' };
const FLUID: Partial<Settings> = { ...CLEAN, flow: 1, flowType: 'fluid', flowScale: 0.003, flowSpeed: 0.15, jitter: 0, friction: 0.04, trail: 0.6, pointerMode: 'none', click: 'none', fluidPush: 0.3 };
export const GENERATIVE: [string, Partial<Settings>][] = [
  ['Lorenz butterfly', { ...ATTR, shapeSolid: 'lorenz', shapeSize: 0.95, count: 40000, size: 0.8, render: 'dots', attrFlow: 0.4, shapeSpin: 0.12, trail: 0.7, palette: 'aurora', colorBy: 'depth' }],
  ['Aizawa apple', { ...ATTR, shapeSolid: 'aizawa', count: 30000, size: 1.4, render: 'dots', attrFlow: 0.3, shapeSpin: 0.1, trail: 0, palette: 'ember', colorBy: 'depth', shadow3d: 0.8, shadowSoft: 0.5, lightFrom: 'topleft' }],
  ['Thomas knot', { ...ATTR, shapeSolid: 'thomas', count: 50000, size: 0.9, render: 'streaks', attrFlow: 0.6, shapeSpin: 0.08, trail: 0.5, palette: 'cyber', colorBy: 'direction' }],
  ['Halvorsen bloom', { ...ATTR, shapeSolid: 'halvorsen', count: 40000, size: 1, render: 'dots', attrFlow: 0.35, shapeSpin: 0.1, trail: 0.4, palette: 'ocean', colorBy: 'depth', shadow3d: 0.6, shadowSoft: 0.6 }],
  ['Rössler band', { ...ATTR, shapeSolid: 'rossler', count: 30000, size: 0.9, render: 'dots', attrFlow: 0.5, shapeSpin: 0.15, shapeTilt: 30, trail: 0.75, palette: 'synthwave', colorBy: 'depth' }],
  ['Dadras wings', { ...ATTR, shapeSolid: 'dadras', count: 40000, size: 0.8, render: 'dots', attrFlow: 0.45, shapeSpin: 0.1, trail: 0.6, palette: 'gold', colorBy: 'depth' }],
  ['Nosé–Hoover torus', { ...ATTR, shapeSolid: 'nose', count: 40000, size: 1, render: 'dots', attrFlow: 0.4, shapeSpin: 0.12, trail: 0.5, palette: 'twilight', colorBy: 'speed', shadow3d: 0.7 }],
  ['Sprott loop', { ...ATTR, shapeSolid: 'sprott', count: 30000, size: 1.2, render: 'glow', attrFlow: 0.5, shapeSpin: 0.1, trail: 0.7, palette: 'laser', colorBy: 'depth' }],
  ['Slime network', { ...GROW, count: 60000, size: 1, render: 'slime', slimeAngle: 25, slimeReach: 20, slimeTurn: 0.3, speed: 0.9, palette: 'toxic', colorBy: 'palette' }],
  ['Slime lace', { ...GROW, count: 80000, size: 0.8, render: 'slime', slimeAngle: 60, slimeReach: 6, slimeTurn: 0.6, speed: 0.8, palette: 'ice', colorBy: 'palette' }],
  ['Rival moulds', { ...GROW, count: 60000, size: 1, render: 'rivals', slimeAngle: 35, slimeReach: 14, slimeTurn: 0.4, speed: 0.9, palette: 'redcyan', colorBy: 'palette' }],
  ['Turing spots', { ...GROW, count: 2400, size: 2.2, render: 'turing', rdPattern: 'spots', rdSpeed: 1.5, flow: 0.3, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.05, speed: 0.4, palette: 'peach', colorBy: 'palette' }],
  ['Turing maze', { ...GROW, count: 2400, size: 2.2, render: 'turing', rdPattern: 'maze', rdSpeed: 2, flow: 0.3, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.05, speed: 0.4, palette: 'blueprint', colorBy: 'palette' }],
  ['Dividing cells', { ...GROW, count: 2000, size: 2.2, render: 'turing', rdPattern: 'mitosis', rdSpeed: 2, rdRenew: 0.5, flow: 0.2, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.05, speed: 0.4, palette: 'jungle', colorBy: 'palette' }],
  ['Ink drop', { ...FLUID, count: 3000, size: 0.8, render: 'dots', emitter: 'point', emitMode: 'steady', emitRate: 0.5, emitX: 0.5, emitY: 0.35, emitOut: true, launchSpeed: 2, launchSpread: 360, lifespan: 6, lifeFade: 'out', fluidInk: 0.9, fluidInkFade: 0.75, palette: 'paper', colorBy: 'age' }],
  ['Candle flame', { ...FLUID, count: 6000, size: 0.9, render: 'glow', emitter: 'point', emitMode: 'steady', emitRate: 0.8, emitX: 0.5, emitY: 0.8, emitOut: false, launchSpeed: 1.5, launchDir: 270, launchSpread: 30, lifespan: 2.5, lifeFade: 'out', fluidInk: 0.7, fluidInkFade: 0.2, fluidRise: 0.8, gravity: -0.4, palette: 'ember', colorBy: 'age' }],
  ['Smoke column', { ...FLUID, count: 5000, size: 0.8, render: 'dots', emitter: 'line', emitMode: 'steady', emitRate: 0.6, emitX: 0.5, emitY: 0.95, emitSize: 80, emitOut: false, launchSpeed: 1.5, launchDir: 270, launchSpread: 15, lifespan: 6, lifeFade: 'out', fluidInk: 0.6, fluidInkFade: 0.6, fluidRise: 0.5, palette: 'mono', colorBy: 'age' }],
  ['Shaded ring', { ...CLEAN, count: 50000, size: 1.5, render: 'dots', flow: 0.25, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, jitter: 0, friction: 0.06, trail: 0, shape: 'solid', shapeSolid: 'torus', shapeSize: 0.7, homeStrength: 0.5, shapeSpin: 0.12, shapeTilt: 20, palette: 'sunset', colorBy: 'palette', shadow3d: 1, shadowSoft: 0.5, lightFrom: 'circle' }],
];
PRESETS.push(...GENERATIVE);

// --- Ink & smoke: the fluid carries a dye of the palette's colours ----------------
// Each one shows another way to build with it: what pours the dye in (a
// point, a line, a ring, bursts), what moves the fluid (the particles' push,
// wells, wind, gravity, rising heat) and how long the dye lasts.
export const INKS: [string, Partial<Settings>][] = [
  ['Incense', { ...FLUID, count: 1500, size: 0.6, render: 'dots', emitter: 'point', emitMode: 'steady', emitRate: 0.25, emitX: 0.5, emitY: 0.85, emitOut: false, launchSpeed: 0.6, launchDir: 270, launchSpread: 10, lifespan: 9, lifeFade: 'out', fluidInk: 0.5, fluidInkFade: 0.95, fluidRise: 0.35, fluidPush: 0.2, trail: 0.3, palette: 'mono', colorBy: 'age' }],
  ['Whirlpool dye', { ...FLUID, count: 6000, size: 0.8, render: 'dots', emitter: 'ring', emitMode: 'steady', emitRate: 0.6, emitX: 0.5, emitY: 0.5, emitSize: 320, emitOut: false, launchSpeed: 0.8, launchSpread: 20, lifespan: 8, lifeFade: 'out', wells: '0.5,0.5,vortex', wellForce: 1.2, wellRange: 420, showWells: false, fluidInk: 0.85, fluidInkFade: 0.85, fluidPush: 0.9, palette: 'deepsea', colorBy: 'radial' }],
  ['Ink curtain', { ...FLUID, count: 3000, size: 0.8, render: 'dots', emitter: 'line', emitMode: 'steady', emitRate: 0.2, emitX: 0.5, emitY: 0.03, emitSize: 900, emitOut: false, launchSpeed: 2, launchDir: 90, launchSpread: 6, lifespan: 6, lifeFade: 'out', gravity: 0.5, edges: 'bounce', fluidInk: 0.6, fluidInkFade: 0.85, fluidPush: 0.6, palette: 'sepia', colorBy: 'age' }],
  ['Eruption', { ...FLUID, count: 6000, size: 1, render: 'embers', emitter: 'point', emitMode: 'burst', burstEvery: 2.2, burstSize: 0.3, emitX: 0.5, emitY: 0.9, emitOut: false, launchSpeed: 5, launchDir: 270, launchSpread: 40, lifespan: 4, lifeFade: 'out', gravity: 0.45, fluidInk: 0.8, fluidInkFade: 0.55, fluidRise: 0.7, fluidPush: 0.6, palette: 'magma', colorBy: 'age' }],
  ['Crosswind chimney', { ...FLUID, count: 4000, size: 0.7, render: 'dots', emitter: 'line', emitMode: 'steady', emitRate: 0.5, emitX: 0.22, emitY: 0.92, emitSize: 40, emitOut: false, launchSpeed: 1.4, launchDir: 270, launchSpread: 12, lifespan: 7, lifeFade: 'out', wind: 0.45, windDir: 0, fluidInk: 0.6, fluidInkFade: 0.7, fluidRise: 0.45, fluidPush: 0.6, palette: 'noir', colorBy: 'age' }],
  ['Nebula nursery', { ...FLUID, count: 5000, size: 1.1, render: 'glow', emitter: 'circle', emitMode: 'steady', emitRate: 0.4, emitX: 0.5, emitY: 0.5, emitSize: 160, emitOut: true, launchSpeed: 0.7, launchSpread: 360, lifespan: 9, lifeFade: 'swell', wells: '0.5,0.5,vortex;0.3,0.35,attract;0.7,0.65,attract', wellForce: 0.6, wellRange: 320, showWells: false, fluidInk: 0.7, fluidInkFade: 0.9, fluidPush: 0.8, palette: 'cosmic', colorBy: 'age' }],
  ['Pulse bloom', { ...FLUID, count: 5000, size: 0.8, render: 'sparkles', emitter: 'point', emitMode: 'burst', burstEvery: 1.4, burstSize: 0.25, emitX: 0.5, emitY: 0.5, emitOut: true, launchSpeed: 4, launchSpread: 360, lifespan: 3, lifeFade: 'out', fluidInk: 0.9, fluidInkFade: 0.6, fluidPush: 0.8, palette: 'neon', colorBy: 'age' }],
  ['Implosion', { ...FLUID, count: 6000, size: 0.8, render: 'dots', emitter: 'ring', emitMode: 'burst', burstEvery: 3, burstSize: 0.35, emitX: 0.5, emitY: 0.5, emitSize: 380, emitOut: false, launchSpeed: 3.5, launchSpread: 0, lifespan: 4, lifeFade: 'out', fluidInk: 0.85, fluidInkFade: 0.7, fluidRise: 0.2, fluidPush: 0.9, palette: 'sunset', colorBy: 'age' }],
  // Stir: your pointer stirs the water (Motion › Flow › Stir and Stir size).
  ['Coffee swirl', { ...FLUID, count: 3000, size: 0.7, render: 'dots', emitter: 'point', emitMode: 'steady', emitRate: 0.15, emitX: 0.5, emitY: 0.5, emitOut: true, launchSpeed: 0.8, launchSpread: 360, lifespan: 7, lifeFade: 'out', flowSpeed: 0.05, fluidInk: 0.5, fluidInkFade: 0.75, fluidPush: 0.2, fluidStir: 2.5, fluidStirSize: 140, palette: 'desert', colorBy: 'age' }],
  ['Smoke brush', { ...FLUID, count: 5000, size: 0.8, render: 'glow', emitter: 'pointer', emitMode: 'steady', emitRate: 0.25, emitOut: true, launchSpeed: 0.6, launchSpread: 360, lifespan: 4, lifeFade: 'out', flowSpeed: 0.05, fluidInk: 0.5, fluidInkFade: 0.5, fluidRise: 0.3, fluidPush: 0.3, fluidStir: 2, fluidStirSize: 60, palette: 'neon', colorBy: 'age' }],
];
PRESETS.push(...INKS);

// Characters: you, styled, in a world made of particles. Each pairs a
// character look with an environment that suits it.
const ch = (style: Settings['obsYouStyle'], head: Settings['obsYouHeadShape'], fx: Settings['obsFigureFx'], more: Partial<Settings> = {}): Partial<Settings> => ({
  character: true, obstacles: 'none', obsYouKind: 'you', obsYouLayers: head === 'face' ? 'body,face' : 'body,head,face', obsYouStyle: style, obsYouFaceStyle: 'same', obsYouBodyStyle: 'same',
  obsYouHeadShape: head, obsYouHead: 'match', obsFigureFx: fx, obsYouTint: 0, obsColour: 'contrast', obsShow: true, obsForce: 1.4, camRate: 10, pointerMode: 'none', click: 'none', ...more,
});
// Each Character scene plays its own sound: a Sound preset, with a touch on top.
const snd = (name: string, more: Partial<Settings> = {}): Partial<Settings> => ({ sndVol: 0.6, ...(SOUND_PRESETS.find(([n]) => n === name)?.[1] ?? {}), ...more });
export const CHARACTERS: [string, Partial<Settings>][] = [
  // A gold-seamed king rising out of a lava lake, ash and sparks drifting up.
  ['Molten crown', { ...ch('kintsugi', 'crown', 'emit', { obsYouBodyShape: 'broad' }), count: 2600, size: 2.6, render: 'lava', flow: 0.35, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.07, speed: 0.45, gravity: -0.1, trail: 0, friction: 0.05, jitter: 0.01, palette: 'magma', colorBy: 'palette', glow: false,
    gfxBloom: 0.45, gfxSpread: 0.6, gfxRays: 0.35, gfxTint: 'amber', gfxHaze: 0.3, gfxGrain: 0.15, gfxVignette: 0.55, ...snd('Half-time dub', { sndTimbre: 'darkpiano' }) }],
  // A thundergod under a storm cloud: slanting rain, lightning across the screen.
  ['Storm bringer', { ...ch('god', 'storm', 'lightning', { obsYouBodyShape: 'broad' }), count: 9000, size: 1.1, render: 'rain', gravity: 1.2, wind: 0.5, windDir: 0, flow: 0.3, flowType: 'curl', flowScale: 0.004, flowSpeed: 0.5, speed: 2, trail: 0.6, friction: 0.02, jitter: 0.02, palette: 'ice', colorBy: 'speed', glow: true,
    gfxFlare: 0.5, gfxSplit: 0.25, gfxKick: 0.9, gfxGrade: 'ocean', gfxGradeAmt: 0.4, gfxVignette: 0.6, ...snd('Drum and bass') }],
  // Deep sea: you glow like a jellyfish over shifting caustic light on the sea floor.
  ['Abyss', { ...ch('biolum', 'jelly', 'breath', { obsYouBodyShape: 'ghost' }), count: 1800, size: 2.4, render: 'caustics', flow: 0.4, flowType: 'curl', flowScale: 0.0018, flowSpeed: 0.08, speed: 0.5, trail: 0, friction: 0.05, jitter: 0.01, palette: 'deepsea', colorBy: 'palette', glow: false,
    gfxLens: 'liquid', gfxShock: 0.6, gfxGrade: 'ocean', gfxGradeAmt: 0.5, gfxHaze: 0.4, gfxVignette: 0.7, ...snd('Fog machine', { sndTimbre: 'bubble' }) }],
  // Neon tunnel: neon light spiralling away behind a horned oni, on an old CRT.
  ['Neon oni', { ...ch('oni', 'horns', 'echoes', { obsYouBodyShape: 'broad' }), count: 3000, size: 1.5, render: 'neon', flow: 0.9, flowType: 'spiral', flowScale: 0.003, flowSpeed: 0.3, speed: 1.4, trail: 0.7, friction: 0.03, jitter: 0.02, palette: 'synthwave', colorBy: 'radial', glow: true,
    gfxSurface: 'crt', gfxCell: 6, gfxSurfMix: 0.5, gfxBloom: 0.7, gfxSplit: 0.4, ...snd('Phonk') }],
  // A TV head lost between channels: glyph rain, VHS tracking and glitches.
  ['Ghost signal', { ...ch('holo', 'tv', 'echoes', { obsYouBodyShape: 'blocky' }), count: 1600, size: 2.4, render: 'glyphs', glyphSet: 'katakana', glyphPick: 'random', glyphChange: 'flicker', glyphRate: 0.02, glyphFont: 'mono', glyphScale: 1, glyphRotate: 'none', gravity: 1, flow: 0, trail: 0.88, friction: 0.03, jitter: 0, speed: 1, palette: 'toxic', colorBy: 'speed', glow: true,
    gfxSurface: 'vhs', gfxGlitch: 0.45, gfxGlitchOn: 'random', gfxBloom: 0.5, gfxGrain: 0.35, ...snd('Chiptune', { sndLofi: 0.5, sndLofiMode: 'radio' }) }],
  // A sumi-e spirit: marbled ink pooling round you on rough paper.
  ['Ink spirit', { ...ch('ink', 'smoke', 'ink', { obsYouBodyShape: 'ghost' }), count: 2400, size: 2.4, render: 'marbling', flow: 0.5, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, speed: 0.4, trail: 0, friction: 0.05, jitter: 0.01, palette: 'sepia', colorBy: 'palette', glow: false,
    gfxSurface: 'paper', gfxCell: 8, gfxSurfMix: 0.7, gfxVignette: 0.5, gfxGrain: 0.25, ...snd('Koto temple') }],
  // A glass saint in a cathedral: stained light, god rays through the window.
  ['Glass saint', { ...ch('glass', 'halo', 'moons', { obsYouBodyShape: 'cloak' }), count: 260, size: 2, render: 'stained', flow: 0.15, flowType: 'curl', flowScale: 0.0015, flowSpeed: 0.04, speed: 0.25, trail: 0, friction: 0.05, jitter: 0.01, palette: 'rainbow', colorBy: 'palette', glow: false,
    gfxRays: 0.8, gfxBloom: 0.6, gfxSpread: 0.6, gfxTint: 'gold', gfxVignette: 0.6, ...snd('Cathedral') }],
  // Day of the dead: a kaleidoscope of marigold petals blooming round you.
  ['Marigold night', { ...ch('calavera', 'flowers', 'heart'), count: 2200, size: 2, render: 'petals', flow: 0.25, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, gravity: 0.1, trail: 0.5, friction: 0.04, jitter: 0.03, palette: 'sunset', colorBy: 'radial', glow: true,
    gfxLens: 'kaleido', gfxSlices: 8, gfxLensMix: 0.6, gfxBloom: 0.5, gfxVignette: 0.5, ...snd('Marimba party', { sndTimbre: 'guitar' }) }],
  // A masked ball in a hall of mirrors: heart-shaped bokeh, reflected and spinning.
  ['Masked ball', { ...ch('masquerade', 'face', 'twin'), obsYouLayers: 'face', count: 400, size: 3.4, sizeVar: 0.6, render: 'bokeh', bokehShape: 'heart', depth: 1, depthParallax: 0.5, depthSoft: 0.7, depthFocus: 0.5, flow: 0.2, flowScale: 0.002, flowSpeed: 0.08, trail: 0, friction: 0.04, jitter: 0.02, palette: 'club', colorBy: 'depth', glow: true,
    gfxBloom: 0.6, gfxRays: 0.3, gfxVignette: 0.6, ...snd('Jazz club') }],
  // An ice queen: frost spreading across the screen, crowned in ice spikes.
  ['Ice sovereign', { ...ch('xray', 'icespikes', 'breath', { obsYouBodyShape: 'cloak' }), count: 2400, size: 2.2, render: 'frost', flow: 0.25, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.05, speed: 0.4, trail: 0, friction: 0.05, jitter: 0.01, palette: 'glacier', colorBy: 'palette', glow: false,
    gfxBloom: 0.25, gfxTint: 'ice', gfxGrade: 'ocean', gfxGradeAmt: 0.3, gfxVignette: 0.5, ...snd('Northern lights') }],
  // A predator's view: a swarm hunting you, seen through a heat camera.
  ['Heat seeker', { ...ch('thermal', 'antennae', 'swarm', { obsYouBodyShape: 'slim' }), count: 1800, size: 2, render: 'arrows', flock: 1, flockAlign: 1.2, flockCohesion: 1, flockSep: 0.8, flockRange: 45, flow: 0.15, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.2, trail: 0.55, friction: 0.01, jitter: 0.06, palette: 'infra', colorBy: 'direction', glow: true,
    gfxSurface: 'thermal', gfxSurfMix: 0.6, gfxBlur: 'zoom', gfxBlurAmt: 0.3, gfxGrain: 0.25, ...snd('Acid techno') }],
  // A ghost in the machine: a wire-caged skull in a field of magnetic lines, on an LED wall.
  ['Wireframe ghost', { ...ch('mesh', 'cage', 'magnet', { obsYouBodyShape: 'slim' }), obsYouFaceStyle: 'wireskull', count: 2400, size: 2.4, render: 'fieldlines', flow: 0.35, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, speed: 0.5, trail: 0, friction: 0.05, jitter: 0.01, palette: 'blueprint', colorBy: 'palette', glow: false,
    gfxSurface: 'led', gfxCell: 7, gfxSurfMix: 0.45, gfxBloom: 0.6, ...snd('Minimal') }],
  // A desert nomad walking through a sandstorm of a hundred thousand grains.
  ['Desert nomad', { ...ch('wood', 'scarf', 'sand', { obsYouBodyShape: 'cloak' }), count: 100000, size: 0.7, render: 'ink', flow: 1, flowType: 'fluid', fluidPush: 0.5, flowScale: 0.003, flowSpeed: 0.12, wind: 0.6, windDir: 0, gravity: 0.1, jitter: 0, friction: 0.05, trail: 0.9, palette: 'desert', colorBy: 'horizontal', glow: true,
    gfxHaze: 0.5, gfxGrade: 'sunset', gfxGradeAmt: 0.5, gfxGrain: 0.3, gfxVignette: 0.5, ...snd('Flute forest', { sndTimbre: 'duduk', sndScale: 'minor', sndKit: 'hand', sndDrums: 0.35 }) }],
  // A monk at the edge of an eclipse, a galaxy of dust spiralling into it.
  ['Cosmic monk', { ...ch('monk', 'eclipse', 'portal', { obsYouBodyShape: 'cloak' }), count: 120000, size: 0.6, render: 'sparkles', flow: 0.9, flowType: 'vortex', flowScale: 0.003, flowSpeed: 0.1, jitter: 0, friction: 0.03, trail: 0.8, palette: 'cosmic', colorBy: 'radial', glow: true,
    gfxFeedback: 'spiral', gfxLength: 0.8, gfxBloom: 0.8, gfxSpread: 0.7, gfxVignette: 0.6, ...snd('Deep space') }],
  // A marble statue waking in a museum hall: dust hanging in shafts of light.
  ['Living statue', { ...ch('marble', 'laurel', 'wake'), count: 1400, size: 1.4, render: 'sparkles', flow: 0.12, flowType: 'curl', flowScale: 0.0015, flowSpeed: 0.03, speed: 0.2, trail: 0, friction: 0.06, jitter: 0.01, palette: 'gold', colorBy: 'palette', glow: true,
    gfxRays: 0.4, gfxBloom: 0.12, gfxHaze: 0.15, gfxGrain: 0.2, gfxVignette: 0.65, gfxExposure: -0.25, ...snd('Cinematic') }],
  // A chrome prophet over a pool of mercury, a halo turning above.
  ['Chrome prophet', { ...ch('chrome', 'halo', 'gravity', { obsYouBodyShape: 'slim' }), obsYouLayers: 'head,face', count: 1800, size: 3, render: 'marbles', flow: 0.3, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.08, speed: 0.6, trail: 0, friction: 0.05, jitter: 0.01, palette: 'mono', colorBy: 'palette', glow: false,
    gfxBloom: 0.5, gfxSpread: 0.6, gfxFlare: 0.4, gfxVignette: 0.6, ...snd('Synthwave') }],
  // The last candle: a wax face melting in the dark, embers rising off the flames.
  ['Last candle', { ...ch('wax', 'candles', 'breath', { obsYouBodyShape: 'cloak' }), count: 900, size: 2, render: 'embers', gravity: -0.4, flow: 0.25, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.15, speed: 0.5, trail: 0.4, friction: 0.04, jitter: 0.04, palette: 'ember', colorBy: 'palette', glow: true,
    gfxBloom: 0.6, gfxTint: 'amber', gfxGrain: 0.2, gfxVignette: 0.85, ...snd('Music box night') }],
  // A volcano's heart: cracked lava skin, crowned in fire, flames all round.
  ['Volcano heart', { ...ch('lava', 'flame', 'quake', { obsYouBodyShape: 'broad' }), count: 2600, size: 2.4, render: 'flames', gravity: -0.6, flow: 0.4, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, speed: 0.9, trail: 0.3, friction: 0.03, jitter: 0.03, palette: 'magma', colorBy: 'speed', glow: true,
    gfxBloom: 0.55, gfxHaze: 0.5, gfxKick: 0.7, gfxVignette: 0.6, ...snd('Trap haze') }],
  // A comic book hero: Ben-Day dots, bold lines, a splash page that pops on each clap.
  ['Comic hero', { ...ch('popart', 'crest', 'clap', { obsYouBodyShape: 'broad' }), count: 700, size: 4, render: 'halftone', flow: 0.5, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.2, speed: 1, trail: 0, friction: 0.04, jitter: 0.02, palette: 'risograph', colorBy: 'radial', glow: false,
    gfxSurface: 'riso', gfxSurfMix: 0.5, gfxVignette: 0.3, ...snd('Electro') }],
  // A page from a sketchbook: you in pencil, hatched lines drifting off the paper.
  ['Sketchbook', { ...ch('sketch', 'face', 'paint'), obsYouLayers: 'face', count: 2200, size: 1.6, render: 'sketch', flow: 0.35, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, speed: 0.4, trail: 0.6, friction: 0.05, jitter: 0.01, palette: 'paper', colorBy: 'palette', glow: false,
    gfxSurface: 'paper', gfxCell: 8, gfxSurfMix: 0.6, gfxGrain: 0.2, gfxFeedback: 'smear', gfxLength: 0.4, ...snd('Lo-fi study') }],
  // A forest guardian: bark and moss under antlers, fireflies gathering at dusk.
  ['Forest guardian', { ...ch('treespirit', 'antlers', 'whisper', { obsYouBodyShape: 'cloak' }), count: 700, size: 2.2, render: 'fireflies', flow: 0.25, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.05, speed: 0.35, trail: 0.3, friction: 0.05, jitter: 0.04, palette: 'forest', colorBy: 'palette', glow: true,
    gfxBloom: 0.6, gfxRays: 0.35, gfxTint: 'green', gfxHaze: 0.3, gfxVignette: 0.7, ...snd('Kalimba campfire') }],
  // The hive mind: compound eyes, a colony tunnelling round you.
  ['Hive mind', { ...ch('insect', 'antennae', 'twin', { obsYouBodyShape: 'slim' }), count: 3000, size: 1.6, render: 'termites', flow: 0.2, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, speed: 0.8, trail: 0.5, friction: 0.04, jitter: 0.05, palette: 'toxic', colorBy: 'palette', glow: true,
    gfxSplit: 0.2, gfxGrade: 'acid', gfxGradeAmt: 0.3, gfxVignette: 0.7, gfxLens: 'fractal', gfxLensSize: 0.6, ...snd('Footwork') }],
  // An android dreaming: a visor and an LED band, data lines threading the dark.
  ['Android dream', { ...ch('android', 'visor', 'contour', { obsYouBodyShape: 'blocky' }), count: 1600, size: 1.6, render: 'links', flow: 0.4, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.08, speed: 0.6, trail: 0, friction: 0.04, jitter: 0.02, palette: 'cyber', colorBy: 'palette', glow: true,
    gfxBloom: 0.5, gfxSurface: 'led', gfxCell: 6, gfxSurfMix: 0.3, gfxVignette: 0.6, ...snd('Night drive') }],
  // A star child: a galaxy for skin, planets orbiting, a portal opening in your hands.
  ['Star child', { ...ch('galaxy', 'planets', 'blink', { obsYouBodyShape: 'ghost' }), obsYouLayers: 'head,face', count: 6000, size: 1, render: 'stars', flow: 0.6, flowType: 'vortex', flowScale: 0.002, flowSpeed: 0.06, speed: 0.4, trail: 0.6, friction: 0.03, jitter: 0, palette: 'cosmic', colorBy: 'radial', glow: true,
    gfxBloom: 0.7, gfxSpread: 0.7, gfxVignette: 0.6, gfxLens: 'fisheye', gfxBend: 0.6, ...snd('Chillwave') }],
  // The tomb awakens: bandaged, eyes glowing, a sandstorm pouring out of the dark.
  ['Tomb awakens', { ...ch('mummy', 'collar', 'dissolve', { obsYouBodyShape: 'slim' }), count: 60000, size: 0.8, render: 'sand', gravity: 0.3, wind: 0.5, windDir: 180, flow: 0.5, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, speed: 0.8, trail: 0.4, friction: 0.04, jitter: 0.01, palette: 'desert', colorBy: 'horizontal', glow: false,
    gfxHaze: 0.4, gfxGrade: 'sunset', gfxGradeAmt: 0.4, gfxGrain: 0.3, gfxVignette: 0.75, ...snd('Cinematic', { sndTimbre: 'duduk', sndScale: 'minor' }) }],
  // Fight night: a wrestling mask under the lights, confetti bursting on each clap.
  ['Fight night', { ...ch('luchador', 'face', 'slowmo', { obsYouBodyShape: 'broad' }), count: 1200, size: 2.6, render: 'shards', gravity: 0.6, flow: 0.3, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.2, speed: 1.2, trail: 0, friction: 0.03, jitter: 0.04, palette: 'club', colorBy: 'palette', glow: true,
    gfxFlare: 0.5, gfxBloom: 0.5, gfxRays: 0.4, gfxVignette: 0.5, gfxLens: 'shock', gfxShock: 0.8, ...snd('Cumbia') }],
  // A pixel hero in a game world: blocky, chunky pixels raining as coins.
  ['Pixel hero', { ...ch('pixel', 'voxel', 'beat', { obsYouBodyShape: 'blocky' }), count: 900, size: 4, render: 'bigpixels', gravity: 0.5, flow: 0.2, flowType: 'curl', flowScale: 0.003, flowSpeed: 0.1, speed: 0.8, trail: 0, friction: 0.04, jitter: 0.02, palette: 'synthwave', colorBy: 'palette', glow: false,
    gfxSurface: 'crt', gfxCell: 5, gfxSurfMix: 0.3, gfxBloom: 0.3, gfxLens: 'repeat', gfxCount: 3, ...snd('Arcade') }],
  // A cubist portrait in a gallery at night: angular planes all round.
  ['Gallery night', { ...ch('cubist', 'face', 'mood'), obsYouLayers: 'face', count: 220, size: 2, render: 'lowpoly', flow: 0.2, flowType: 'curl', flowScale: 0.0015, flowSpeed: 0.04, speed: 0.3, trail: 0, friction: 0.05, jitter: 0.01, palette: 'terracotta', colorBy: 'palette', glow: false,
    gfxGrain: 0.25, gfxVignette: 0.5, gfxLens: 'shatter', ...snd('Bossa nova') }],
  // A garden after rain, painted in watercolour: petals washing past.
  ['Watercolour garden', { ...ch('watercolour', 'flowers', 'rain', { obsYouBodyShape: 'slim' }), count: 1600, size: 2.6, render: 'brush', flow: 0.35, flowType: 'curl', flowScale: 0.002, flowSpeed: 0.06, speed: 0.4, trail: 0.4, friction: 0.05, jitter: 0.02, palette: 'pastel', colorBy: 'palette', glow: false,
    gfxSurface: 'paper', gfxCell: 8, gfxSurfMix: 0.5, ...snd('Harp garden') }],
];
PRESETS.push(...CHARACTERS);

// Preset families: each built around one engine feature (see the proposal doc).
export type Family = 'all' | 'characters' | 'generative' | 'inks' | 'fx' | 'lenses' | 'animated' | 'physics' | 'media' | 'shapes' | 'growth' | 'stories' | 'camera' | 'words' | 'patterns' | 'currents' | 'weather' | 'swarms' | 'fountains' | 'forces' | 'space' | 'symbols' | 'world' | 'fractals' | 'crowds';
export const FAMILIES: [Family, string][] = [
  ['all', 'All'], ['characters', 'Characters'], ['animated', 'Animated'], ['physics', 'Physics'], ['media', 'Media'], ['camera', 'Camera'], ['words', 'Words'], ['patterns', 'Patterns'], ['currents', 'Currents'], ['weather', 'Weather'],
  ['swarms', 'Swarms'], ['fountains', 'Fountains'], ['forces', 'Forces'], ['space', 'Space'], ['symbols', 'Symbols'], ['fx', 'FX'], ['world', 'Light & world'], ['lenses', 'Lenses'], ['shapes', 'Shapes'], ['fractals', 'Fractals'], ['crowds', 'Big crowds'], ['generative', 'Generative'], ['inks', 'Ink & smoke'], ['growth', 'Growth'], ['stories', 'Stories'],
];
export const FAMILY_OF: Record<string, Family> = {};
for (const [fam, names] of [
  ['animated', 'Tidal breath, Colour wheel, Heartbeat lights, Weather front, Tumbling globe, Shifting flock, Glitch pulse, Orbiting ring, Kaleido bloom, Stop motion, Warp drive, Ribbon dance, Monsoon, Spinning top'],
  ['physics', 'Chain fireworks, Rain splash, Sand heap, Snow on words, Pinball, Comet trails, Marble bowl'],
  ['media', 'Butterflies, Rocket launch, Running fox, Night walker, Your video'],
  ['words', 'Hello, Marquee, Neon sign, Typewriter, Smoke writing, Shatter, Glyph word, Dot matrix, Breathing word'],
  ['patterns', 'Sunflower, Lattice, Halo, Mandala, Pond, Portrait, Honeycomb, Spiral arms, Maze runner, Ripple tank, Checkerboard, Sunburst'],
  ['camera', 'Face mesh, Glow face, Live sketch, Two faces, Silhouette, Portrait colours, Deep face, Breath, Hand play, Hand swirl, Paint by hand, Light painting, Smoke drawing, Neon graffiti, Finger sparks, Hand magnets, Force field, Gesture DJ, Stretch, Hand skeleton, Throw, Finger paint, Flame head, Crying rainbow, Laser eyes, Wizard beard, Angel halo, Crown, Singer, Eye contact, Dancer, Arm sweep, Rain on me, Twins'],
  ['currents', 'Drift, Silk, Dusk, Ink, Prism, Neon storm, Silk ribbons, Heat, Marbled paper, Northern lights, Sumi ink, Stir the water, Ink in water, Smoke stirrer, Paint pot, Plume'],
  ['weather', 'Snowfall, Embers, Fireflies, Bubbles, Rainstorm, Sandstorm, Pollen'],
  ['swarms', 'Starlings, Marbles, School of fish, Midges, Crowd, Reef'],
  ['fountains', 'Campfire, Pulse rings, Waterfall, Sparkler, Confetti, Fireworks, Geyser, Fountain ring, Edge light'],
  ['forces', 'Riverstones, Windbreak, Orbit, Black hole, Slalom, Wind tunnel, Tesla coil'],
  ['space', 'Deep space, Galaxy, Comet shower, Bokeh, Constellation, Warp speed, Nebula'],
  ['symbols', 'ASCII, Compass, Digital rain, Runes, Weather map, Terminal, Sheet music, Hex dump, Equations'],
  ['shapes', 'Heartbeat, Spirograph, DNA, Globe, Equalizer, Spectrum floor, Peak ring, Sound line, Midnight clock, Oscilloscope, Hive, Shapeshift, Doodle, Triangle, Hexagram, Rose curve, Atom, Saturn, Snowflake, Möbius, Flower of life, Crystal, Torus knot, Jellyfish, Tornado, Klein bottle, Sound ring, Metronome'],
  ['growth', 'Seed, Sprout, Bud, Roots, Branches, Canopy, Blossom, Extravaganza'],
  ['world', 'Chrome beads, Glass marbles, Soap film, Clay figures, Beach at dusk, Undersea, Forest light, Light through words, Cut-out heart, Riso poster, Ink sketchbook, Woodblock, Focus pull, Orbiting cloud, Lit by the beat, Lamp-lit spheres, Long exposure, Speed blur, Hexagon city lights, Sunbeams, Mercury pool, Ferro under a lamp, Caustic pool, Chrome at dusk, Prism glass, Water glass, Chrome ferro, Obsidian flow, Backlit smoke, Milk swirl, Touch pool, Parting smoke, Topo lines, Island maker, Cathedral glass, Living coral, Deep field'],
  ['lenses', 'Shattered glass, Time slices, Tunnel, Hall of mirrors, Fan dance, LED wall'],
  ['fx', 'Starburst bloom, Hyperspace, Liquid dream, Retro arcade, Green screen, Heat signature, Rose window, Mirror dimension, Candle melt, Pixel rain, Magnifiers, Peephole rave, Silent film, Pop art, Bass drop, VHS tape, Oil painting, Datamosh, Neon outline, Miniature city'],
  ['stories', 'Singularity, Big bang, Primordial gas, First stars, Galaxies, Event horizon, Dawn, Morning, Midday, Golden hour, Dusk embers, Firefly night, Starry night, Still pond, Wind rises, Rain, Lightning, Full storm, Clearing, Raindrop, Ripples, Streams, River, Falls, Open ocean, Star cloud, Collapse, Young star, Red giant, Supernova, Remnant, A few birds, Flock, Murmuration, The split, Sky shapes, Scatter'],
  ['fractals', FRACTALS.map(([n]) => n).join(', ')],
  ['crowds', CROWDS.map(([n]) => n).join(', ')],
  ['generative', GENERATIVE.filter(([, p]) => !p.fluidInk).map(([n]) => n).join(', ')],
  ['inks', [...GENERATIVE.filter(([, p]) => p.fluidInk), ...INKS].map(([n]) => n).join(', ')],
  ['characters', CHARACTERS.map(([n]) => n).join(', ')],
] as [Family, string][]) for (const n of names.split(', ')) FAMILY_OF[n] = fam;

// Vibes: how the music moves the particles. They only set the reaction
// (what each drum does and how strongly), never the detection, so any
// vibe works with any genre.
export type Vibe = Partial<Settings>;
export const quiet: Vibe = {
  audioKick: 'none', audioPulse: 0.6, audioBeat: 'ripple', audioWaveAt: 'centre', audioWaveEvery: 1,
  audioWaveForce: 1, audioWaveSpeed: 1, audioWaveReach: 1, audioWaveWidth: 1, audioWaveAccent: true, audioWaveFeel: 'soft', audioWaveRings: false,
  audioSnare: 'none', audioHats: 'none', audioHits: 0.5, audioSub: 'none', audioSubAmt: 0.5, audioSpeed: 0.3, audioFlow: 0.4,
};
// A vibe is a full recipe for how the music plays the field: the drums
// (what each hit does), the music cards (drops, groups, colour, camera)
// and, optionally, the look. Locked cards keep their own settings.
export type VibeFamily = 'all' | 'chill' | 'groove' | 'hypnotic' | 'peak' | 'glitch' | 'words' | 'face';
export const VIBE_FAMILIES: [VibeFamily, string][] = [['all', 'All'], ['chill', 'Chill'], ['groove', 'Groove'], ['hypnotic', 'Hypnotic'], ['peak', 'Peak'], ['glitch', 'Glitch'], ['words', 'Words'], ['face', 'Face']];
// `suits`: the preset family this vibe looks best with. With "Vibes also
// change the look" on, picking it switches to a preset from that family.
// What a vibe mainly listens to. One layer leads, at most one supports,
// so vibes feel different instead of all jumping on the kick.
export type VibeLead = 'beat' | 'bass' | 'melody' | 'voice' | 'song';
export const VIBE_LEADS: [VibeLead | 'any', string][] = [['any', 'Any'], ['beat', 'Beat'], ['bass', 'Bass'], ['melody', 'Melody'], ['voice', 'Voice'], ['song', 'Song shape']];
export const LEAD_ABOUT: Record<VibeLead, string> = { beat: 'the drums', bass: 'the bass and energy', melody: 'the melody', voice: 'the voice', song: 'build-ups and drops' };
export type VibeDef = { name: string; about: string; lead: VibeLead; family: VibeFamily; suits?: Family; drums: Vibe; cards: Partial<Settings>; look: Partial<Settings> };
export const CARDS_OFF: Partial<Settings> = {
  audioDrop: 0, audioDropBuild: true, audioBands: 0, audioHue: 'off', audioHueAmt: 30, audioBright: 0, audioCam: 0, audioSpin: 'off',
  audioCuts: 'off', audioDolly: false, audioPan: 0, audioRoll: 0, audioFlip: false,
  audioTunnel: 0, audioTunnelTurn: 'none', audioKaleido: 0, audioKaleidoDrop: false, audioEcho: 0,
  audioPalEvery: 0, audioMonoBuild: false, audioBgFlash: 0, audioInvert: false,
  audioStutter: false, audioGravFlip: false, audioTrailEnergy: 0, audioSway: 0,
  audioWordsOn: false, audioWordsEvery: 'bar', audioWordPulse: 0, audioLetterHop: 0,
  audioSnareFlash: 0, audioSnareHop: 0, audioHatTwinkle: 0, audioHatShake: 0, audioBassThrob: 0, audioBassZoom: 0, audioBassGlow: 0, audioBuildScatter: 0, audioEnergyShake: 0, audioEnergyWords: 0,
  audioNoteRipple: 0, audioNoteHue: 0, audioNoteHop: 0, audioVoxGlow: 0, audioVoxZoom: 0, audioVoxSwell: 0,
  audioSylPush: 0, audioSylFlash: 0, audioSylHop: 0, audioPauseDim: 0, audioPauseFreeze: 0, audioFlowSpeed: 0, audioFlowHue: 0, audioAccentBurst: 0, audioAccentPunch: 0, audioPitchLift: 0, audioPitchTilt: 0, audioRhymeRipple: 0, audioRhymeHue: 0,
};
export const vibe = (name: string, about: string, lead: VibeLead, drums: Vibe, cards: Partial<Settings>, look: Partial<Settings>, family: VibeFamily = 'all', suits?: Family): VibeDef => ({
  name, about, lead, family, suits, drums: { ...quiet, ...drums }, cards: { ...CARDS_OFF, ...cards }, look,
});
export const VIBES: VibeDef[] = [
  // --- Chill ---
  vibe('Breathe', 'The field ducks on each kick and swells back', 'bass', { audioKick: 'pump', audioPulse: 0.7, audioSub: 'size', audioSubAmt: 0.5, audioSpeed: 0.15, audioFlow: 0.3 },
    { audioDrop: 0.6, audioHue: 'drift', audioHueAmt: 20, audioBright: 0.4, audioBassZoom: 0.4, audioSpin: 'sway' }, { render: 'glow', trail: 0.85, flow: 0.3, flowType: 'curl' }, 'chill'),
  vibe('Ambient', 'No hits: colour follows the melody, gentle sway', 'melody', { audioSub: 'size', audioSubAmt: 0.6, audioSpeed: 0.1, audioFlow: 0.6 },
    { audioNoteHue: 0.6, audioNoteRipple: 0.25, audioBright: 0.3, audioSpin: 'sway' }, { render: 'bokeh', trail: 0.6, flow: 0.3, flowType: 'curl' }, 'chill'),
  vibe('Minimal', 'Each kick turns the flow one small step', 'beat', { audioKick: 'tick', audioPulse: 0.6, audioSpeed: 0.1, audioFlow: 0.1 }, {}, { render: 'dots', trail: 0.3, flow: 0.4, flowType: 'curl' }, 'chill'),
  vibe('Lo-fi', 'Laid back: a soft duck on the kick, slow sway', 'bass', { audioKick: 'pump', audioPulse: 0.4, audioSub: 'flow', audioSubAmt: 0.5, audioSpeed: 0.1, audioFlow: 0.3 },
    { audioDrop: 0.4, audioHue: 'drift', audioHueAmt: 8, audioBright: 0.2, audioSway: 0.4 }, { render: 'streaks', trail: 0.92, flow: 0.5, flowType: 'curl' }, 'chill'),
  vibe('Underwater', 'Bass sways the field, a faint tunnel, drifting blues', 'bass', { audioSub: 'flow', audioSubAmt: 0.8, audioSpeed: 0.1, audioFlow: 0.6 },
    { audioHue: 'drift', audioHueAmt: 10, audioBright: 0.3, audioSway: 0.6, audioBassZoom: 0.3, audioPan: 0.5, audioTunnel: 0.2 }, { render: 'bokeh', trail: 0.8, flow: 0.4, flowType: 'curl', palette: 'ocean' }, 'chill', 'currents'),
  vibe('Night drive', 'Long trails, hi-hats twinkle, a slow pan and dolly', 'melody', { audioSpeed: 0.2 },
    { audioDrop: 0.5, audioNoteHue: 0.35, audioHatTwinkle: 0.5, audioBright: 0.3, audioPan: 0.6, audioDolly: true, audioTrailEnergy: 0.5 }, { render: 'streaks', trail: 0.9, flow: 0.4, flowType: 'curl', palette: 'cyber' }, 'chill', 'space'),
  vibe('Shimmer', 'Hi-hats twinkle and shiver; nothing jumps', 'beat', { audioSpeed: 0.15, audioFlow: 0.4 },
    { audioHatTwinkle: 0.8, audioHatShake: 0.3, audioHue: 'drift', audioHueAmt: 12, audioBright: 0.3 }, { render: 'sparkles', trail: 0.7, flow: 0.4, flowType: 'curl' }, 'chill', 'space'),
  vibe('Ballad', 'Glows and lifts with the singer’s voice', 'voice', { audioSpeed: 0.1, audioFlow: 0.3 },
    { audioVoxGlow: 0.6, audioVoxZoom: 0.4, audioVoxSwell: 0.5, audioPitchLift: 0.6, audioNoteHue: 0.3, audioDrop: 0.5 }, { render: 'glow', trail: 0.85, flow: 0.3, flowType: 'curl' }, 'chill'),
  // --- Groove ---
  vibe('Groove', 'Snare swirls, the bass throbs, colour steps each bar', 'bass', { audioSnare: 'swirl', audioHits: 0.5, audioSub: 'flow', audioSubAmt: 0.6, audioSpeed: 0.3, audioFlow: 0.5 },
    { audioDrop: 1, audioBassThrob: 0.6, audioHue: 'bar', audioHueAmt: 40, audioBright: 0.3, audioBands: 0.5 }, { render: 'circles', trail: 0.55, flow: 0.5, flowType: 'waves' }, 'groove'),
  vibe('Bounce', 'Everything jumps: waves, ripples, sparks', 'beat', { audioKick: 'both', audioPulse: 0.9, audioBeat: 'ripple', audioSnare: 'wave', audioHats: 'sparkle', audioHits: 0.6, audioSub: 'size', audioSubAmt: 0.7, audioSpeed: 0.4 },
    { audioDrop: 1, audioHue: 'beat', audioHueAmt: 12, audioBright: 0.5, audioCam: 0.8, audioBands: 1 }, { render: 'circles', trail: 0.15, flow: 0.2, flowType: 'waves' }, 'groove'),
  vibe('Disco', 'Flashing floor, colour every kick, stepping spin', 'beat', { audioKick: 'both', audioPulse: 0.8, audioBeat: 'ripple', audioSnare: 'flash', audioHats: 'sparkle', audioHits: 0.7, audioSpeed: 0.3 },
    { audioDrop: 1, audioHue: 'beat', audioHueAmt: 40, audioBgFlash: 0.5, audioCam: 0.4, audioSpin: 'step', audioBands: 0.5 }, { render: 'sparkles', trail: 0.4, palette: 'rainbow' }, 'groove', 'patterns'),
  vibe('House', 'Four to the floor pumping, hats twinkle, cuts every 4 bars', 'beat', { audioKick: 'pump', audioPulse: 1, audioSub: 'size', audioSubAmt: 0.5, audioSpeed: 0.3 },
    { audioDrop: 1, audioHatTwinkle: 0.5, audioHue: 'bar', audioHueAmt: 30, audioBright: 0.4, audioCuts: '4bars', audioSway: 0.4, audioPalEvery: 16 }, { render: 'circles', trail: 0.5, flow: 0.4, flowType: 'waves' }, 'groove', 'swarms'),
  vibe('Funk', 'A loose bass throb and sway, rolls on the snare', 'bass', { audioSub: 'flow', audioSubAmt: 0.7, audioSpeed: 0.3 },
    { audioDrop: 0.8, audioBassThrob: 0.8, audioSway: 0.8, audioRoll: 0.6, audioHue: 'bar', audioHueAmt: 50 }, { render: 'glow', trail: 0.6, flow: 0.5, flowType: 'curl', palette: 'sunset' }, 'groove', 'currents'),
  vibe('Cypher', 'Rap flow: pushes on syllables, ripples on rhymes', 'voice', { audioSpeed: 0.2, audioFlow: 0.3 },
    { audioSylPush: 0.6, audioAccentPunch: 0.5, audioRhymeRipple: 0.6, audioRhymeHue: 0.5, audioPauseDim: 0.4, audioFlowSpeed: 0.4, audioDrop: 0.6 }, { render: 'dots', trail: 0.5, flow: 0.3, flowType: 'curl' }, 'groove'),
  // --- Hypnotic ---
  vibe('Hypnotic', 'The flow turns a step each kick, colour follows the melody', 'melody', { audioKick: 'tick', audioPulse: 0.5, audioSub: 'flow', audioSubAmt: 0.8, audioSpeed: 0.1, audioFlow: 0.8 },
    { audioDrop: 0.6, audioNoteHue: 0.6, audioBright: 0.3, audioSpin: 'turn' }, { render: 'streaks', trail: 0.9, flow: 0.8, flowType: 'curl' }, 'hypnotic'),
  vibe('Liquid', 'Long rolling waves every 4 kicks, the bass stirs the smoke', 'bass', { audioKick: 'wave', audioBeat: 'ripple', audioWaveEvery: 4, audioWaveReach: 2.2, audioWaveWidth: 2, audioWaveSpeed: 0.6, audioWaveForce: 0.7, audioSub: 'flow', audioSubAmt: 1.2, audioSpeed: 0.2, audioFlow: 1 },
    { audioDrop: 0.8, audioBassThrob: 0.5, audioHue: 'drift', audioHueAmt: 15, audioBright: 0.5, audioSpin: 'sway' }, { render: 'glow', trail: 0.93, flow: 1, flowType: 'curl' }, 'hypnotic'),
  vibe('Kaleido', 'Mirrored star bursts, colour from the melody', 'melody', { audioKick: 'wave', audioBeat: 'star', audioWaveAt: 'mirror', audioWaveEvery: 2, audioWaveReach: 1.3, audioSpeed: 0.2 },
    { audioDrop: 1, audioNoteHue: 0.7, audioNoteRipple: 0.4, audioBright: 0.4, audioSpin: 'turn', audioBands: 0.5 }, { render: 'sparkles', trail: 0.7, flow: 0.4, flowType: 'curl' }, 'hypnotic'),
  vibe('Tunnel', 'Everything streams out of the centre, breathing with the bass', 'bass', { audioSub: 'size', audioSubAmt: 0.5, audioSpeed: 0.2 },
    { audioDrop: 0.8, audioTunnel: 0.7, audioTunnelTurn: 'rock', audioBassZoom: 0.5, audioBassGlow: 0.4, audioHue: 'drift', audioHueAmt: 20 }, { render: 'glow', size: 1.4, sizeVar: 0.3, trail: 0.6, flow: 0.5, flowType: 'curl' }, 'hypnotic', 'space'),
  vibe('Spiral', 'A turning tunnel through a kaleidoscope, ticking with the kick', 'beat', { audioKick: 'tick', audioPulse: 0.7, audioSub: 'flow', audioSubAmt: 0.6, audioSpeed: 0.2 },
    { audioDrop: 0.6, audioTunnel: 0.5, audioTunnelTurn: 'right', audioSpin: 'turn', audioKaleido: 6, audioNoteHue: 0.4 }, { render: 'streaks', trail: 0.7, flow: 0.6, flowType: 'curl' }, 'hypnotic', 'patterns'),
  vibe('Trance', 'Colour drains and the shape shivers in the build, explodes at the drop', 'song', { audioKick: 'pump', audioPulse: 0.5, audioSub: 'flow', audioSubAmt: 0.8, audioSpeed: 0.3 },
    { audioDrop: 1.6, audioDolly: true, audioMonoBuild: true, audioBuildScatter: 0.5, audioHue: 'drop', audioHueAmt: 90, audioBright: 0.6, audioEcho: 0.4 }, { render: 'glow', trail: 0.85, flow: 0.7, flowType: 'curl' }, 'hypnotic', 'currents'),
  // --- Peak ---
  vibe('Storm', 'Shockwaves, shaking camera, big drops', 'beat', { audioWaveFeel: 'punchy', audioKick: 'both', audioPulse: 1.2, audioBeat: 'shockwave', audioWaveAt: 'random', audioSnare: 'flash', audioHats: 'sparkle', audioHits: 0.9, audioSub: 'speed', audioSubAmt: 0.8, audioSpeed: 0.9, audioFlow: 1.2 },
    { audioDrop: 1.6, audioHue: 'drop', audioHueAmt: 60, audioBright: 0.7, audioCam: 1.2, audioBands: 0.8 }, { render: 'streaks', trail: 0.7, flow: 1.4, flowType: 'waves' }, 'peak'),
  vibe('Rave', 'Colour every kick, strobing, big camera', 'beat', { audioWaveFeel: 'punchy', audioKick: 'both', audioPulse: 1, audioBeat: 'mix', audioWaveAt: 'random', audioSnare: 'flash', audioHats: 'sparkle', audioHits: 0.9, audioSpeed: 0.6 },
    { audioDrop: 1.4, audioHue: 'beat', audioHueAmt: 45, audioBright: 1, audioCam: 1.2, audioBands: 0.7 }, { render: 'glow', trail: 0.5, flow: 0.6, flowType: 'waves' }, 'peak'),
  vibe('Bass face', 'Heavy: the bass throbs, glows and zooms, huge drops', 'bass', { audioSub: 'size', audioSubAmt: 1.2, audioSpeed: 0.4 },
    { audioDrop: 1.8, audioBassThrob: 1.2, audioBassZoom: 0.8, audioBassGlow: 0.6, audioHue: 'drop', audioHueAmt: 90, audioCam: 0.5 }, { render: 'circles', trail: 0.4, flow: 0.4, flowType: 'waves' }, 'peak'),
  vibe('Festival', 'Long build-ups, a kaleidoscope burst at each drop, sparks on kicks', 'song', { audioKick: 'spawn', audioPulse: 0.8, audioHats: 'sparkle', audioHits: 0.5, audioSpeed: 0.5 },
    { audioDrop: 2, audioBuildScatter: 0.6, audioKaleidoDrop: true, audioHue: 'drop', audioHueAmt: 120, audioBright: 0.8, audioDolly: true }, { render: 'sparkles', trail: 0.75, flow: 0.7, flowType: 'curl' }, 'peak'),
  vibe('Techno', 'Machine ticks, hard sweeps on snares, freeze frames', 'beat', { audioKick: 'tick', audioPulse: 1, audioSnare: 'swirl', audioHats: 'sparkle', audioHits: 0.6, audioSpeed: 0.5 },
    { audioDrop: 1.4, audioCuts: '2bars', audioHatShake: 0.4, audioStutter: true, audioBright: 0.6 }, { render: 'dots', trail: 0.3, flow: 0.5, flowType: 'waves', palette: 'mono' }, 'peak', 'forces'),
  vibe('Drum & bass', 'Sparks burst on kicks, fast cuts, rolling camera', 'beat', { audioKick: 'spawn', audioPulse: 1.2, audioSnare: 'flash', audioHits: 0.9, audioSub: 'speed', audioSubAmt: 1, audioSpeed: 0.8 },
    { audioDrop: 1.6, audioRoll: 0.8, audioCuts: 'bar', audioTrailEnergy: 0.5, audioEnergyShake: 0.3, audioBright: 0.5 }, { render: 'streaks', trail: 0.6, flow: 0.8, flowType: 'waves' }, 'peak', 'fountains'),
  vibe('Dubstep', 'Wobble sway, gravity flips, inverted drops', 'song', { audioSub: 'size', audioSubAmt: 1.4, audioSpeed: 0.5 },
    { audioDrop: 2, audioSway: 1, audioBassThrob: 0.8, audioGravFlip: true, audioInvert: true, audioMonoBuild: true, audioCam: 0.8, audioHue: 'drop', audioHueAmt: 120, audioBright: 0.7 }, { render: 'circles', trail: 0.4, flow: 0.4 }, 'peak', 'forces'),
  // --- Glitch ---
  vibe('Glitch', 'Hard sweeps, flashes, colour jumps', 'beat', { audioWaveFeel: 'punchy', audioKick: 'wave', audioBeat: 'sweep', audioWaveForce: 1.4, audioWaveSpeed: 1.6, audioSnare: 'flash', audioHats: 'sparkle', audioHits: 1.1, audioSpeed: 0.5, audioFlow: 0.2 },
    { audioDrop: 1.2, audioHue: 'beat', audioHueAmt: 90, audioBright: 0.8, audioCam: 1, audioBands: 1 }, { render: 'dots', trail: 0, flow: 0.2, flowType: 'waves', glow: false }, 'glitch'),
  vibe('Datamosh', 'Smeared echoes, cuts and freezes', 'beat', { audioWaveFeel: 'punchy', audioKick: 'wave', audioBeat: 'sweep', audioSnare: 'flash', audioHits: 1, audioSpeed: 0.4 },
    { audioDrop: 1, audioEcho: 0.9, audioTunnel: 0.3, audioCuts: 'bar', audioStutter: true, audioHue: 'beat', audioHueAmt: 60, audioCam: 0.8 }, { render: 'dots', trail: 0.5, glow: false }, 'glitch', 'symbols'),
  vibe('Broken TV', 'Snares flash and roll, hats shake, inverted drops', 'beat', { audioSnare: 'flash', audioHits: 1, audioSpeed: 0.6 },
    { audioDrop: 1, audioSnareFlash: 0.6, audioHatShake: 0.5, audioStutter: true, audioRoll: 1, audioFlip: true, audioInvert: true, audioBright: 0.8 }, { render: 'dots', trail: 0.2, palette: 'mono' }, 'glitch', 'symbols'),
  vibe('Strobe', 'White flashes and hard colour jumps', 'beat', { audioKick: 'pulse', audioPulse: 1, audioSnare: 'flash', audioHats: 'sparkle', audioHits: 1.2, audioSpeed: 0.5 },
    { audioDrop: 1.2, audioBgFlash: 1, audioInvert: true, audioCuts: 'bar', audioCam: 1, audioHue: 'beat', audioHueAmt: 180, audioBright: 1 }, { render: 'dots', trail: 0, glow: false }, 'glitch', 'space'),
  // --- Words ---
  vibe('Chant', 'A new word every bar, swelling with the vocals', 'voice', { audioSpeed: 0.2 },
    { audioDrop: 0.8, audioWordsOn: true, audioWords: 'LOVE, PEACE, UNITY, RESPECT', audioWordsEvery: 'bar', audioVoxSwell: 0.6, audioVoxGlow: 0.4, audioHue: 'bar', audioHueAmt: 40 }, {}, 'words', 'words'),
  vibe('Shout', 'Big words punching with the kick', 'beat', { audioKick: 'pulse', audioPulse: 1, audioSnare: 'flash', audioHits: 0.8, audioSpeed: 0.3 },
    { audioDrop: 1.4, audioWordsOn: true, audioWords: 'YES, LOUD, NOW, JUMP', audioWordsEvery: '2bars', audioWordPulse: 1, audioCam: 0.8, audioBgFlash: 0.3 }, {}, 'words', 'words'),
  vibe('Echo word', 'Letters hop with the syllables, echoes trail behind', 'voice', { audioSpeed: 0.2 },
    { audioDrop: 0.8, audioWordsOn: true, audioWords: 'HERE, NOW, ALWAYS', audioWordsEvery: '4bars', audioEcho: 0.8, audioSylHop: 0.6, audioNoteHop: 0.4, audioHue: 'drift', audioHueAmt: 20 }, {}, 'words', 'words'),
  vibe('Grow', 'The word grows with the energy and shivers in build-ups', 'song', { audioSpeed: 0.2 },
    { audioDrop: 1.2, audioWordsOn: true, audioWords: 'RISE, HIGHER, NOW', audioWordsEvery: 'drop', audioEnergyWords: 0.7, audioBuildScatter: 0.6, audioMonoBuild: true, audioHue: 'drop', audioHueAmt: 90 }, {}, 'words', 'words'),
  // --- Face (with the camera) ---
  vibe('Mask', 'Your face glows and leans in with the vocals', 'voice', { audioSpeed: 0.2 },
    { audioDrop: 1, audioVoxGlow: 0.6, audioVoxZoom: 0.4, audioVoxSwell: 0.4, audioHue: 'bar', audioHueAmt: 40, audioEcho: 0.3 }, {}, 'face', 'camera'),
  vibe('Face dance', 'Your face pumps, sways and cuts with the beat', 'beat', { audioKick: 'pump', audioPulse: 0.8, audioSpeed: 0.3 },
    { audioDrop: 1.2, audioWordPulse: 0.5, audioSway: 0.6, audioRoll: 0.5, audioCuts: '4bars', audioHue: 'beat', audioHueAmt: 30 }, {}, 'face', 'camera'),
  vibe('Hologram', 'Flickers on each syllable, fades in the gaps', 'voice', { audioSpeed: 0.3 },
    { audioDrop: 1, audioSylFlash: 0.7, audioPauseDim: 0.5, audioTunnel: 0.3, audioStutter: true, audioMonoBuild: true }, { render: 'dots', palette: 'ice' }, 'face', 'camera'),
  // --- Made for the Sound page's instruments (they work with music too) ---
  vibe('Drums lead', 'Each drum has its own move: the kick pumps, the snare flashes, hats twinkle', 'beat', { audioKick: 'pump', audioPulse: 0.8, audioSnare: 'flash', audioHats: 'sparkle', audioHits: 0.7, audioSpeed: 0.2, audioFlow: 0.3 },
    { audioDrop: 0.8, audioSnareHop: 0.4, audioHatTwinkle: 0.4, audioHue: 'bar', audioHueAmt: 30 }, { render: 'dots', trail: 0.5 }, 'groove'),
  vibe('Bass carries it', 'The bass line swells, glows and zooms the field; drums stay out of it', 'bass', { audioSub: 'size', audioSubAmt: 0.8, audioSpeed: 0.15, audioFlow: 0.4 },
    { audioBassThrob: 0.8, audioBassZoom: 0.5, audioBassGlow: 0.5, audioDrop: 0.6, audioHue: 'drift', audioHueAmt: 15 }, { render: 'glow', trail: 0.8, flow: 0.4, flowType: 'curl' }, 'groove'),
  vibe('Notes paint', 'Every note colours the field and sends a ripple; the pad makes it glow', 'melody', { audioSpeed: 0.1, audioFlow: 0.4 },
    { audioNoteHue: 0.8, audioNoteRipple: 0.5, audioNoteHop: 0.3, audioVoxGlow: 0.4, audioBright: 0.2 }, { render: 'bokeh', trail: 0.7, flow: 0.3, flowType: 'curl' }, 'chill'),
];

// When each scene was added (from the repo history), for the picker's
// New list and Newest sort. Add a line when you add a scene; a scene
// without one counts as the newest.
export const ADDED: Record<string, string> = {
  "Drift": '2026-11-07T23:37',
  "Silk": '2026-11-07T23:37',
  "Embers": '2026-11-07T23:37',
  "Constellation": '2026-11-07T23:37',
  "Neon storm": '2026-11-07T23:37',
  "Dusk": '2026-11-07T23:54',
  "Heat": '2026-11-07T23:54',
  "Fireflies": '2026-11-08T00:59',
  "Bokeh": '2026-11-08T00:59',
  "Confetti": '2026-11-08T01:11',
  "Digital rain": '2026-11-08T01:10',
  "ASCII": '2026-11-08T01:10',
  "Compass": '2026-11-08T01:10',
  "Ink": '2026-11-08T02:33',
  "Snowfall": '2026-11-08T02:33',
  "Comet shower": '2026-11-08T02:33',
  "Tidal breath": '2026-11-12T00:10',
  "Colour wheel": '2026-11-12T00:10',
  "Heartbeat lights": '2026-11-12T00:10',
  "Weather front": '2026-11-12T00:10',
  "Tumbling globe": '2026-11-12T00:10',
  "Shifting flock": '2026-11-12T00:10',
  "Glitch pulse": '2026-11-12T00:10',
  "Orbiting ring": '2026-11-12T00:30',
  "Kaleido bloom": '2026-11-12T00:30',
  "Stop motion": '2026-11-12T00:30',
  "Warp drive": '2026-11-12T00:30',
  "Ribbon dance": '2026-11-12T00:30',
  "Monsoon": '2026-11-12T00:30',
  "Spinning top": '2026-11-12T00:30',
  "Galaxy": '2026-11-08T02:33',
  "Bubbles": '2026-11-08T02:33',
  "Campfire": '2026-11-08T08:51',
  "Pulse rings": '2026-11-08T08:51',
  "Hello": '2026-11-08T08:54',
  "Starlings": '2026-11-08T08:56',
  "Silk ribbons": '2026-11-08T08:57',
  "Deep space": '2026-11-08T08:58',
  "Prism": '2026-11-07T23:37',
  "Riverstones": '2026-11-08T19:05',
  "Windbreak": '2026-11-08T19:05',
  "Orbit": '2026-11-08T19:05',
  "Marquee": '2026-11-08T19:05',
  "Sunflower": '2026-11-08T19:05',
  "Lattice": '2026-11-08T19:05',
  "Halo": '2026-11-08T19:05',
  "Waterfall": '2026-11-08T19:05',
  "Sparkler": '2026-11-08T19:05',
  "Marbles": '2026-11-08T19:05',
  "Neon sign": '2026-11-08T19:19',
  "Typewriter": '2026-11-08T19:19',
  "Smoke writing": '2026-11-08T19:19',
  "Shatter": '2026-11-08T19:19',
  "Glyph word": '2026-11-08T19:19',
  "Dot matrix": '2026-11-08T19:19',
  "Breathing word": '2026-11-08T19:19',
  "Mandala": '2026-11-08T19:19',
  "Pond": '2026-11-08T19:19',
  "Face mesh": '2026-11-09T00:21',
  "Glow face": '2026-11-09T00:21',
  "Live sketch": '2026-11-09T00:21',
  "Two faces": '2026-11-09T07:56',
  "Silhouette": '2026-11-09T07:56',
  "Portrait colours": '2026-11-09T07:56',
  "Deep face": '2026-11-09T07:56',
  "Breath": '2026-11-09T07:56',
  "Light painting": '2026-11-09T12:22',
  "Smoke drawing": '2026-11-09T12:22',
  "Neon graffiti": '2026-11-09T12:22',
  "Finger sparks": '2026-11-09T12:22',
  "Hand magnets": '2026-11-09T12:22',
  "Force field": '2026-11-09T12:22',
  "Gesture DJ": '2026-11-09T15:42',
  "Stretch": '2026-11-09T15:42',
  "Hand skeleton": '2026-11-09T15:42',
  "Throw": '2026-11-09T15:42',
  "Finger paint": '2026-11-09T15:42',
  "Flame head": '2026-11-09T15:42',
  "Crying rainbow": '2026-11-09T15:42',
  "Laser eyes": '2026-11-09T15:42',
  "Wizard beard": '2026-11-09T15:42',
  "Angel halo": '2026-11-09T15:42',
  "Crown": '2026-11-09T15:42',
  "Singer": '2026-11-09T15:42',
  "Eye contact": '2026-11-09T15:42',
  "Dancer": '2026-11-09T15:42',
  "Arm sweep": '2026-11-09T15:42',
  "Rain on me": '2026-11-09T15:42',
  "Twins": '2026-11-09T15:42',
  "Hand play": '2026-11-09T07:56',
  "Hand swirl": '2026-11-09T07:56',
  "Portrait": '2026-11-08T19:19',
  "Marbled paper": '2026-11-08T19:19',
  "Northern lights": '2026-11-08T19:19',
  "Rainstorm": '2026-11-08T19:19',
  "Sandstorm": '2026-11-08T19:19',
  "Pollen": '2026-11-08T19:19',
  "School of fish": '2026-11-08T19:19',
  "Midges": '2026-11-08T19:19',
  "Crowd": '2026-11-08T19:19',
  "Fireworks": '2026-11-08T19:19',
  "Geyser": '2026-11-08T19:19',
  "Black hole": '2026-11-08T19:19',
  "Slalom": '2026-11-08T19:19',
  "Wind tunnel": '2026-11-08T19:19',
  "Warp speed": '2026-11-08T19:19',
  "Nebula": '2026-11-08T19:19',
  "Runes": '2026-11-08T19:19',
  "Weather map": '2026-11-08T19:19',
  "Heartbeat": '2026-11-11T09:36',
  "Spirograph": '2026-11-11T09:36',
  "DNA": '2026-11-11T09:36',
  "Globe": '2026-11-11T09:36',
  "Equalizer": '2026-11-11T09:36',
  "Spectrum floor": '2026-11-16T15:30',
  "Peak ring": '2026-11-16T15:30',
  "Sound line": '2026-11-16T15:30',
  "Midnight clock": '2026-11-11T09:36',
  "Oscilloscope": '2026-11-11T09:36',
  "Hive": '2026-11-11T09:36',
  "Shapeshift": '2026-11-11T09:36',
  "Doodle": '2026-11-11T09:36',
  "Atom": '2026-11-11T10:27',
  "Saturn": '2026-11-11T10:27',
  "Snowflake": '2026-11-11T10:27',
  "M\u00f6bius": '2026-11-11T10:27',
  "Flower of life": '2026-11-11T10:27',
  "Crystal": '2026-11-11T10:27',
  "Triangle": '2026-11-11T09:36',
  "Hexagram": '2026-11-11T09:36',
  "Rose curve": '2026-11-11T09:36',
  "Honeycomb": '2026-11-14T00:51',
  "Spiral arms": '2026-11-14T00:51',
  "Maze runner": '2026-11-14T00:51',
  "Ripple tank": '2026-11-14T00:51',
  "Checkerboard": '2026-11-14T00:51',
  "Sunburst": '2026-11-14T00:51',
  "Torus knot": '2026-11-14T00:51',
  "Jellyfish": '2026-11-14T00:51',
  "Tornado": '2026-11-14T00:51',
  "Klein bottle": '2026-11-14T00:51',
  "Sound ring": '2026-11-14T00:51',
  "Metronome": '2026-11-14T00:51',
  "Terminal": '2026-11-14T00:51',
  "Sheet music": '2026-11-14T00:51',
  "Hex dump": '2026-11-14T00:51',
  "Equations": '2026-11-14T00:51',
  "Shattered glass": '2026-11-14T00:51',
  "Time slices": '2026-11-14T00:51',
  "Tunnel": '2026-11-14T00:51',
  "Hall of mirrors": '2026-11-14T00:51',
  "Fan dance": '2026-11-14T00:51',
  "LED wall": '2026-11-14T00:51',
  "Fountain ring": '2026-11-14T00:51',
  "Edge light": '2026-11-14T00:51',
  "Tesla coil": '2026-11-14T00:51',
  "Sumi ink": '2026-11-14T00:51',
  "Reef": '2026-11-14T00:51',
  "Seed": '2026-11-10T08:59',
  "Sprout": '2026-11-10T08:59',
  "Bud": '2026-11-10T08:59',
  "Roots": '2026-11-10T08:59',
  "Branches": '2026-11-10T08:59',
  "Canopy": '2026-11-10T08:59',
  "Blossom": '2026-11-10T08:59',
  "Extravaganza": '2026-11-10T08:59',
  "Singularity": '2026-11-10T09:33',
  "Big bang": '2026-11-10T09:33',
  "Primordial gas": '2026-11-10T09:33',
  "First stars": '2026-11-10T09:33',
  "Galaxies": '2026-11-10T09:33',
  "Event horizon": '2026-11-10T09:33',
  "Dawn": '2026-11-10T09:33',
  "Morning": '2026-11-10T09:33',
  "Midday": '2026-11-10T09:33',
  "Golden hour": '2026-11-10T09:33',
  "Dusk embers": '2026-11-10T09:33',
  "Firefly night": '2026-11-10T09:33',
  "Starry night": '2026-11-10T09:33',
  "Still pond": '2026-11-10T09:33',
  "Wind rises": '2026-11-10T09:33',
  "Rain": '2026-11-10T09:33',
  "Lightning": '2026-11-10T09:33',
  "Full storm": '2026-11-10T09:33',
  "Clearing": '2026-11-10T09:33',
  "Raindrop": '2026-11-10T09:33',
  "Ripples": '2026-11-10T09:33',
  "Streams": '2026-11-10T09:33',
  "River": '2026-11-10T09:33',
  "Falls": '2026-11-10T09:33',
  "Open ocean": '2026-11-10T09:33',
  "Star cloud": '2026-11-10T09:33',
  "Collapse": '2026-11-10T09:33',
  "Young star": '2026-11-10T09:33',
  "Red giant": '2026-11-10T09:33',
  "Supernova": '2026-11-10T09:33',
  "Remnant": '2026-11-10T09:33',
  "A few birds": '2026-11-10T09:33',
  "Flock": '2026-11-10T09:33',
  "Murmuration": '2026-11-10T09:33',
  "The split": '2026-11-10T09:33',
  "Sky shapes": '2026-11-10T09:33',
  "Scatter": '2026-11-07T23:37',
  "Starburst bloom": '2026-11-14T23:30',
  "Hyperspace": '2026-11-14T23:30',
  "Liquid dream": '2026-11-14T23:30',
  "Retro arcade": '2026-11-14T23:30',
  "Green screen": '2026-11-14T23:30',
  "Heat signature": '2026-11-14T23:30',
  "Rose window": '2026-11-14T23:30',
  "Mirror dimension": '2026-11-14T23:30',
  "Candle melt": '2026-11-14T23:30',
  "Pixel rain": '2026-11-14T23:30',
  "Magnifiers": '2026-11-14T23:30',
  "Peephole rave": '2026-11-14T23:30',
  "Silent film": '2026-11-14T23:30',
  "Pop art": '2026-11-14T23:30',
  "Bass drop": '2026-11-14T23:30',
  "VHS tape": '2026-11-15T00:10',
  "Oil painting": '2026-11-15T00:10',
  "Datamosh": '2026-11-15T00:10',
  "Neon outline": '2026-11-15T00:10',
  "Miniature city": '2026-11-15T00:10',
};

// Dates for the Physics and Media scenes, which arrived on their own branch.
Object.assign(ADDED, {
  'Chain fireworks': '2026-11-12T13:19', 'Rain splash': '2026-11-12T13:19', 'Sand heap': '2026-11-12T13:19', 'Snow on words': '2026-11-12T13:19',
  'Pinball': '2026-11-12T13:19', 'Comet trails': '2026-11-12T13:19', 'Marble bowl': '2026-11-12T13:19', 'Butterflies': '2026-11-12T13:19',
  'Rocket launch': '2026-11-12T13:19', 'Your video': '2026-11-12T13:19', 'Running fox': '2026-11-12T20:13', 'Night walker': '2026-11-12T20:24',
});

// Dates for the Light & world scenes.
Object.assign(ADDED, Object.fromEntries(WORLD.map(([n]) => [n, '2026-11-29T12:00'])));
Object.assign(ADDED, Object.fromEntries(SHOWCASE.map(([n]) => [n, '2026-12-01T12:00'])));
Object.assign(ADDED, Object.fromEntries(SURFACES.map(([n]) => [n, '2026-12-02T23:00'])));
Object.assign(ADDED, Object.fromEntries(CROWDS.map(([n]) => [n, '2026-12-08T03:00'])));
Object.assign(ADDED, Object.fromEntries(MATERIAL_SURFACES.map(([n]) => [n, '2026-12-03T01:00'])));
Object.assign(ADDED, Object.fromEntries(GPU_FIELDS.map(([n]) => [n, '2026-12-03T02:00'])));
Object.assign(ADDED, Object.fromEntries(FRACTALS.map(([n]) => [n, '2026-12-06T02:30'])));
Object.assign(ADDED, Object.fromEntries(GENERATIVE.map(([n]) => [n, '2026-12-19T20:00'])));
Object.assign(ADDED, Object.fromEntries(INKS.map(([n]) => [n, '2026-12-21T01:45'])));
