import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import './styles.css';
import { ballGroup, groupLabel, resolveTurn } from './rules.js';

await RAPIER.init();

const canvas = document.querySelector('#table');
const phaseLabel = document.querySelector('#phase');
const playerLabel = document.querySelector('#player');
const targetLabel = document.querySelector('#target');
const powerFill = document.querySelector('#power-fill');
const powerValue = document.querySelector('#power-value');
const logLabel = document.querySelector('#shot-log');
const p1Score = document.querySelector('#p1-score');
const p2Score = document.querySelector('#p2-score');
const playerOne = document.querySelector('#player-one');
const playerTwo = document.querySelector('#player-two');

const table = { width: 10, depth: 5, radius: .15, pocketRadius: .30 };
const pockets = [[-4.72, -2.22], [0, -2.30], [4.72, -2.22], [-4.72, 2.22], [0, 2.30], [4.72, 2.22]];
const palette = ['#f1d34b', '#2973c9', '#d94840', '#6c4193', '#e57b2c', '#3e9a64', '#7e3040'];
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const clock = new THREE.Clock();

const scene = new THREE.Scene();
scene.background = new THREE.Color('#101719');
scene.fog = new THREE.Fog('#101719', 10, 24);
const camera = new THREE.PerspectiveCamera(34, 16 / 9, .1, 100);
const view = { azimuth: 0, elevation: .89, distance: 11.3 };
function updateCamera() {
  const horizontal = view.distance * Math.cos(view.elevation);
  camera.position.set(horizontal * Math.sin(view.azimuth), view.distance * Math.sin(view.elevation), horizontal * Math.cos(view.azimuth));
  camera.lookAt(0, 0, 0);
}
updateCamera();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
scene.add(new THREE.HemisphereLight('#d9f5df', '#15221c', 2.2));
const keyLight = new THREE.DirectionalLight('#fff4d4', 2.3); keyLight.position.set(-3, 8, 4); keyLight.castShadow = true; keyLight.shadow.mapSize.set(1024, 1024); scene.add(keyLight);

let world;
let eventQueue;
let balls = [];
let colliderKinds = new Map();
let currentPlayer = 1;
let match = createMatch();
let shotLog = emptyShotLog();
let aiming = new THREE.Vector3(-2, 0, 0);
let lockedDirection = null;
let pullStart = null;
let power = 0;
let isMoving = false;
let paused = false;
let gameStarted = false;
let showGuide = true;
let soundEnabled = true;
let accumulator = 0;
let audioContext;
let cueAnimation = null;
let rightDrag = null;

const cueGuide = new THREE.Group(); scene.add(cueGuide);
const guideMaterial = new THREE.LineDashedMaterial({ color: '#dff2c3', dashSize: .12, gapSize: .09, transparent: true, opacity: .6 });
const guideLine = new THREE.Line(new THREE.BufferGeometry(), guideMaterial); cueGuide.add(guideLine);
const cue = new THREE.Mesh(new THREE.CylinderGeometry(.033, .055, 2.25, 12), new THREE.MeshStandardMaterial({ color: '#c99a61', roughness: .43 }));
cue.castShadow = true; cueGuide.add(cue);

const menuModal = document.querySelector('#menu-modal');
const tutorialModal = document.querySelector('#tutorial-modal');
const pauseModal = document.querySelector('#pause-modal');
const resultModal = document.querySelector('#result-modal');
const resultTitle = document.querySelector('#result-title');
const resultMessage = document.querySelector('#result-message');

function createMatch() { return { currentPlayer: 1, groups: { 1: 'OPEN', 2: 'OPEN' }, phase: 'AIMING', ballInHand: false, winner: null, isBreak: true }; }
function emptyShotLog() { return { firstContact: null, pocketed: [], railContacts: [], cuePocketed: false }; }

function resize() {
  const rect = canvas.getBoundingClientRect();
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

function makeTable() {
  const base = new THREE.Mesh(new THREE.BoxGeometry(10.9, .38, 5.9), new THREE.MeshStandardMaterial({ color: '#4d3625', roughness: .64 }));
  base.position.y = -.28; base.receiveShadow = true; scene.add(base);
  const felt = new THREE.Mesh(new THREE.BoxGeometry(10, .08, 5), new THREE.MeshStandardMaterial({ color: '#176c5b', roughness: .82 }));
  felt.position.y = -.03; felt.receiveShadow = true; scene.add(felt);
  const railMaterial = new THREE.MeshStandardMaterial({ color: '#244f42', roughness: .6 });
  const rail = (x, z, sx, sz) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, .28, sz), railMaterial); mesh.position.set(x, .12, z); mesh.castShadow = true; scene.add(mesh); };
  rail(-5.02, 0, .22, 4.15); rail(5.02, 0, .22, 4.15);
  rail(-2.55, -2.52, 4.35, .22); rail(2.55, -2.52, 4.35, .22); rail(-2.55, 2.52, 4.35, .22); rail(2.55, 2.52, 4.35, .22);
  for (const [x, z] of pockets) {
    const pocket = new THREE.Mesh(new THREE.CircleGeometry(.31, 32), new THREE.MeshBasicMaterial({ color: '#030506', side: THREE.DoubleSide })); pocket.rotation.x = -Math.PI / 2; pocket.position.set(x, .018, z); scene.add(pocket);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.31, .025, 8, 28), new THREE.MeshStandardMaterial({ color: '#15100d', roughness: .72 })); rim.rotation.x = Math.PI / 2; rim.position.set(x, .025, z); scene.add(rim);
  }
}
makeTable();

function addStaticCollider(x, z, halfX, halfZ) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, .16, z));
  const collider = world.createCollider(RAPIER.ColliderDesc.cuboid(halfX, .16, halfZ).setRestitution(.88).setFriction(.18), body);
  colliderKinds.set(collider.handle, { type: 'rail' });
}

function setupWorld() {
  if (world) world.free();
  world = new RAPIER.World({ x: 0, y: 0, z: 0 }); eventQueue = new RAPIER.EventQueue(true); colliderKinds = new Map();
  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(5, .04, 2.5).setFriction(.34), ground);
  addStaticCollider(-5.02, 0, .11, 2.08); addStaticCollider(5.02, 0, .11, 2.08);
  addStaticCollider(-2.55, -2.52, 2.17, .11); addStaticCollider(2.55, -2.52, 2.17, .11);
  addStaticCollider(-2.55, 2.52, 2.17, .11); addStaticCollider(2.55, 2.52, 2.17, .11);
}

function ballColor(number) { return number === 0 ? '#f7f7f0' : number === 8 ? '#17191a' : palette[(number - 1) % 7]; }
function ballTexture(number) {
  const textureCanvas = document.createElement('canvas'); textureCanvas.width = 512; textureCanvas.height = 256; const ctx = textureCanvas.getContext('2d');
  ctx.fillStyle = ballColor(number); ctx.fillRect(0, 0, textureCanvas.width, textureCanvas.height);
  if (ballGroup(number) === 'STRIPES') { ctx.fillStyle = '#faf8ef'; ctx.fillRect(0, 63, textureCanvas.width, 130); }
  if (number !== 0) {
    for (const x of [128, 384]) {
      ctx.fillStyle = '#f8f5ea'; ctx.beginPath(); ctx.arc(x, 128, 43, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#d1cec0'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#15191a'; ctx.font = '700 48px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(number, x, 133);
    }
  }
  const texture = new THREE.CanvasTexture(textureCanvas); texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = THREE.RepeatWrapping; return texture;
}
function createBall(number, x, z) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, table.radius, z).setLinearDamping(.34).setAngularDamping(4).setCcdEnabled(true));
  body.setEnabledTranslations(true, false, true, false); body.setEnabledRotations(false, false, false, false);
  const collider = world.createCollider(RAPIER.ColliderDesc.ball(table.radius).setRestitution(.93).setFriction(.12).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS), body);
  const material = new THREE.MeshStandardMaterial({ map: ballTexture(number), roughness: .22, metalness: .03 });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(table.radius, 28, 20), material); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
  const item = { number, body, collider, mesh, active: true }; balls.push(item); colliderKinds.set(collider.handle, { type: 'ball', item }); return item;
}

function rackBalls() {
  balls.forEach((item) => scene.remove(item.mesh)); balls = []; setupWorld();
  createBall(0, -2.45, 0);
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15]; let index = 0;
  for (let row = 0; row < 5; row += 1) for (let col = 0; col <= row; col += 1) createBall(order[index++], 2.15 + row * .267, (col - row / 2) * .31);
}

function resetGame() {
  currentPlayer = 1; match = createMatch(); shotLog = emptyShotLog(); power = 0; pullStart = null; lockedDirection = null; cueAnimation = null; isMoving = false;
  p1Score.textContent = '0'; p2Score.textContent = '0'; rackBalls(); updateHud('準備開球', '瞄準後，沿瞄準線反方向拉桿蓄力。');
}

function updateHud(phase, message) {
  phaseLabel.textContent = phase; playerLabel.textContent = `玩家 ${currentPlayer}`; targetLabel.textContent = match.isBreak ? '開球' : groupLabel(match.groups[currentPlayer] ?? 'OPEN');
  playerOne.classList.toggle('active', currentPlayer === 1); playerTwo.classList.toggle('active', currentPlayer === 2);
  powerFill.style.width = `${Math.round(power * 100)}%`; powerValue.textContent = `${Math.round(power * 100)}%`; if (message) logLabel.textContent = message;
}

function cueBall() { return balls.find((item) => item.number === 0); }
function pointOnTable(event) {
  const rect = canvas.getBoundingClientRect(); pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1; pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera); const hit = new THREE.Vector3(); return raycaster.ray.intersectPlane(tablePlane, hit) ? hit : null;
}
function validCuePosition(point) {
  const overlapsBall = balls.some((item) => { if (item.number === 0 || !item.active) return false; const t = item.body.translation(); return Math.hypot(point.x - t.x, point.z - t.z) < table.radius * 2.08; });
  return Math.abs(point.x) < 4.76 && Math.abs(point.z) < 2.26 && !pockets.some(([x, z]) => Math.hypot(point.x - x, point.z - z) < .42) && !overlapsBall;
}

canvas.addEventListener('pointermove', (event) => {
  if (rightDrag) {
    const dx = event.clientX - rightDrag.x; const dy = event.clientY - rightDrag.y;
    view.azimuth -= dx * .008; view.elevation = THREE.MathUtils.clamp(view.elevation + dy * .007, .36, 1.25);
    rightDrag = { x: event.clientX, y: event.clientY }; updateCamera(); return;
  }
  if (paused || !gameStarted) return; const point = pointOnTable(event); if (!point) return;
  if (pullStart && lockedDirection) { const dx = point.x - pullStart.x; const dz = point.z - pullStart.z; power = Math.min(1, Math.max(0, -(dx * lockedDirection.x + dz * lockedDirection.z) / 1.65)); updateHud('蓄力中'); }
  else aiming.copy(point);
});
canvas.addEventListener('pointerdown', (event) => {
  if (event.button === 2) { event.preventDefault(); canvas.setPointerCapture(event.pointerId); rightDrag = { x: event.clientX, y: event.clientY }; return; }
  if (event.button !== 0) return;
  if (paused || !gameStarted || isMoving || cueAnimation || match.phase === 'RESULT') return; const point = pointOnTable(event); if (!point) return;
  const white = cueBall();
  if (match.ballInHand) {
    if (!validCuePosition(point)) { updateHud('球在手', '白球必須在桌面內且不可碰到其他球或袋口。'); return; }
    white.active = true; white.mesh.visible = true; white.body.setEnabled(true); white.body.setTranslation({ x: point.x, y: table.radius, z: point.z }, true); white.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    match = { ...match, ballInHand: false, phase: 'AIMING' }; updateHud('準備擊球', `玩家 ${currentPlayer} 已放置白球。`); return;
  }
  if (!white.active) return; canvas.setPointerCapture(event.pointerId); pullStart = point.clone(); const t = white.body.translation(); const direction = new THREE.Vector3(point.x - t.x, 0, point.z - t.z); if (direction.lengthSq() < .02) { pullStart = null; return; } lockedDirection = direction.normalize();
});
canvas.addEventListener('pointerup', (event) => {
  if (event.button === 2) { rightDrag = null; return; }
  if (event.button !== 0) return;
  if (paused || !gameStarted || !pullStart || isMoving || cueAnimation) return;
  if (lockedDirection && power > .04) {
    const setupOffset = 1.28 + power * .95;
    cueAnimation = { phase: 'back', elapsed: 0, direction: lockedDirection.clone(), power, setupOffset, backOffset: setupOffset + power * .38 };
    isMoving = true; shotLog = emptyShotLog(); updateHud('後拉蓄力', '球桿後拉後將快速前送擊球…');
  }
  pullStart = null; lockedDirection = null;
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

function processEvents() {
  eventQueue.drainCollisionEvents((first, second, started) => {
    if (!started) return; const a = colliderKinds.get(first); const b = colliderKinds.get(second); if (!a || !b) return;
    const ball = a.type === 'ball' ? a.item : b.type === 'ball' ? b.item : null; const other = a.type === 'ball' ? b : a;
    if (ball && other.type === 'rail' && !shotLog.railContacts.includes(ball.number)) shotLog.railContacts.push(ball.number);
    if (a.type === 'ball' && b.type === 'ball' && !shotLog.firstContact) { if (a.item.number === 0) shotLog.firstContact = b.item.number; if (b.item.number === 0) shotLog.firstContact = a.item.number; }
  });
}

function pocketCheck() {
  for (const item of balls.filter((ball) => ball.active)) {
    const t = item.body.translation(); if (!pockets.some(([x, z]) => Math.hypot(t.x - x, t.z - z) < table.pocketRadius)) continue;
    item.active = false; item.mesh.visible = false; item.body.setEnabled(false); shotLog.pocketed.push(item.number); if (item.number === 0) shotLog.cuePocketed = true; else { const score = currentPlayer === 1 ? p1Score : p2Score; score.textContent = Number(score.textContent) + 1; } playTone(item.number === 0 ? 90 : 330, .12, item.number === 0 ? 'sawtooth' : 'sine');
  }
}

function stepPhysics(delta) {
  if (paused || !isMoving || cueAnimation) return; accumulator += Math.min(delta, .05);
  while (accumulator >= 1 / 120) { world.timestep = 1 / 120; world.step(eventQueue); accumulator -= 1 / 120; processEvents(); pocketCheck(); }
  const anyMoving = balls.some((item) => item.active && !item.body.isSleeping()); if (!anyMoving) finishShot();
}

function finishShot() {
  isMoving = false; const activeNumbers = balls.filter((item) => item.active).map((item) => item.number); match = resolveTurn(match, shotLog, activeNumbers);
  if (match.respotBlack) { const black = balls.find((item) => item.number === 8); black.active = true; black.mesh.visible = true; black.body.setEnabled(true); black.body.setTranslation({ x: 1.4, y: table.radius, z: 0 }, true); black.body.setLinvel({ x: 0, y: 0, z: 0 }, true); match = { ...match, respotBlack: false }; }
  currentPlayer = match.currentPlayer; const eventSummary = shotLog.pocketed.length ? `進洞：${shotLog.pocketed.map((n) => n === 0 ? '白球' : `${n} 號`).join('、')}。` : ''; const phase = match.phase === 'RESULT' ? '對局結束' : match.ballInHand ? '球在手' : '回合完成'; updateHud(phase, `${eventSummary}${match.message}`);
  if (match.phase === 'RESULT') { resultTitle.textContent = `玩家 ${match.winner} 獲勝`; resultMessage.textContent = match.message; openModal(resultModal); }
}

function syncMeshes(delta) {
  for (const item of balls.filter((ball) => ball.active)) {
    const t = item.body.translation(); item.mesh.position.set(t.x, t.y, t.z);
    // Rapier 的垂直軸被鎖定以維持桌面物理；視覺網格依平面速度滾動，讓球號確實隨球旋轉。
    const velocity = item.body.linvel(); const speed = Math.hypot(velocity.x, velocity.z);
    if (speed > .01) { const axis = new THREE.Vector3(velocity.z, 0, -velocity.x).normalize(); item.mesh.rotateOnWorldAxis(axis, (speed / table.radius) * delta); }
  }
}
function drawCue() {
  const white = cueBall(); if (!showGuide || (isMoving && !cueAnimation) || !white?.active) { cueGuide.visible = false; return; }
  const t = white.body.translation(); const direction = cueAnimation?.direction ?? lockedDirection ?? new THREE.Vector3(aiming.x - t.x, 0, aiming.z - t.z).normalize(); if (!Number.isFinite(direction.x)) return;
  cueGuide.visible = true;
  let strikeOffset = 1.28 + (pullStart ? power * .95 : .45);
  if (cueAnimation) {
    const duration = cueAnimation.phase === 'back' ? .15 : .10;
    const progress = Math.min(1, cueAnimation.elapsed / duration);
    strikeOffset = cueAnimation.phase === 'back'
      ? THREE.MathUtils.lerp(cueAnimation.setupOffset, cueAnimation.backOffset, progress)
      : THREE.MathUtils.lerp(cueAnimation.backOffset, 1.28, progress);
  }
  const points = [new THREE.Vector3(t.x + direction.x * .18, .16, t.z + direction.z * .18), new THREE.Vector3(t.x + direction.x * 2.1, .16, t.z + direction.z * 2.1)]; guideLine.geometry.setFromPoints(points); guideLine.computeLineDistances();
  cue.position.set(t.x - direction.x * strikeOffset, .17, t.z - direction.z * strikeOffset); cue.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
}

function updateCueAnimation(delta) {
  if (!cueAnimation) return; cueAnimation.elapsed += delta;
  if (cueAnimation.phase === 'back' && cueAnimation.elapsed >= .15) { cueAnimation.phase = 'forward'; cueAnimation.elapsed = 0; updateHud('前送擊球', '球桿快速前送…'); return; }
  if (cueAnimation.phase !== 'forward' || cueAnimation.elapsed < .10) return;
  const white = cueBall(); const strikePower = cueAnimation.power ** 1.08 * 10.4;
  white.body.setLinvel({ x: cueAnimation.direction.x * strikePower, y: 0, z: cueAnimation.direction.z * strikePower }, true); power = 0; cueAnimation = null; updateHud('球在移動', '本桿事件記錄中…'); playTone(130, .05, 'triangle');
}
function animate() { requestAnimationFrame(animate); const delta = clock.getDelta(); updateCueAnimation(delta); stepPhysics(delta); syncMeshes(delta); drawCue(); renderer.render(scene, camera); }

function openModal(modal) { modal.classList.add('open'); } function closeModal(modal) { modal.classList.remove('open'); }
function returnToMenu() { paused = false; gameStarted = false; resetGame(); closeModal(pauseModal); closeModal(resultModal); openModal(menuModal); }
function playTone(frequency, duration, type = 'sine') { if (!soundEnabled) return; audioContext ??= new AudioContext(); const oscillator = audioContext.createOscillator(); const gain = audioContext.createGain(); oscillator.type = type; oscillator.frequency.value = frequency; gain.gain.setValueAtTime(.045, audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration); oscillator.connect(gain).connect(audioContext.destination); oscillator.start(); oscillator.stop(audioContext.currentTime + duration); }

document.querySelector('#reset').addEventListener('click', resetGame);
document.querySelector('#start-game').addEventListener('click', () => { resetGame(); gameStarted = true; closeModal(menuModal); });
document.querySelector('#open-tutorial').addEventListener('click', () => openModal(tutorialModal));
document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => closeModal(document.querySelector(`#${button.dataset.close}`))));
document.querySelector('#pause').addEventListener('click', () => { if (!gameStarted || match.phase === 'RESULT') return; paused = true; pullStart = null; lockedDirection = null; openModal(pauseModal); });
document.querySelector('#resume-game').addEventListener('click', () => { paused = false; closeModal(pauseModal); }); document.querySelector('#menu-game').addEventListener('click', returnToMenu); document.querySelector('#result-menu').addEventListener('click', returnToMenu); document.querySelector('#play-again').addEventListener('click', () => { resetGame(); gameStarted = true; closeModal(resultModal); });
document.querySelector('#guide-toggle').addEventListener('change', (event) => { showGuide = event.target.checked; }); document.querySelector('#sound-toggle').addEventListener('change', (event) => { soundEnabled = event.target.checked; });

resetGame(); animate();
