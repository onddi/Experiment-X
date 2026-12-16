// Avatars for You (camera): a VRM or GLB character whose head turns with
// yours and whose face copies your expressions, drawn as a picture where your
// face is. three.js and three-vrm load only when an avatar is first shown.
//
// Expressions: MediaPipe's 52 blendshapes (ARKit names). A model with those
// names (a "Perfect Sync" VRM, or a GLB with ARKit morph targets) gets all of
// them; any other VRM gets its standard set (blinks, aa ih ou ee oh, happy,
// angry, sad, surprised), driven from the nearest of the 52.
import type { HeadPose } from './head3d.ts';

type Three = typeof import('three');
type VRMLib = typeof import('@pixiv/three-vrm');
type Lib = { T: Three; V: VRMLib; GLTFLoader: typeof import('three/examples/jsm/loaders/GLTFLoader.js').GLTFLoader };
let lib: Promise<Lib> | null = null;
function load3(): Promise<Lib> {
  // A version deployed while this page was open has new file names, so these
  // fail to load (and come back empty): say so, and try again next time.
  lib ??= Promise.all([import('three'), import('@pixiv/three-vrm'), import('three/examples/jsm/loaders/GLTFLoader.js')]).then(([T, V, G]) => {
    if (!T || !V || !G?.GLTFLoader) throw new Error('STALE');
    return { T, V, GLTFLoader: G.GLTFLoader };
  });
  lib.catch(() => (lib = null));
  return lib;
}

type Model = {
  scene: import('three').Object3D;
  vrm: import('@pixiv/three-vrm').VRM | null;
  head: import('three').Object3D | null; // turns with your head (a VRM's head bone)
  pivot: import('three').Object3D; // turns with your head when there's no head bone
  anchor: import('three').Object3D; // the face's centre, on the head
  faceLen: number; // chin to forehead, in model units
  perfect: boolean; // has the 52 by name
  morphs: { mesh: import('three').Mesh; map: Record<string, number> }[];
  shoulderW: number; // between the upper arms, in model units: 0 when it has no arms to pose
};

let state: 'none' | 'loading' | 'ready' | 'error' = 'none';
let loadedKey = '';
let model: Model | null = null;
let err = '';
let onReady: (() => void) | null = null;
export const avatarState = () => state;
export const avatarError = () => err;
export function avatarOnReady(f: () => void) {
  onReady = f;
}

let R: import('three').WebGLRenderer | null = null;
let scene: import('three').Scene;
let cam: import('three').OrthographicCamera;
let lastT = 0;

// Loads the avatar named key (once); src gives its bytes.
export function avatarLoad(key: string, src: () => Promise<ArrayBuffer>) {
  if (key === loadedKey) return;
  loadedKey = key;
  state = 'loading';
  err = '';
  const mine = key;
  (async () => {
    const L = await load3();
    T3 = L.T;
    const buf = await src();
    if (mine !== loadedKey) return;
    const loader = new L.GLTFLoader();
    loader.register((p) => new L.V.VRMLoaderPlugin(p));
    const gltf = await loader.parseAsync(buf, '');
    if (mine !== loadedKey) return;
    model = setUp(L, gltf);
    state = 'ready';
    onReady?.();
  })().catch((e) => {
    if (mine !== loadedKey) return;
    console.warn('Avatar:', e);
    err = e?.message === 'STALE' || /dynamically imported module|Failed to fetch/i.test(String(e?.message)) ? 'The app was updated while this page was open. Reload the page to load avatars.' : String(e?.message ?? e);
    state = 'error';
    model = null;
    onReady?.();
  });
}

const ARKIT = ['browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthDimpleLeft', 'mouthDimpleRight', 'mouthFrownLeft', 'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthPressLeft', 'mouthPressRight', 'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight', 'tongueOut'];
const lc = (s: string) => s.toLowerCase().replace(/^.*[._:]/, '');
const ARKIT_LC = new Map(ARKIT.map((k) => [k.toLowerCase(), k]));

function setUp(L: Lib, gltf: { scene: import('three').Group; userData: Record<string, unknown> }): Model {
  const { T, V } = L;
  const vrm = (gltf.userData.vrm as import('@pixiv/three-vrm').VRM | undefined) ?? null;
  const root = vrm ? vrm.scene : gltf.scene;
  if (vrm) {
    V.VRMUtils.rotateVRM0(vrm);
    V.VRMUtils.removeUnnecessaryVertices(root);
    // Arms down from the T-pose, so the shoulders sit naturally.
    const h = vrm.humanoid;
    h.getNormalizedBoneNode('leftUpperArm')?.rotation.set(0, 0, -1.2);
    h.getNormalizedBoneNode('rightUpperArm')?.rotation.set(0, 0, 1.2);
    vrm.update(0);
  }
  root.traverse((o) => {
    o.frustumCulled = false;
  });
  const pivot = new T.Group();
  pivot.add(root);
  root.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(root);
  const size = box.getSize(new T.Vector3());
  let head: import('three').Object3D | null = vrm?.humanoid.getNormalizedBoneNode('head') ?? null;
  if (!head) root.traverse((o) => void (!head && /head/i.test(o.name) && !/top|end/i.test(o.name) && (head = o)));
  // Where the face is, and how long: from the eyes where there are eye bones,
  // else from the head bone to the top of the model.
  let centre = new T.Vector3(), faceLen = 0;
  const le = vrm?.humanoid.getRawBoneNode('leftEye'), re = vrm?.humanoid.getRawBoneNode('rightEye');
  if (head) {
    // The face's length from the head's height (the head bone to the top of the hair).
    const hp = (head as import('three').Object3D).getWorldPosition(new T.Vector3());
    const hh = box.max.y - hp.y;
    faceLen = hh * 0.62;
    centre.set(hp.x, hp.y + hh * 0.36, hp.z);
    if (le && re) {
      const a = le.getWorldPosition(new T.Vector3()), b = re.getWorldPosition(new T.Vector3());
      centre.y = (a.y + b.y) / 2 - faceLen * 0.12;
    }
  } else {
    // No head at all (a mask, a bust): the model's front, its height the face.
    faceLen = size.y * 0.8;
    centre = box.getCenter(new T.Vector3());
  }
  if (!(faceLen > 0)) faceLen = Math.max(size.x, size.y, 1e-3);
  const anchor = new T.Object3D();
  const holder = (head as import('three').Object3D | null) ?? pivot;
  holder.add(anchor);
  holder.updateMatrixWorld(true);
  anchor.position.copy(holder.worldToLocal(centre.clone()));
  // A model without a head bone turns about its face.
  if (!head) {
    root.position.sub(centre);
    anchor.position.set(0, 0, 0);
  }
  // Expressions by ARKit name: VRM custom expressions, or a GLB's morph targets.
  let perfect = false;
  const morphs: Model['morphs'] = [];
  if (vrm?.expressionManager) perfect = !!vrm.expressionManager.getExpression('jawOpen') || !!vrm.expressionManager.getExpression('JawOpen');
  if (!vrm) {
    root.traverse((o) => {
      const m = o as import('three').Mesh;
      if (!m.isMesh || !m.morphTargetDictionary || !m.morphTargetInfluences) return;
      const map: Record<string, number> = {};
      for (const [k, i] of Object.entries(m.morphTargetDictionary)) {
        const n = ARKIT_LC.get(lc(k));
        if (n) map[n] = i;
      }
      if (Object.keys(map).length) morphs.push({ mesh: m, map });
    });
    perfect = morphs.length > 0;
  }
  let shoulderW = 0;
  const la = vrm?.humanoid.getNormalizedBoneNode('leftUpperArm'), ra = vrm?.humanoid.getNormalizedBoneNode('rightUpperArm');
  if (la && ra) shoulderW = la.getWorldPosition(new T.Vector3()).distanceTo(ra.getWorldPosition(new T.Vector3()));
  return { scene: pivot, vrm, head, pivot, anchor, faceLen, perfect, morphs, shoulderW };
}

function initRenderer(T: Three) {
  if (R) return;
  const c = document.createElement('canvas');
  R = new T.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: true });
  R.setClearColor(0x000000, 0);
  R.outputColorSpace = T.SRGBColorSpace;
  scene = new T.Scene();
  scene.add(new T.AmbientLight(0xffffff, 1.1));
  const key = new T.DirectionalLight(0xffffff, 2.2);
  key.position.set(-1, 1.4, 2);
  scene.add(key);
  const rim = new T.DirectionalLight(0xffffff, 0.8);
  rim.position.set(1.5, 0.5, -1);
  scene.add(rim);
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
}

const sm = (a: number, b: number) => (a + b) / 2;
// Sets the face: by name where the model has the 52; else the VRM standard set.
function express(m: Model, bl: Record<string, number>, swap: boolean) {
  const b = (k: string) => bl[k] ?? 0;
  // Your left is the avatar's right when you see it as in a mirror.
  const side = (k: string) => (swap ? (k.endsWith('Left') ? k.replace(/Left$/, 'Right') : k.endsWith('Right') ? k.replace(/Right$/, 'Left') : k) : k);
  if (m.vrm?.expressionManager) {
    const em = m.vrm.expressionManager;
    if (m.perfect) {
      for (const k of ARKIT) {
        const v = b(side(k));
        if (em.getExpression(k)) em.setValue(k, v);
        else {
          const K = k[0].toUpperCase() + k.slice(1);
          if (em.getExpression(K)) em.setValue(K, v);
        }
      }
      return;
    }
    const L = swap ? 'Right' : 'Left', Rr = swap ? 'Left' : 'Right';
    const smile = sm(b('mouthSmileLeft'), b('mouthSmileRight'));
    const ooo = b('mouthFunnel'), uuu = b('mouthPucker');
    const set = (k: string, v: number) => em.getExpression(k) && em.setValue(k, Math.max(0, Math.min(1, v)));
    set('blinkLeft', b(`eyeBlink${L}`) * 1.15);
    set('blinkRight', b(`eyeBlink${Rr}`) * 1.15);
    set('aa', b('jawOpen') * 1.3 - ooo * 0.5);
    set('oh', ooo * 1.2);
    set('ou', uuu * 1.2);
    set('ee', sm(b('mouthStretchLeft'), b('mouthStretchRight')) * 1.5);
    set('ih', smile * 0.3);
    set('happy', smile * 1.1);
    set('angry', sm(b('browDownLeft'), b('browDownRight')) * 0.9);
    set('sad', sm(b('mouthFrownLeft'), b('mouthFrownRight')) * 1.3);
    set('surprised', Math.max(0, b('browInnerUp') - 0.25) * 1.2 * sm(b('eyeWideLeft'), b('eyeWideRight')) * 2);
    return;
  }
  for (const { mesh, map } of m.morphs) {
    const inf = mesh.morphTargetInfluences!;
    for (const k in map) inf[map[k]] = b(side(k));
  }
}

// Draws the avatar into out where your face is (pose, as for the 3D head
// shapes) and returns where on screen it goes; null until it has loaded.
export function avatarRender(out: HTMLCanvasElement, pose: HeadPose, blend: Record<string, number>, swap: boolean): { x: number; y: number; s: number } | null {
  if (state !== 'ready' || !model) return null;
  return draw(out, pose, blend, swap);
}

let T3: Three | null = null;
// Your head's turn: screen axes (y down, z away) to the model's (y up, z toward
// you). lean is the spine's tilt the head already has, taken back out.
function turnHead(T: Three, m: Model, pose: HeadPose | null, lean: number | null) {
  let q = new T.Quaternion();
  if (pose) {
    const w = (v: number[]) => new T.Vector3(v[0], -v[1], -v[2]);
    const Uw = w(pose.U).normalize();
    let Rw = w(pose.R);
    Rw.sub(Uw.clone().multiplyScalar(Rw.dot(Uw))).normalize();
    let Fw = new T.Vector3().crossVectors(Rw, Uw);
    // Right and left as you see them: facing you, not away.
    if (Fw.z < 0) (Rw = Rw.negate()), (Fw = new T.Vector3().crossVectors(Rw, Uw));
    q.setFromRotationMatrix(new T.Matrix4().makeBasis(Rw, Uw, Fw));
  }
  if (lean) q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -lean).multiply(q);
  if (m.head && m.vrm) {
    // Most of the turn in the head, a little in the neck.
    const neck = m.vrm.humanoid.getNormalizedBoneNode('neck');
    const part = new T.Quaternion().slerp(q, 0.3);
    if (neck) neck.quaternion.copy(part);
    m.head.quaternion.copy(neck ? part : q);
  } else if (m.head) m.head.quaternion.copy(q);
  else m.pivot.quaternion.copy(q);
}

// Body framing: the arms, legs and lean follow your pose, and the avatar is
// drawn at your size where you are. Joints are screen points by MediaPipe Pose
// index ([x, y, visibility]); the side of the screen picks the limb, so a
// mirrored camera and a plain one both read as a mirror.
export type BodyPose = (number[] | undefined)[];
export const avatarHasBody = () => state === 'ready' && !!model && model.shoulderW > 0;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const bend: Record<string, number> = {};
// Eases a joint's angle toward a, so tracking jitter doesn't shake the limbs.
const ease = (k: string, a: number) => (bend[k] = k in bend ? bend[k] + wrap(a - bend[k]) * 0.5 : a);
const REST: Record<string, number> = { leftUpperArm: -1.2, rightUpperArm: 1.2 };
export function avatarRenderBody(out: HTMLCanvasElement, body: BodyPose, head: HeadPose | null, blend: Record<string, number>, swap: boolean, W: number, H: number): boolean {
  if (!avatarHasBody() || !T3) return false;
  const m = model!, T = T3, h = m.vrm!.humanoid;
  const ok = (i: number) => (body[i]?.[2] ?? 0) > 0.4;
  if (!ok(11) || !ok(12)) return false;
  initRenderer(T);
  if (m.scene.parent !== scene) {
    scene.children.filter((o) => o.userData.avatar).forEach((o) => scene.remove(o));
    m.scene.userData.avatar = true;
    scene.add(m.scene);
  }
  // Your right and left as the screen shows them.
  const [sa, sb] = body[11]![0] > body[12]![0] ? [11, 12] : [12, 11];
  const P = (i: number) => body[i]!;
  const ang = (i: number, j: number) => Math.atan2(-(P(j)[1] - P(i)[1]), P(j)[0] - P(i)[0]);
  const lean = ease('lean', ang(sb, sa));
  const set = (bone: string, z: number | null) => {
    const n = h.getNormalizedBoneNode(bone as 'head');
    if (n) n.rotation.set(0, 0, z === null ? (REST[bone] ?? 0) : z);
    if (z === null) delete bend[bone];
  };
  set('spine', lean);
  // An arm: the upper arm from its rest direction (out to its side), the
  // forearm relative to it. A limb not in view hangs at rest.
  const limb = (up: string, low: string, a: number, b: number, c: number, rest: number, parent: number) => {
    if (!ok(a) || !ok(b)) return set(up, null), set(low, null);
    const u = ang(a, b);
    set(up, ease(up, wrap(u - rest - parent)));
    set(low, ok(c) ? ease(low, wrap(ang(b, c) - u)) : null);
  };
  // Screen right is the avatar's left (+x), seen from the front.
  const right = sa === 11;
  limb('leftUpperArm', 'leftLowerArm', sa, right ? 13 : 14, right ? 15 : 16, 0, lean);
  limb('rightUpperArm', 'rightLowerArm', sb, right ? 14 : 13, right ? 16 : 15, Math.PI, lean);
  const [ha, hb] = right ? [23, 24] : [24, 23];
  limb('leftUpperLeg', 'leftLowerLeg', ha, right ? 25 : 26, right ? 27 : 28, -Math.PI / 2, 0);
  limb('rightUpperLeg', 'rightLowerLeg', hb, right ? 26 : 25, right ? 28 : 27, -Math.PI / 2, 0);
  turnHead(T, m, head, lean);
  express(m, blend, swap);
  const now = performance.now();
  const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 1 / 30;
  lastT = now;
  m.vrm!.update(dt);
  m.scene.updateMatrixWorld(true);
  // Scale and place: its shoulders on yours.
  const la = h.getNormalizedBoneNode('leftUpperArm')!.getWorldPosition(new T.Vector3());
  const ra = h.getNormalizedBoneNode('rightUpperArm')!.getWorldPosition(new T.Vector3());
  const A = la.add(ra).multiplyScalar(0.5);
  const sw = Math.hypot(P(sa)[0] - P(sb)[0], P(sa)[1] - P(sb)[1]);
  if (sw < 8) return false;
  // Pixels per model unit: between matching your shoulders and matching your
  // face, so a big-headed character doesn't swamp you and a small one isn't lost.
  const s = head ? Math.sqrt((sw / m.shoulderW) * (head.L / m.faceLen)) : sw / m.shoulderW;
  const smx = (P(sa)[0] + P(sb)[0]) / 2, smy = (P(sa)[1] + P(sb)[1]) / 2;
  const cx = A.x + (W / 2 - smx) / s, cy = A.y - (H / 2 - smy) / s;
  cam.left = -W / 2 / s;
  cam.right = W / 2 / s;
  cam.top = H / 2 / s;
  cam.bottom = -H / 2 / s;
  cam.position.set(cx, cy, A.z + 20 * m.faceLen);
  cam.near = 0.01 * m.faceLen;
  cam.far = 60 * m.faceLen;
  cam.lookAt(cx, cy, A.z);
  cam.updateProjectionMatrix();
  const k = Math.min(1, 720 / Math.max(W, H));
  const NW = Math.max(16, Math.round(W * k)), NH = Math.max(16, Math.round(H * k));
  if (R!.domElement.width !== NW || R!.domElement.height !== NH) R!.setSize(NW, NH, false);
  R!.render(scene, cam);
  if (out.width !== NW || out.height !== NH) (out.width = NW), (out.height = NH);
  const g = out.getContext('2d')!;
  g.clearRect(0, 0, NW, NH);
  g.drawImage(R!.domElement, 0, 0);
  return true;
}
// Back to the head framing: limbs at rest.
function restBody(m: Model) {
  if (!m.vrm) return;
  for (const b of ['spine', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg']) {
    const n = m.vrm.humanoid.getNormalizedBoneNode(b as 'head');
    if (n) n.rotation.set(0, 0, REST[b] ?? 0);
    delete bend[b];
  }
  delete bend.lean;
}
function draw(out: HTMLCanvasElement, pose: HeadPose, blend: Record<string, number>, swap: boolean) {
  const m = model!;
  if (!T3) return null;
  const T = T3;
  initRenderer(T);
  if (m.scene.parent !== scene) {
    scene.children.filter((o) => o.userData.avatar).forEach((o) => scene.remove(o));
    m.scene.userData.avatar = true;
    scene.add(m.scene);
  }
  if (Object.keys(bend).length) restBody(m);
  turnHead(T, m, pose, null);
  express(m, blend, swap);
  const now = performance.now();
  const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 1 / 30;
  lastT = now;
  m.vrm?.update(dt);
  m.scene.updateMatrixWorld(true);
  const a = m.anchor.getWorldPosition(new T.Vector3());
  // The picture: 3.4 face lengths across, a little above the face's centre.
  const side = pose.L * 3.4;
  const half = (m.faceLen * 3.4) / 2;
  const up = m.faceLen * 0.25;
  cam.left = -half;
  cam.right = half;
  cam.top = half;
  cam.bottom = -half;
  cam.position.set(a.x, a.y + up, a.z + 20 * m.faceLen);
  cam.near = 0.01 * m.faceLen;
  cam.far = 60 * m.faceLen;
  cam.lookAt(a.x, a.y + up, a.z);
  cam.updateProjectionMatrix();
  const N = Math.max(64, Math.min(512, Math.round(side)));
  if (R!.domElement.width !== N) R!.setSize(N, N, false);
  R!.render(scene, cam);
  if (out.width !== N) (out.width = N), (out.height = N);
  const g = out.getContext('2d')!;
  g.clearRect(0, 0, N, N);
  g.drawImage(R!.domElement, 0, 0);
  // The body fades out below the shoulders, rather than stopping at the edge.
  g.globalCompositeOperation = 'destination-out';
  const fade = g.createLinearGradient(0, N * 0.72, 0, N);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = fade;
  g.fillRect(0, N * 0.72, N, N * 0.28);
  g.globalCompositeOperation = 'source-over';
  const ox = pose.cx - side / 2;
  const oy = pose.cy - side / 2 - pose.L * 0.25;
  return { x: ox, y: oy, s: side };
}
