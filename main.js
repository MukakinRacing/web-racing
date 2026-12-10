import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// ==========================================
// 1. iPad第7世代向け最適化レンダラー＆シーン構築
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x88b4dc);
scene.fog = new THREE.FogExp2(0x88b4dc, 0.0014);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 900);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});
// iPad第7世代のRetina解像度によるGPU負荷・メモリ不足を防ぐため上限を1.5に設定
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap; // 軽量シャドウ
container.appendChild(renderer.domElement);

// ライティング（環境光＋太陽光）
const hemiLight = new THREE.HemisphereLight(0xdceeff, 0x3b4238, 1.3);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.4);
dirLight.position.set(120, 180, 90);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
dirLight.shadow.camera.near = 10;
dirLight.shadow.camera.far = 500;
const d = 140;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
scene.add(dirLight);

// ==========================================
// 2. オリジナル・テクニカルサーキット生成
// ==========================================
const trackPoints = [
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(0, 0, 160),      // ホームストレート
  new THREE.Vector3(35, 2, 260),     // 1コーナー（高速右）
  new THREE.Vector3(140, 6, 300),    // 上り区間
  new THREE.Vector3(240, 10, 240),   // ヘアピン進入
  new THREE.Vector3(220, 8, 140),    // タイト右
  new THREE.Vector3(130, 4, 110),    // S字1
  new THREE.Vector3(140, 2, 10),     // S字2
  new THREE.Vector3(230, 0, -60),    // バックストレート入口
  new THREE.Vector3(210, -2, -210),  // 高速バックストレート
  new THREE.Vector3(90, -2, -260),   // シケイン前ブレーキング
  new THREE.Vector3(40, 0, -190),    // シケイン
  new THREE.Vector3(-30, 0, -140),   // 最終コーナー手前
  new THREE.Vector3(-15, 0, -60)     // 最終コーナー立ち上がり
];

const trackCurve = new THREE.CatmullRomCurve3(trackPoints, true, 'catmullrom', 0.4);
const TRACK_WIDTH = 16;
const SEGMENTS = 480;

function buildTrack() {
  const roadGeo = new THREE.BufferGeometry();
  const kerbGeo = new THREE.BufferGeometry();
  const roadVerts = [], roadUVs = [], roadIndices = [];
  const kerbVerts = [], kerbColors = [], kerbIndices = [];

  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;
    const pt = trackCurve.getPointAt(t);
    const tangent = trackCurve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();

    const pL = pt.clone().addScaledVector(right, -TRACK_WIDTH / 2);
    const pR = pt.clone().addScaledVector(right, TRACK_WIDTH / 2);
    roadVerts.push(pL.x, pL.y + 0.02, pL.z, pR.x, pR.y + 0.02, pR.z);
    roadUVs.push(0, t * 80, 1, t * 80);

    const kL = pt.clone().addScaledVector(right, -TRACK_WIDTH / 2 - 1.3);
    const kR = pt.clone().addScaledVector(right, TRACK_WIDTH / 2 + 1.3);
    kerbVerts.push(kL.x, kL.y + 0.01, kL.z, kR.x, kR.y + 0.01, kR.z);

    const isRed = Math.floor(i / 2) % 2 === 0;
    const c = isRed ? [0.85, 0.12, 0.12] : [0.95, 0.95, 0.95];
    kerbColors.push(...c, ...c);

    if (i < SEGMENTS) {
      const idx = i * 2;
      roadIndices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
      kerbIndices.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
    }
  }

  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUVs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2b2e33';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 35 + Math.random() * 25;
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  ctx.fillStyle = '#cccccc';
  ctx.fillRect(8, 0, 6, 256);
  ctx.fillRect(242, 0, 6, 256);

  const roadTex = new THREE.CanvasTexture(canvas);
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;

  const roadMesh = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85, metalness: 0.05 })
  );
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  kerbGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbVerts, 3));
  kerbGeo.setAttribute('color', new THREE.Float32BufferAttribute(kerbColors, 3));
  kerbGeo.setIndex(kerbIndices);
  kerbGeo.computeVertexNormals();
  const kerbMesh = new THREE.Mesh(
    kerbGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })
  );
  kerbMesh.receiveShadow = true;
  scene.add(kerbMesh);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1600),
    new THREE.MeshStandardMaterial({ color: 0x3b5933, roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -3.5;
  ground.receiveShadow = true;
  scene.add(ground);

  const startPt = trackCurve.getPointAt(0);
  const gate = new THREE.Mesh(
    new THREE.BoxGeometry(TRACK_WIDTH + 4, 0.6, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x1a1e26 })
  );
  gate.position.set(startPt.x, startPt.y + 5.5, startPt.z);
  scene.add(gate);
}
buildTrack();

// ==========================================
// 3. GLB（PorscheGT3Rrexy）の読み込みとパーツバインド
// ==========================================
const carRoot = new THREE.Group();
const chassisPivot = new THREE.Group();
carRoot.add(chassisPivot);
scene.add(carRoot);

const carParts = {
  wheelSteerLF: null,
  wheelSteerRF: null,
  spinLF: [],
  spinRF: [],
  spinLR: [],
  spinRR: [],
  blurRims: [],
  staticRims: [],
  brakeLights: []
};

function centerAndPivotGroup(targetNode) {
  if (!targetNode) return null;
  const box = new THREE.Box3().setFromObject(targetNode);
  if (box.isEmpty()) return targetNode;
  const center = box.getCenter(new THREE.Vector3());
  targetNode.parent.worldToLocal(center);

  const pivot = new THREE.Group();
  pivot.position.copy(center);
  targetNode.parent.add(pivot);
  pivot.add(targetNode);
  targetNode.position.sub(center);
  return pivot;
}

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

const barEl = document.getElementById('bar');
const statusEl = document.getElementById('load-status');

gltfLoader.load(
  './PorscheGT3Rrexy.glb',
  (gltf) => {
    const model = gltf.scene;

    const initBox = new THREE.Box3().setFromObject(model);
    const size = initBox.getSize(new THREE.Vector3());
    const scaleFactor = 4.62 / Math.max(size.x, size.z);
    model.scale.setScalar(scaleFactor);

    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y = -scaledBox.min.y;

    chassisPivot.add(model);

    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        if (obj.material && obj.material.name && obj.material.name.includes('Emissive_Light_Rear')) {
          carParts.brakeLights.push(obj.material);
        }
      }

      if (obj.name === 'WHEEL_LF_3') carParts.wheelSteerLF = obj;
      if (obj.name === 'WHEEL_RF_36') carParts.wheelSteerRF = obj;

      if (['GEO_TIRE_LF_12', 'RIM_LF_9', 'RIM_BLUR_LF_4', 'DISC_LF_111'].includes(obj.name)) {
        carParts.spinLF.push(obj);
      }
      if (['GEO_TIRE_RF_45', 'RIM_RF_42', 'RIM_BLUR_RF_37', 'DISC_RF_117'].includes(obj.name)) {
        carParts.spinRF.push(obj);
      }
      if (['GEO_TIRE_LR_23', 'RIM_LR_20', 'RIM_BLUR_LR_15', 'DISC_LR_114'].includes(obj.name)) {
        carParts.spinLR.push(obj);
      }
      if (['GEO_TIRE_RR_34', 'RIM_RR_31', 'RIM_BLUR_RR_26', 'DISC_RR_120'].includes(obj.name)) {
        carParts.spinRR.push(obj);
      }

      if (obj.name.startsWith('RIM_BLUR_')) carParts.blurRims.push(obj);
      if (
        obj.name.startsWith('GEO_RIM_STATIC_') ||
        obj.name.startsWith('RIM_LF_') ||
        obj.name.startsWith('RIM_RF_') ||
        obj.name.startsWith('RIM_LR_') ||
        obj.name.startsWith('RIM_RR_')
      ) {
        carParts.staticRims.push(obj);
      }
    });

    if (carParts.wheelSteerLF) carParts.wheelSteerLF = centerAndPivotGroup(carParts.wheelSteerLF);
    if (carParts.wheelSteerRF) carParts.wheelSteerRF = centerAndPivotGroup(carParts.wheelSteerRF);
    carParts.spinLF = carParts.spinLF.map(centerAndPivotGroup).filter(Boolean);
    carParts.spinRF = carParts.spinRF.map(centerAndPivotGroup).filter(Boolean);
    carParts.spinLR = carParts.spinLR.map(centerAndPivotGroup).filter(Boolean);
    carParts.spinRR = carParts.spinRR.map(centerAndPivotGroup).filter(Boolean);

    document.getElementById('loader').style.opacity = '0';
    setTimeout(() => document.getElementById('loader').remove(), 400);
    resetCarToStart();
  },
  (xhr) => {
    if (xhr.total > 0) {
      const pct = Math.round((xhr.loaded / xhr.total) * 100);
      barEl.style.width = pct + '%';
      statusEl.textContent = `PorscheGT3Rrexy 読込中... ${pct}%`;
    }
  },
  (err) => {
    statusEl.textContent = 'エラー: PorscheGT3Rrexy.glb が見つかりません。リポジトリを確認してください。';
    console.error(err);
  }
);

// ==========================================
// 4. リアル車両物理シミュレーション（GT3スペック）
// ==========================================
const carState = {
  pos: new THREE.Vector3(0, 0, 5),
  vel: new THREE.Vector3(0, 0, 0),
  heading: 0,
  yawRate: 0,
  steerAngle: 0,
  rpm: 1500,
  gear: 1,
  wheelSpinAngle: 0,
  pitch: 0,
  roll: 0,
  latG: 0,
  lonG: 0
};

const SPEC = {
  mass: 1250,
  wheelbase: 2.459,
  tireRadius: 0.34,
  maxSteerDeg: 26,
  gearRatios: [0, 2.95, 2.15, 1.68, 1.36, 1.13, 0.96],
  finalDrive: 3.44,
  redline: 9200,
  idleRpm: 1400,
  dragCoeff: 0.38,
  downforceCoeff: 1.65
};

const input = { left: false, right: false, gas: false, brake: false };

function bindTouchBtn(id, key) {
  const el = document.getElementById(id);
  const on = (e) => { e.preventDefault(); input[key] = true; el.classList.add('active'); };
  const off = (e) => { e.preventDefault(); input[key] = false; el.classList.remove('active'); };
  el.addEventListener('touchstart', on, { passive: false });
  el.addEventListener('touchend', off, { passive: false });
  el.addEventListener('touchcancel', off, { passive: false });
  el.addEventListener('mousedown', on);
  window.addEventListener('mouseup', off);
}
bindTouchBtn('btn-left', 'left');
bindTouchBtn('btn-right', 'right');
bindTouchBtn('btn-gas', 'gas');
bindTouchBtn('btn-brake', 'brake');

window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a') input.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd') input.right = true;
  if (e.key === 'ArrowUp' || e.key === 'w') input.gas = true;
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === ' ') input.brake = true;
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a') input.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd') input.right = false;
  if (e.key === 'ArrowUp' || e.key === 'w') input.gas = false;
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === ' ') input.brake = false;
});

let lapStartTime = performance.now();
let bestLapMs = null;
let lastProgress = 0;

function getTrackInfo(pos) {
  let minDistSq = Infinity;
  let bestT = 0;
  for (let i = 0; i < 80; i++) {
    const t = i / 80;
    const p = trackCurve.getPointAt(t);
    const dSq = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
    if (dSq < minDistSq) { minDistSq = dSq; bestT = t; }
  }
  for (let i = -5; i <= 5; i++) {
    const t = (bestT + i / 480 + 1) % 1;
    const p = trackCurve.getPointAt(t);
    const dSq = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
    if (dSq < minDistSq) { minDistSq = dSq; bestT = t; }
  }
  const closestPt = trackCurve.getPointAt(bestT);
  const distFromCenter = Math.sqrt(minDistSq);
  return { t: bestT, height: closestPt.y, offTrack: distFromCenter > TRACK_WIDTH / 2 + 1.2 };
}

function resetCarToStart() {
  const p0 = trackCurve.getPointAt(0.005);
  const tan = trackCurve.getTangentAt(0.005);
  carState.pos.set(p0.x, p0.y, p0.z);
  carState.vel.set(0, 0, 0);
  carState.heading = Math.atan2(tan.x, tan.z);
  carState.yawRate = 0;
  carState.gear = 1;
  carState.rpm = SPEC.idleRpm;
  lapStartTime = performance.now();
  lastProgress = 0.005;
}
document.getElementById('btn-reset').addEventListener('click', resetCarToStart);

let cameraMode = 0;
document.getElementById('btn-cam').addEventListener('click', () => {
  cameraMode = (cameraMode + 1) % 3;
});

// ==========================================
// 5. メイン物理＆描画ループ
// ==========================================
let lastTime = performance.now();

function updatePhysics(dt) {
  const trackInfo = getTrackInfo(carState.pos);

  if (lastProgress > 0.9 && trackInfo.t < 0.1) {
    const lapMs = performance.now() - lapStartTime;
    if (lapMs > 5000 && (bestLapMs === null || lapMs < bestLapMs)) {
      bestLapMs = lapMs;
      document.getElementById('best-time').textContent = formatTime(bestLapMs);
    }
    lapStartTime = performance.now();
  }
  lastProgress = trackInfo.t;

  const forward = new THREE.Vector3(Math.sin(carState.heading), 0, Math.cos(carState.heading));
  const right = new THREE.Vector3(Math.cos(carState.heading), 0, -Math.sin(carState.heading));
  const vLon = carState.vel.dot(forward);
  const vLat = carState.vel.dot(right);
  const speedMs = Math.hypot(vLon, vLat);
  const speedKmh = speedMs * 3.6;

  const targetSteerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const speedFactor = Math.max(0.28, 1.0 - speedKmh / 310);
  const maxSteerRad = THREE.MathUtils.degToRad(SPEC.maxSteerDeg) * speedFactor;
  const steerSpeed = targetSteerInput !== 0 ? 3.2 : 5.5;
  carState.steerAngle = THREE.MathUtils.lerp(
    carState.steerAngle,
    targetSteerInput * maxSteerRad,
    Math.min(1, steerSpeed * dt)
  );

  const wheelRpm = (Math.abs(vLon) / (2 * Math.PI * SPEC.tireRadius)) * 60;
  const calcRpm = wheelRpm * SPEC.gearRatios[carState.gear] * SPEC.finalDrive;
  carState.rpm = Math.max(SPEC.idleRpm, Math.min(SPEC.redline, calcRpm));

  if (carState.rpm > 8650 && carState.gear < 6 && input.gas) {
    carState.gear++;
  } else if (carState.rpm < 4300 && carState.gear > 1) {
    carState.gear--;
  }

  const rpmNorm = carState.rpm / SPEC.redline;
  const torqueCurve = 0.72 + 0.35 * Math.sin(rpmNorm * Math.PI);
  const engineForce = input.gas
    ? (5600 * torqueCurve * SPEC.gearRatios[carState.gear] * SPEC.finalDrive) / 8.5
    : 0;

  const brakeForce = input.brake ? (vLon > 0.5 ? 18500 : -4500) : 0;
  const aeroDrag = SPEC.dragCoeff * vLon * Math.abs(vLon);
  const rollingRes = (trackInfo.offTrack ? 1800 : 260) * Math.sign(vLon || 1) * Math.min(1, speedMs);
  const engineBrake = !input.gas && vLon > 1 ? 650 : 0;

  const netLonForce = engineForce - brakeForce - aeroDrag - rollingRes - engineBrake;
  const lonAccel = netLonForce / SPEC.mass;

  const downforce = SPEC.downforceCoeff * speedMs * speedMs;
  const totalVerticalLoad = SPEC.mass * 9.81 + downforce;
  const mu = trackInfo.offTrack ? 0.68 : 1.38;
  const maxLatForce = totalVerticalLoad * mu;

  const turnRadius = SPEC.wheelbase / Math.tan(carState.steerAngle || 0.0001);
  const targetYawRate = Math.abs(carState.steerAngle) > 0.001 ? (vLon / turnRadius) : 0;
  const desiredLatAccel = vLon * targetYawRate;
  const clampedLatAccel = THREE.MathUtils.clamp(desiredLatAccel, -maxLatForce / SPEC.mass, maxLatForce / SPEC.mass);

  const latGripForce = THREE.MathUtils.clamp(-vLat * 11500, -maxLatForce * 0.85, maxLatForce * 0.85);

  const newVLon = vLon + lonAccel * dt;
  const newVLat = vLat + (latGripForce / SPEC.mass) * dt;
  carState.yawRate = THREE.MathUtils.lerp(carState.yawRate, clampedLatAccel / (Math.max(4, Math.abs(vLon))), 10 * dt);
  carState.heading += carState.yawRate * dt;

  const nextForward = new THREE.Vector3(Math.sin(carState.heading), 0, Math.cos(carState.heading));
  const nextRight = new THREE.Vector3(Math.cos(carState.heading), 0, -Math.sin(carState.heading));
  carState.vel.copy(nextForward).multiplyScalar(newVLon).addScaledVector(nextRight, newVLat);

  carState.pos.addScaledVector(carState.vel, dt);
  carState.pos.y = THREE.MathUtils.lerp(carState.pos.y, trackInfo.height, 18 * dt);

  carState.lonG = lonAccel / 9.81;
  carState.latG = clampedLatAccel / 9.81;
  carState.pitch = THREE.MathUtils.lerp(carState.pitch, -carState.lonG * 0.025, 10 * dt);
  carState.roll = THREE.MathUtils.lerp(carState.roll, carState.latG * 0.032, 10 * dt);

  carRoot.position.copy(carState.pos);
  carRoot.rotation.y = carState.heading;
  chassisPivot.rotation.x = carState.pitch;
  chassisPivot.rotation.z = carState.roll;

  if (carParts.wheelSteerLF) carParts.wheelSteerLF.rotation.y = carState.steerAngle;
  if (carParts.wheelSteerRF) carParts.wheelSteerRF.rotation.y = carState.steerAngle;

  const spinDelta = (newVLon / SPEC.tireRadius) * dt;
  carState.wheelSpinAngle += spinDelta;
  [...carParts.spinLF, ...carParts.spinRF, ...carParts.spinLR, ...carParts.spinRR].forEach(w => {
    w.rotation.x = carState.wheelSpinAngle;
  });

  const highSpeed = speedKmh > 65;
  carParts.blurRims.forEach(m => (m.visible = highSpeed));
  carParts.staticRims.forEach(m => (m.visible = !highSpeed));

  carParts.brakeLights.forEach(mat => {
    if (mat.emissiveIntensity !== undefined) {
      mat.emissiveIntensity = input.brake ? 6.0 : 0.4;
    }
  });

  camera.fov = THREE.MathUtils.lerp(camera.fov, 56 + (speedKmh / 280) * 14, 5 * dt);
  camera.updateProjectionMatrix();

  if (cameraMode === 0) {
    const camOffset = new THREE.Vector3(0, 2.05, -5.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.heading);
    camera.position.lerp(carState.pos.clone().add(camOffset), 14 * dt);
    const lookTarget = carState.pos.clone().add(nextForward.clone().multiplyScalar(8)).add(new THREE.Vector3(0, 1.0, 0));
    camera.lookAt(lookTarget);
  } else if (cameraMode === 1) {
    const hoodOffset = new THREE.Vector3(0, 1.15, 0.7).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.heading);
    camera.position.copy(carState.pos).add(hoodOffset);
    camera.lookAt(carState.pos.clone().add(nextForward.clone().multiplyScalar(25)).add(new THREE.Vector3(0, 0.9, 0)));
  } else {
    const cockpitOffset = new THREE.Vector3(-0.34, 1.02, -0.05).applyAxisAngle(new THREE.Vector3(0, 1, 0), carState.heading);
    camera.position.copy(carState.pos).add(cockpitOffset);
    camera.lookAt(carState.pos.clone().add(nextForward.clone().multiplyScalar(25)).add(new THREE.Vector3(0, 0.95, 0)));
  }

  document.getElementById('speed').textContent = Math.round(speedKmh);
  document.getElementById('gear').textContent = vLon < -0.5 ? 'R' : carState.gear;
  document.getElementById('rpm-val').textContent = Math.round(carState.rpm);
  document.getElementById('rpm-bar').style.width = `${(carState.rpm / SPEC.redline) * 100}%`;
  document.getElementById('g-force').textContent = `G: ${carState.latG.toFixed(2)} Lat / ${carState.lonG.toFixed(2)} Lon`;
  document.getElementById('lap-time').textContent = formatTime(performance.now() - lapStartTime);
}

function formatTime(ms) {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const cs = Math.floor((ms % 1000) / 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  updatePhysics(dt);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
