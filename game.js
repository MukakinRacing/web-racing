import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// === 1. シーン・カメラ・レンダラー（iPad第7世代向けに軽量設定） ===
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87b7e8);
scene.fog = new THREE.Fog(0x87b7e8, 120, 420);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 600);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // iPad第7世代の負荷軽減
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xffffff, 0x445544, 1.1);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff8eb, 1.8);
dirLight.position.set(60, 100, 50);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024); // iPad向けに1024x1024
scene.add(dirLight);

// === 2. オリジナルコース生成（高低差＋ヘアピン＋高速S字の閉ループ） ===
const controlPoints = [
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0, 0, -90),
  new THREE.Vector3(35, 2.5, -175),
  new THREE.Vector3(105, 4.0, -210),
  new THREE.Vector3(165, 1.5, -165),
  new THREE.Vector3(145, 0.5, -95),
  new THREE.Vector3(85, -1.0, -65),
  new THREE.Vector3(115, 1.0, 15),
  new THREE.Vector3(65, 2.0, 75),
  new THREE.Vector3(10, 0.5, 65)
];
const trackCurve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
const ROAD_WIDTH = 13.0; // コース幅（m）

// 周囲のグラウンド
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(900, 900),
  new THREE.MeshStandardMaterial({ color: 0x3b6e3c, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -3.0;
ground.receiveShadow = true;
scene.add(ground);

// 路面・縁石メッシュの構築
function buildTrackMesh() {
  const segments = 260;
  const positions = [];
  const colors = [];
  const indices = [];

  const cAsphalt = new THREE.Color(0x2a2d34);
  const cCurbRed = new THREE.Color(0xd62828);
  const cCurbWhite = new THREE.Color(0xf1faee);
  const cGravel = new THREE.Color(0x8d7b68);

  const halfW = ROAD_WIDTH * 0.5;
  const curbW = 1.1;
  const runOffW = 6.0;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = trackCurve.getPointAt(t);
    const tangent = trackCurve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();

    // 横断方向の断面（左ランオフ -> 左縁石 -> アスファルト -> 右縁石 -> 右ランオフ）
    const profile = [
      { x: -(halfW + curbW + runOffW), col: cGravel },
      { x: -(halfW + curbW), col: cGravel },
      { x: -halfW, col: (i % 4 < 2) ? cCurbRed : cCurbWhite },
      { x: -halfW + 0.15, col: cAsphalt },
      { x: 0, col: cAsphalt },
      { x: halfW - 0.15, col: cAsphalt },
      { x: halfW, col: (i % 4 < 2) ? cCurbRed : cCurbWhite },
      { x: halfW + curbW, col: cGravel },
      { x: halfW + curbW + runOffW, col: cGravel }
    ];

    for (const p of profile) {
      const v = pt.clone().addScaledVector(right, p.x);
      positions.push(v.x, v.y, v.z);
      colors.push(p.col.r, p.col.g, p.col.b);
    }

    if (i < segments) {
      const cols = profile.length;
      const base = i * cols;
      const next = (i + 1) * cols;
      for (let c = 0; c < cols - 1; c++) {
        const a = base + c;
        const b = base + c + 1;
        const d = next + c;
        const e = next + c + 1;
        indices.push(a, d, b, b, d, e);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 })
  );
  mesh.receiveShadow = true;
  scene.add(mesh);

  // スタート/フィニッシュラインのゲート
  const startPt = trackCurve.getPointAt(0);
  const startTan = trackCurve.getTangentAt(0).normalize();
  const gate = new THREE.Mesh(
    new THREE.BoxGeometry(ROAD_WIDTH, 0.06, 1.4),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  gate.position.copy(startPt).add(new THREE.Vector3(0, 0.03, 0));
  gate.lookAt(startPt.clone().add(startTan));
  scene.add(gate);
}
buildTrackMesh();

// === 3. Porsche 992 GT3 R (GLB + Draco) の読み込みとパーツ取得 ===
const carRoot = new THREE.Group();
scene.add(carRoot);

const wheels = {
  lf: null,
  rf: null,
  lr: null,
  rr: null
};

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://unpkg.com/three@0.169.0/examples/jsm/libs/draco/');

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

const statusEl = document.getElementById('status');
gltfLoader.load(
  './porsche_992_gt3_r.glb', // リポジトリ内のファイル名に合わせて変更可
  (gltf) => {
    const model = gltf.scene;
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      // 添付GLTFのノード名に対応
      if (obj.name.startsWith('WHEEL_LF')) wheels.lf = obj;
      if (obj.name.startsWith('WHEEL_RF')) wheels.rf = obj;
      if (obj.name.startsWith('WHEEL_LR')) wheels.lr = obj;
      if (obj.name.startsWith('WHEEL_RR')) wheels.rr = obj;
    });
    carRoot.add(model);
    statusEl.textContent = '992 GT3 R Ready (WASD / Arrows or Touch)';
  },
  undefined,
  (err) => {
    console.error(err);
    statusEl.textContent = 'GLB load error (check filename & Draco path)';
  }
);

// === 4. 入力管理（キーボード + iPadタッチ） ===
const input = { throttle: 0, brake: 0, steer: 0 };
const keys = new Set();
window.addEventListener('keydown', (e) => keys.add(e.code));
window.addEventListener('keyup', (e) => keys.delete(e.code));

function bindHoldButton(id, onPress, onRelease) {
  const el = document.getElementById(id);
  const start = (e) => { e.preventDefault(); onPress(); };
  const end = (e) => { e.preventDefault(); onRelease(); };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointerleave', end);
  el.addEventListener('pointercancel', end);
}
bindHoldButton('btn-throttle', () => (input.throttle = 1), () => (input.throttle = 0));
bindHoldButton('btn-brake', () => (input.brake = 1), () => (input.brake = 0));
bindHoldButton('btn-left', () => (input.steer = -1), () => (input.steer = 0));
bindHoldButton('btn-right', () => (input.steer = 1), () => (input.steer = 0));

function updateInput() {
  let kThrottle = (keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0;
  let kBrake = (keys.has('KeyS') || keys.has('ArrowDown')) ? 1 : 0;
  let kSteer = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) kSteer -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) kSteer += 1;

  if (kThrottle || kBrake || kSteer !== 0) {
    input.throttle = kThrottle;
    input.brake = kBrake;
    input.steer = kSteer;
  }
}

// === 5. リアル寄り車両物理（横滑り・ダウンフォース・路面グリップ・ピッチ/ロール） ===
const car = {
  pos: trackCurve.getPointAt(0).clone().add(new THREE.Vector3(0, 0.05, 0)),
  vel: new THREE.Vector3(0, 0, 0),
  yaw: 0,
  yawRate: 0,
  steerAngle: 0,
  wheelSpin: 0,
  pitch: 0,
  roll: 0,
  mass: 1265, // GT3クラス目安 (kg)
  maxSpeed: 74, // 約266 km/h (m/s)
  engineForce: 10500,
  brakeForce: 16500
};

// 初期向きをコース接線に合わせる
{
  const tan0 = trackCurve.getTangentAt(0).normalize();
  car.yaw = Math.atan2(tan0.x, tan0.z);
}

// 最も近いコース中心点と路面高さを取得
function sampleTrack(pos) {
  let bestT = 0;
  let bestDistSq = Infinity;
  const samples = 240;
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const p = trackCurve.getPointAt(t);
    const dx = p.x - pos.x;
    const dz = p.z - pos.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestT = t;
    }
  }
  const center = trackCurve.getPointAt(bestT);
  const lateralOffset = Math.hypot(pos.x - center.x, pos.z - center.z);
  const halfW = ROAD_WIDTH * 0.5;

  let grip = 1.0;
  let dragAdd = 0.0;
  let surfaceName = 'ASPHALT';

  if (lateralOffset > halfW + 1.1) {
    grip = 0.62;
    dragAdd = 1.8;
    surfaceName = 'GRAVEL (OFF-TRACK)';
  } else if (lateralOffset > halfW) {
    grip = 0.88;
    dragAdd = 0.25;
    surfaceName = 'CURB';
  }
  return { y: center.y, grip, dragAdd, surfaceName, t: bestT };
}

// ラップ計測
let lap = 1;
let lapTime = 0;
let bestLap = null;
let prevT = 0;

const speedEl = document.getElementById('speed');
const gearEl = document.getElementById('gear');
const surfaceEl = document.getElementById('surface');
const lapEl = document.getElementById('lap');

function stepPhysics(dt) {
  updateInput();

  const trackInfo = sampleTrack(car.pos);

  // ステアリング応答（高速域ほど切れ角を抑制して安定感を出す）
  const speed = car.vel.length();
  const speedFactor = Math.max(0.32, 1.0 - speed / 95);
  const targetSteer = input.steer * 0.46 * speedFactor;
  car.steerAngle = THREE.MathUtils.lerp(car.steerAngle, targetSteer, Math.min(1, dt * 11));

  // 車体ローカル座標の前後・左右ベクトル
  const forward = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
  const right = new THREE.Vector3(Math.cos(car.yaw), 0, -Math.sin(car.yaw));

  const vForward = car.vel.dot(forward);
  const vRight = car.vel.dot(right);

  // 空気抵抗 + GT3ダウンフォース（速度の2乗に比例してグリップ向上）
  const downforceGripBonus = Math.min(0.35, (speed * speed) * 0.000055);
  const effectiveGrip = (trackInfo.grip + downforceGripBonus);

  // 駆動力・制動力
  let longForce = 0;
  if (input.throttle > 0 && speed < car.maxSpeed) {
    longForce += input.throttle * car.engineForce * effectiveGrip;
  }
  if (input.brake > 0) {
    if (vForward > 0.5) {
      longForce -= input.brake * car.brakeForce * effectiveGrip;
    } else {
      longForce -= input.brake * car.engineForce * 0.55; // バック
    }
  }

  // 空気抵抗・転がり抵抗
  const airDrag = 0.42 * speed * speed + trackInfo.dragAdd * speed * 12;
  const rollingDrag = 140 * Math.sign(vForward);

  // 横方向タイヤグリップ（スリップ角に応じた横力）
  const lateralStiffness = 26.0 * effectiveGrip;
  const latForce = -vRight * lateralStiffness * car.mass * 0.12;

  // 加速度・速度更新
  const accelForward = (longForce - airDrag * Math.sign(vForward || 1) - rollingDrag) / car.mass;
  const nextVForward = vForward + accelForward * dt;
  const nextVRight = vRight + (latForce / car.mass) * dt;

  // 横滑り時のヨーレート（車体の向き変化）
  const turnSign = nextVForward >= -0.1 ? 1 : -1;
  const speedTurnFactor = Math.min(1.0, Math.abs(nextVForward) / 6.0);
  const targetYawRate = car.steerAngle * Math.abs(nextVForward) * 0.24 * turnSign * speedTurnFactor;
  const slipYaw = THREE.MathUtils.clamp(-nextVRight * 0.045, -0.6, 0.6);

  car.yawRate = THREE.MathUtils.lerp(car.yawRate, targetYawRate + slipYaw, Math.min(1, dt * 10));
  car.yaw += car.yawRate * dt;

  const newForward = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
  const newRight = new THREE.Vector3(Math.cos(car.yaw), 0, -Math.sin(car.yaw));
  car.vel.copy(newForward).multiplyScalar(nextVForward).addScaledVector(newRight, nextVRight);

  // 位置・路面高さ追従
  car.pos.addScaledVector(car.vel, dt);
  const nextTrack = sampleTrack(car.pos);
  car.pos.y = THREE.MathUtils.lerp(car.pos.y, nextTrack.y + 0.02, Math.min(1, dt * 18));

  // 視覚的なピッチ（加減速）・ロール（旋回）
  const targetPitch = THREE.MathUtils.clamp(-accelForward * 0.012, -0.06, 0.06);
  const targetRoll = THREE.MathUtils.clamp(-nextVRight * 0.018, -0.08, 0.08);
  car.pitch = THREE.MathUtils.lerp(car.pitch, targetPitch, Math.min(1, dt * 8));
  car.roll = THREE.MathUtils.lerp(car.roll, targetRoll, Math.min(1, dt * 8));

  // タイヤ回転・切れ角の反映（モデルの軸向きに合わせて符号調整が必要な場合があります）
  car.wheelSpin += (nextVForward / 0.34) * dt;
  if (wheels.lf) {
    wheels.lf.rotation.y = -car.steerAngle;
    wheels.lf.rotation.x = car.wheelSpin;
  }
  if (wheels.rf) {
    wheels.rf.rotation.y = -car.steerAngle;
    wheels.rf.rotation.x = car.wheelSpin;
  }
  if (wheels.lr) wheels.lr.rotation.x = car.wheelSpin;
  if (wheels.rr) wheels.rr.rotation.x = car.wheelSpin;

  carRoot.position.copy(car.pos);
  carRoot.rotation.order = 'YXZ';
  carRoot.rotation.y = car.yaw;
  carRoot.rotation.x = car.pitch;
  carRoot.rotation.z = car.roll;

  // ラップタイム計測
  lapTime += dt;
  if (prevT > 0.85 && nextTrack.t < 0.15 && speed > 10) {
    if (bestLap === null || lapTime < bestLap) bestLap = lapTime;
    lap += 1;
    lapTime = 0;
  }
  prevT = nextTrack.t;

  // HUD更新
  const kmh = Math.round(speed * 3.6);
  speedEl.textContent = kmh;
  gearEl.textContent = kmh < 5 ? 'N' : Math.min(6, Math.floor(kmh / 42) + 1);
  surfaceEl.textContent = `SURFACE: ${nextTrack.surfaceName}`;
  lapEl.textContent =
    `LAP: ${lap} | TIME: ${lapTime.toFixed(2)}s | BEST: ${bestLap !== null ? bestLap.toFixed(2) + 's' : '--.--s'}`;

  // チェイスカメラ追従
  const camOffset = new THREE.Vector3(0, 3.2, -7.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.yaw);
  const desiredCamPos = car.pos.clone().add(camOffset);
  camera.position.lerp(desiredCamPos, Math.min(1, dt * 7.5));
  camera.lookAt(car.pos.clone().addScaledVector(newForward, 8).add(new THREE.Vector3(0, 1.1, 0)));
}

// === 6. メインループ ===
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  stepPhysics(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
