import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { clamp, damp, V3, rr, pick, wrapAngle } from './utils/math.js';
import { createTextures } from './world/textures.js';
import { buildCity, POS } from './world/cityBuilder.js';
import { ModelLibrary, buildDetailedHumanoid, nameSprite } from './entities/modelLibrary.js';
import { createWeaponViewmodels } from './entities/weaponsViewmodel.js';
import { MusicAndSfxEngine } from './audio/musicEngine.js';
import { VoiceEngine } from './audio/voiceEngine.js';
import { CHAPTERS, SCENES, RADIO_CLIPS } from './story/campaignData.js';
import { CinematicEngine } from './story/cinematicEngine.js';
import {
  BASE_WEAPONS,
  MAX_UPGRADE_LEVEL,
  SHOP_ITEMS,
  createDefaultUpgrades,
  getUpgradeCost,
  getEffectiveWeaponStats,
  applyWeaponUpgrade,
  resolveEnding,
  calculateScore,
} from './gameplay/upgrades.js';
import {
  collideCircleXZ,
  segmentBlockedByCover,
  checkGotoComplete,
  evaluateBossPhases,
} from './gameplay/combatLogic.js';
import {
  isCloudEnabled,
  getPlayerAlias,
  setPlayerAlias,
  getUnlockedChapter,
  setUnlockedChapter,
  loadLocalSave,
  clearLocalSave,
  saveCampaignProgress,
  loadCampaignProgress,
  submitLeaderboardEntry,
  fetchLeaderboard,
  recordEndingTelemetry,
  fetchEndingTelemetry,
} from './api/cloudSync.js';

const $ = (id) => document.getElementById(id);

/* ============================================================
   RENDERER, SCENE & POST-PROCESSING
   ============================================================ */
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.24;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.08, 900);
camera.position.set(-56, 8, 58);
scene.add(camera);

const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 })
);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.36, 0.55, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());
let useComposer = true;

/* ============================================================
   WORLD, TEXTURES, WEAPONS & AUDIO
   ============================================================ */
const tex = createTextures();
const world = buildCity(scene, renderer, tex);
world.setAtmosphere('ep1');

const audio = new MusicAndSfxEngine();
const voice = new VoiceEngine({
  onDuck: (duck) => audio.setDuck(duck),
  onRadioShow: ({ speaker, text, color }) => {
    audio.radioClick();
    $('radioSpeaker').textContent = speaker;
    $('radioSpeaker').style.color = color || '#4cd4be';
    $('radioText').textContent = text;
    $('radioWidget').style.borderColor = color || '#4cd4be';
    $('radioAvatar').style.borderColor = color || '#4cd4be';
    $('radioWidget').classList.remove('hidden');
  },
  onRadioHide: () => $('radioWidget').classList.add('hidden'),
});

const modelLib = new ModelLibrary();
const viewmodels = createWeaponViewmodels(camera, scene, tex);

// Muzzle flash & tracer pool
const flashMat = new THREE.SpriteMaterial({
  map: tex.glowTex, color: 0xffc060, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const flash = new THREE.Sprite(flashMat);
flash.scale.set(0.55, 0.55, 1);
scene.add(flash);
const flashLight = new THREE.PointLight(0xffa040, 0, 15, 1.8);
scene.add(flashLight);

const tracers = [];
for (let i = 0; i < 32; i++) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 1, 5),
    new THREE.MeshBasicMaterial({ color: 0xffcf7a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  m.visible = false;
  scene.add(m);
  tracers.push({ m, t: 0 });
}

function spawnTracer(a, b, color = 0xffcf7a) {
  const tr = tracers.find((t) => t.t <= 0) || tracers[0];
  const dir = V3().subVectors(b, a);
  const len = Math.max(0.05, dir.length());
  tr.m.position.copy(a).addScaledVector(dir, 0.5);
  tr.m.scale.set(1, len, 1);
  tr.m.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.normalize());
  tr.m.material.color.set(color);
  tr.m.material.opacity = 0.92;
  tr.m.visible = true;
  tr.t = 0.075;
}

const bursts = [];
function spawnBurst(pos, color, n = 16, speed = 3.2, size = 0.075, life = 0.5, grav = -6) {
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(n * 3);
  const vel = [];
  for (let i = 0; i < n; i++) {
    arr[i * 3] = pos.x;
    arr[i * 3 + 1] = pos.y;
    arr[i * 3 + 2] = pos.z;
    vel.push(V3(rr(-1, 1), rr(-0.3, 1.2), rr(-1, 1)).normalize().multiplyScalar(speed * rr(0.3, 1)));
  }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({ color, size, transparent: true, opacity: 1, depthWrite: false });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  bursts.push({ pts, vel, t: 0, life, grav });
}

const shockRings = [];
function spawnShockRing(pos, color = 0xff7a2f, maxScale = 7) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.9, 28),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(pos.x, 0.14, pos.z);
  scene.add(ring);
  shockRings.push({ ring, t: 0, life: 0.48, maxScale });
}

/* ============================================================
   ACTORS (MARA, TOMÁS, ELIÁN CINEMATIC, SURVIVOR, DIRECTOR)
   ============================================================ */
let mara = buildDetailedHumanoid({
  cloth: 0x26635d, pants: 0x383126, skin: 0xb1805a, hair: 0x7a321a,
  backpack: true, scarf: 0x4cd4be, headlamp: true, gun: true, vest: true, accent: 0x4d3f2d,
});
mara.g.position.copy(POS.safe).add(V3(1.5, 0, 1));
scene.add(mara.g);
let maraTag = nameSprite('MARA · ALIADA', '#4cd4be');
maraTag.position.y = 2.48;
mara.g.add(maraTag);
let maraShootCd = 0;
let maraPhase = 0;

let tomas = buildDetailedHumanoid({
  cloth: 0x4b5142, pants: 0x2b2d26, skin: 0xb88f6c, hair: 0x2c241d,
  helmet: true, vest: true, gun: true, accent: 0x3b352c,
});
tomas.g.position.copy(POS.safe).add(V3(-2.4, 0, 2.2));
scene.add(tomas.g);
let tomasTag = nameSprite('TOMÁS · EXFIL', '#ffb347');
tomasTag.position.y = 2.48;
tomas.g.add(tomasTag);
let tomasShootCd = 0;

let elianActor = buildDetailedHumanoid({
  cloth: 0x8d2b1c, pants: 0x2a2520, skin: 0xb88662, hair: 0x1d1712,
  vest: true, gun: true, accent: 0xd9a13b,
});
elianActor.g.visible = false;
scene.add(elianActor.g);

const survivorActor = buildDetailedHumanoid({
  cloth: 0x625a4d, pants: 0x36312a, skin: 0xb48c6a, hair: 0x2e251d,
  hunched: true,
});
survivorActor.g.visible = false;
scene.add(survivorActor.g);

let directorActor = buildDetailedHumanoid({
  cloth: 0x1e1f26, pants: 0x14151a, skin: 0xcba17a, hair: 0x999999,
  helmet: true, visorEmissive: 0xff2618, vest: true, gun: true, accent: 0x8a1a12, bulk: 1.12,
});
directorActor.g.visible = false;
scene.add(directorActor.g);

const cinematicActors = {
  elian: elianActor,
  mara,
  tomas,
  survivor: survivorActor,
  director: directorActor,
};

let relicHelmet = null;

// Upgrade cast & world relics to animated local free 3D GLB models once preloaded
modelLib.preload().then(() => {
  if (modelLib.templates.mara) {
    const pos = mara.g.position.clone();
    const rot = mara.g.rotation.y;
    const vis = mara.g.visible;
    scene.remove(mara.g);
    mara = modelLib.createCharacter({ glbKey: 'mara', tint: 0x2d7d74, tintStrength: 0.28, gun: true });
    mara.g.position.copy(pos);
    mara.g.rotation.y = rot;
    mara.g.visible = vis;
    maraTag = nameSprite('MARA · ALIADA', '#4cd4be');
    maraTag.position.y = 2.28;
    mara.g.add(maraTag);
    scene.add(mara.g);
    cinematicActors.mara = mara;
  }

  if (modelLib.templates.soldier) {
    const pos = tomas.g.position.clone();
    const rot = tomas.g.rotation.y;
    const vis = tomas.g.visible;
    scene.remove(tomas.g);
    tomas = modelLib.createCharacter({ glbKey: 'soldier', tint: 0x5c664e, tintStrength: 0.35, gun: true });
    tomas.g.position.copy(pos);
    tomas.g.rotation.y = rot;
    tomas.g.visible = vis;
    tomasTag = nameSprite('TOMÁS · EXFIL', '#ffb347');
    tomasTag.position.y = 2.35;
    tomas.g.add(tomasTag);
    scene.add(tomas.g);
    cinematicActors.tomas = tomas;

    // Upgrade El Director cinematic rig with Soldier + DamagedHelmet
    const dPos = directorActor.g.position.clone();
    const dRot = directorActor.g.rotation.y;
    const dVis = directorActor.g.visible;
    scene.remove(directorActor.g);
    directorActor = modelLib.createCharacter({
      glbKey: 'soldier', glbScale: 1.12, tint: 0x1c1824, tintStrength: 0.72,
      visorEmissive: 0xff2214, attachHelmet: true, gun: true,
    });
    directorActor.g.position.copy(dPos);
    directorActor.g.rotation.y = dRot;
    directorActor.g.visible = dVis;
    scene.add(directorActor.g);
    cinematicActors.director = directorActor;
  }

  if (modelLib.templates.xbot) {
    const ePos = elianActor.g.position.clone();
    const eRot = elianActor.g.rotation.y;
    const eVis = elianActor.g.visible;
    scene.remove(elianActor.g);
    elianActor = modelLib.createCharacter({ glbKey: 'xbot', tint: 0x9c3220, tintStrength: 0.45, gun: true });
    elianActor.g.position.copy(ePos);
    elianActor.g.rotation.y = eRot;
    elianActor.g.visible = eVis;
    scene.add(elianActor.g);
    cinematicActors.elian = elianActor;
  }

  if (modelLib.templates.helmet) {
    const wbHelmet = modelLib.createProp('helmet', 0.46);
    if (wbHelmet) {
      wbHelmet.position.set(POS.safe.x - 3.15, 1.04, POS.safe.z - 2.6);
      wbHelmet.rotation.y = 0.8;
      scene.add(wbHelmet);
    }
    relicHelmet = modelLib.createProp('helmet', 0.68);
    if (relicHelmet) {
      relicHelmet.position.set(POS.monument.x, 3.35, POS.monument.z + 2.6);
      scene.add(relicHelmet);
    }
  }
});

/* ============================================================
   GAME STATE
   ============================================================ */
const S = {
  mode: 'menu', // menu | drama | playing | paused | workbench | dead | victory
  isHorde: false,
  chapter: 0,
  stageIdx: 0,
  stage: null,
  hp: 100,
  maxHp: 100,
  yaw: 0,
  pitch: 0,
  stamina: 1,
  medkits: 1,
  grenades: 2,
  scrap: 30,
  upgrades: createDefaultUpgrades(),
  weaponsUnlocked: [true, false, true, false],
  kills: 0,
  deaths: 0,
  shots: 0,
  hits: 0,
  startTime: 0,
  confianza: 0,
  flags: {},
  diff: 1,
  diffName: 'normal',
  suppressPause: false,
  touchMode: 'ontouchstart' in window || navigator.maxTouchPoints > 0,
  unlocked: getUnlockedChapter(),
  hordeWave: 0,
  hordeIntermission: 0,
  hordePending: 0,
  hordeSpawnT: 0,
  lowHpRadioCd: 0,
  workbenchHinted: false,
};

const player = { pos: POS.spawn.clone(), vy: 0, onGround: true, crouch: false };
let curWpn = 0;
let ammoInMag = BASE_WEAPONS.map((w) => w.mag);
let ammoReserve = BASE_WEAPONS.map((w) => w.reserve);

let firing = false;
let ads = false;
let fireCd = 0;
let reloadT = 0;
let switchT = 0;
let triggerHeld = false;
let shake = 0;
let bobT = 0;
let recoil = 0;
let pumpT = 0;
let slideT = 0;
let dmgFlash = 0;
let dmgDirT = 0;
let dmgDirAng = 0;
let hintT = 0;

function activeWeaponStats(idx = curWpn) {
  return getEffectiveWeaponStats(BASE_WEAPONS[idx], S.upgrades);
}

function triggerRadio(key) {
  const clip = RADIO_CLIPS[key];
  if (clip) voice.queueRadio(clip);
}

/* ============================================================
   CINEMATIC ENGINE
   ============================================================ */
const cinematics = new CinematicEngine({
  camera,
  actors: cinematicActors,
  voiceEngine: voice,
  audioEngine: audio,
  setAtmosphere: (k) => world.setAtmosphere(k),
  onChoiceApplied: (c) => {
    c.fx?.(S, {
      addAmmo: (slot, amt) => {
        ammoReserve[slot] = (ammoReserve[slot] || 0) + amt;
      },
    });
    persistState();
    updateFlagsHUD();
    toast('DECISIÓN TOMADA', c.label);
  },
  dom: {
    drama: $('drama'),
    epKick: $('epKick'),
    epName: $('epName'),
    epSub: $('epSub'),
    epTitle: $('epTitle'),
    subtitle: $('subtitle'),
    dramaEnd: $('dramaEnd'),
    skipBtn: $('skipBtn'),
    dramaEndTxt: $('dramaEndTxt'),
    dramaEndSub: $('dramaEndSub'),
    dramaGoBtn: $('dramaGoBtn'),
    who: $('who'),
    subDots: $('subDots'),
    choices: $('choices'),
    whoText: $('whoText'),
    nextHint: $('nextHint'),
    voiceBarFill: $('voiceBarFill'),
  },
});

function startDrama(sceneDef, onEnd, endLabel, endTitle, endSub) {
  S.mode = 'drama';
  S.suppressPause = true;
  if (document.pointerLockElement) document.exitPointerLock();
  hideAllViewmodels();
  $('hud').classList.add('hidden');
  $('touchUI').classList.add('hidden');
  $('sniperScope').classList.add('hidden');
  $('menu').classList.add('hidden');
  $('pauseOv').classList.add('hidden');
  $('deathOv').classList.add('hidden');
  $('workbenchOv').classList.add('hidden');
  clearEnemies();
  clearPickups();
  clearGrenades();
  cinematics.start(sceneDef, onEnd, { endLabel, endTitle, endSub });
}

/* ============================================================
   ENEMIES (5 TYPES: INFECTADO, ACECHADOR, MERODEADOR, BRUTO, DIRECTOR)
   ============================================================ */
const enemies = [];
const enemyShots = [];
const shotGeo = new THREE.SphereGeometry(0.065, 8, 6);
const shotMat = new THREE.MeshBasicMaterial({ color: 0xff5a2a });

const ETYPES = {
  infectado: {
    hp: 65, speed: 4.7, dmg: 11, range: 1.9, scale: 1, scrap: 12,
    glbKey: 'infected', tint: 0x5c6b48, tintStrength: 0.62,
    cloth: 0x5c5a3e, pants: 0x35301f, skin: 0x7c6a4b, hair: 0x3b382a,
    glowEyes: true, eyeColor: 0xff2d12, melee: true,
  },
  acechador: {
    hp: 52, speed: 6.9, dmg: 14, range: 2.1, scale: 0.94, scrap: 18,
    glbKey: 'infected', glbScale: 0.92, tint: 0x3b261c, tintStrength: 0.7,
    cloth: 0x332d29, pants: 0x221f1c, skin: 0x6f6250, hair: 0x1a1715,
    glowEyes: true, eyeColor: 0xffb326, melee: true, hunched: true, stalker: true,
  },
  merodeador: {
    hp: 88, speed: 3.3, scale: 1, scrap: 20,
    glbKey: 'soldier', tint: 0x6a2822, tintStrength: 0.55,
    cloth: 0x4a2320, pants: 0x26241f, skin: 0xbf9673, hair: 0x1d1a16,
    helmet: true, gun: true, vest: true, accent: 0x2a2a2c,
  },
  bruto: {
    hp: 310, speed: 2.65, dmg: 26, range: 2.75, scale: 1.48, scrap: 48,
    glbKey: 'brute', tint: 0x4c3426, tintStrength: 0.55,
    cloth: 0x494139, pants: 0x2a2620, skin: 0x9b8b72, hair: 0x28221c,
    glowEyes: true, eyeColor: 0xff4518, melee: true, bulk: 1.32, heavyArmor: true, helmet: true,
    visorEmissive: 0xff4518, brute: true,
  },
  director: {
    hp: 1050, speed: 3.1, scale: 1.15, scrap: 120,
    glbKey: 'soldier', glbScale: 1.12, tint: 0x1c1824, tintStrength: 0.72, attachHelmet: true,
    visorEmissive: 0xff2214, cloth: 0x202228, pants: 0x17181d, skin: 0xcfa67e,
    hair: 0x8f8f8f, helmet: true, gun: true, vest: true, accent: 0x7a1d12, bulk: 1.12,
  },
};

function spawnEnemy(type, pos) {
  const cfg = { ...ETYPES[type] };
  const rig = modelLib.createCharacter(cfg);
  const sc = rig.isGLB ? 1 : cfg.scale || 1;
  rig.g.scale.setScalar(sc);
  rig.g.position.copy(pos);
  rig.g.position.y = 0;
  rig.g.rotation.y = rr(0, Math.PI * 2);
  scene.add(rig.g);

  const hpMul = S.diff * (S.isHorde ? 1 + (S.hordeWave - 1) * 0.12 : 1);
  const e = {
    type,
    cfg,
    rig,
    h: rig.g,
    body: rig.body,
    parts: rig.parts,
    mats: rig.mats,
    armL: rig.armL,
    armR: rig.armR,
    legL: rig.legL,
    legR: rig.legR,
    gun: rig.gun,
    hp: cfg.hp * hpMul,
    maxHp: cfg.hp * hpMul,
    speed: cfg.speed * rr(0.9, 1.12),
    phase: rr(0, 6),
    shootCd: rr(1.0, 2.2),
    burst: 0,
    burstT: 0,
    atkCd: 0,
    slamCd: 4.5,
    leapCd: 2.5,
    flash: 0,
    dead: false,
    deathT: 0,
    counted: false,
    removed: false,
    strafePh: rr(0, 6),
    boss: type === 'director',
  };
  e.parts.forEach((m) => (m.userData.enemy = e));
  enemies.push(e);
  if (type === 'bruto') {
    audio.groan();
    toast('¡BRUTO BLINDADO!', 'Usa granadas [G] o dispara a la cabeza');
  }
  return e;
}

function hitMeshList() {
  const arr = [];
  for (const e of enemies) if (!e.dead) arr.push(...e.parts);
  return arr;
}

function damageEnemy(e, dmg, part, pos, fromPlayer = true) {
  if (!e || e.dead) return;
  const isHead = part === 'head';
  if (isHead) dmg *= fromPlayer ? activeWeaponStats().headMult : 1.6;
  e.hp -= dmg;
  e.flash = 1;
  e.mats.forEach((m) => {
    if (m.emissive) {
      m.emissive.setHex(0xff2a12);
      m.emissiveIntensity = 0.78;
    }
  });
  spawnBurst(pos, isHead ? 0xff4a20 : 0x8a1410, isHead ? 20 : 12, 3.2, 0.085, 0.45);
  if (fromPlayer) {
    audio.hit(isHead);
    hitmark(isHead);
  }
  if (e.boss) {
    updateBossBar();
    const phaseHit = evaluateBossPhases(S.stage, e);
    if (phaseHit === 'phase66') {
      toast('EL DIRECTOR · FASE 2', '¡Pulso EMP y escuadrón alfa!');
      audio.empPulse();
      triggerEmpGlitch();
      triggerRadio('director_66');
      spawnWave(POS.plazaN, 3, ['merodeador', 'acechador']);
    } else if (phaseHit === 'phase33') {
      toast('EL DIRECTOR · ÚLTIMA FASE', '¡Suelta al Bruto blindado!');
      audio.empPulse();
      triggerEmpGlitch();
      triggerRadio('director_33');
      spawnEnemy('bruto', POS.plazaN.clone().add(V3(6, 0, 4)));
      spawnWave(POS.plazaN, 2, ['merodeador']);
    }
  }
  if (e.hp <= 0) killEnemy(e, isHead);
}

function triggerEmpGlitch() {
  const el = $('empOverlay');
  el.classList.remove('hidden');
  void el.offsetWidth;
  setTimeout(() => el.classList.add('hidden'), 680);
}

function killEnemy(e, headshot = false) {
  e.dead = true;
  e.deathT = 0;
  S.kills++;
  audio.kill();

  const km = $('killmark');
  km.textContent = headshot ? 'DISPARO A LA CABEZA' : 'BAJA CONFIRMADA';
  km.classList.remove('pop');
  void km.offsetWidth;
  km.classList.add('pop');

  // Always drop scrap reward + tactical loot chance
  spawnPickup('scrap', e.h.position.clone().add(V3(rr(-0.5, 0.5), 0, rr(-0.5, 0.5))), 0.8, e.cfg.scrap || 15);
  const r = Math.random();
  if (r < 0.22) spawnPickup('ammo', e.h.position, 1.0);
  else if (r < 0.34) spawnPickup('medkit', e.h.position, 1.0);
  else if (r < 0.43) spawnPickup('grenade', e.h.position, 1.0);

  if (S.isHorde) {
    updateObjectiveHUD();
    checkHordeWaveClear();
    return;
  }

  if (S.stage && !e.counted) {
    e.counted = true;
    if (S.stage.type === 'kill' || S.stage.type === 'defend' || S.stage.type === 'boss') {
      S.stage.kills = (S.stage.kills || 0) + 1;
      updateObjectiveHUD();
    }
  }
  checkStageKills();
}

function updateEnemy(e, dt, t) {
  if (e.dead) {
    e.deathT += dt;
    e.body.rotation.x = damp(e.body.rotation.x, -Math.PI / 2 + 0.12, 7, dt);
    e.body.position.y = damp(e.body.position.y, 0.16, 7, dt);
    if (e.deathT > 4.5) e.h.position.y -= dt * 0.28;
    if (e.deathT > 6.5 && e.h.parent) {
      scene.remove(e.h);
      e.removed = true;
    }
    return;
  }

  const p = e.h.position;
  const dx = player.pos.x - p.x;
  const dz = player.pos.z - p.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const targetYaw = Math.atan2(dx, dz);
  e.h.rotation.y += wrapAngle(targetYaw - e.h.rotation.y) * Math.min(1, dt * 6.5);

  if (e.flash > 0) {
    e.flash = Math.max(0, e.flash - dt * 6);
    e.mats.forEach((m) => {
      if (m.emissive) m.emissiveIntensity = e.flash * 0.75;
    });
  }

  let moveSpeed = 0;
  const cfg = e.cfg;
  if (cfg.melee) {
    // Acechador zig-zag & lunge
    let sideX = 0;
    let sideZ = 0;
    if (cfg.stalker && dist > 3 && dist < 18) {
      const zig = Math.sin(t * 4.5 + e.phase) * 0.62;
      sideX = (-dz / dist) * zig;
      sideZ = (dx / dist) * zig;
      e.leapCd -= dt;
      if (e.leapCd <= 0 && dist < 7.5 && dist > 3.2) {
        e.leapCd = 3.2;
        p.x += (dx / dist) * 2.4;
        p.z += (dz / dist) * 2.4;
      }
    }

    // Bruto AoE ground-slam shockwave
    if (cfg.brute) {
      e.slamCd -= dt;
      if (e.slamCd <= 0 && dist < 5.4) {
        e.slamCd = 5.2;
        audio.slam();
        spawnShockRing(p, 0xff4818, 6.2);
        spawnBurst(p.clone().setY(0.3), 0xff8c3a, 24, 5.2, 0.12, 0.65, -7);
        shake = Math.min(0.85, shake + 0.45);
        if (dist < 5.6) {
          damagePlayer(22 * S.diff, p);
          // Knockback player slightly
          player.pos.x += (dx / dist) * 2.2;
          player.pos.z += (dz / dist) * 2.2;
          collideCircleXZ(player.pos, 0.55, world.colliders, world.circles);
        }
      }
    }

    if (dist > cfg.range) {
      const sp = e.speed * (dist < 6 ? 1.2 : 1);
      p.x += (dx / dist + sideX) * sp * dt;
      p.z += (dz / dist + sideZ) * sp * dt;
      moveSpeed = sp;
    } else {
      e.atkCd -= dt;
      if (e.atkCd <= 0) {
        e.atkCd = rr(0.85, 1.25);
        e.armL.rotation.x = -2.1;
        e.armR.rotation.x = -2.0;
        setTimeout(() => {
          if (!e.dead) {
            e.armL.rotation.x = -1.3;
            e.armR.rotation.x = -1.3;
          }
        }, 160);
        if (dist < cfg.range + 1.15) damagePlayer(cfg.dmg * S.diff, p);
      }
    }
  } else {
    // Ranged Merodeador / El Director
    e.strafePh += dt;
    let mx = 0;
    let mz = 0;
    if (dist > 20) {
      mx = dx / dist;
      mz = dz / dist;
      moveSpeed = e.speed;
    } else if (dist < 8.5) {
      mx = -dx / dist;
      mz = -dz / dist;
      moveSpeed = e.speed * 0.8;
    }
    const sx = Math.cos(e.h.rotation.y) * Math.sin(e.strafePh * 0.75) * 0.65;
    const sz = -Math.sin(e.h.rotation.y) * Math.sin(e.strafePh * 0.75) * 0.65;
    p.x += (mx + sx) * e.speed * dt;
    p.z += (mz + sz) * e.speed * dt;
    if (Math.hypot(mx + sx, mz + sz) > 0.12) moveSpeed = e.speed;

    if (dist < 48 && dist > 3) {
      e.shootCd -= dt;
      if (e.shootCd <= 0 && e.burst <= 0) {
        // Check line of sight before committing to burst
        const eyeA = p.clone().setY(1.55);
        const eyeB = player.pos.clone().setY(1.45);
        if (!segmentBlockedByCover(eyeA, eyeB, world.colliders, world.circles)) {
          e.burst = e.boss ? 5 : 3;
          e.burstT = 0;
          e.shootCd = e.boss ? rr(1.5, 2.3) : rr(2.1, 3.3);
        } else {
          e.shootCd = 0.7;
        }
      }
    }
    if (e.burst > 0) {
      e.burstT -= dt;
      if (e.burstT <= 0) {
        e.burst--;
        e.burstT = e.boss ? 0.16 : 0.14;
        enemyShoot(e);
      }
    }
  }

  // Animations (GLB mixer or procedural articulated limbs)
  if (e.rig.isGLB && e.rig.mixer) {
    e.rig.mixer.update(dt);
    e.rig.setAnim(moveSpeed > 2.4 ? 'run' : moveSpeed > 0.2 ? 'walk' : 'idle');
  } else if (moveSpeed > 0 || cfg.melee) {
    e.phase += dt * (cfg.melee ? 9.5 : 7) * (moveSpeed / Math.max(1, e.speed));
    const s = Math.sin(e.phase);
    e.legL.rotation.x = s * 0.75;
    e.legR.rotation.x = -s * 0.75;
    if (cfg.melee) {
      e.armL.rotation.x = -1.35 + Math.sin(e.phase * 0.5) * 0.18;
      e.armR.rotation.x = -1.35 - Math.sin(e.phase * 0.5) * 0.18;
    } else {
      e.armL.rotation.x = -1.15 + Math.sin(e.phase) * 0.18;
    }
    e.body.position.y = Math.abs(Math.sin(e.phase)) * 0.07;
  }

  // Separation
  for (const o of enemies) {
    if (o === e || o.dead) continue;
    const ox = p.x - o.h.position.x;
    const oz = p.z - o.h.position.z;
    const od = Math.hypot(ox, oz);
    if (od > 0.01 && od < 1.15) {
      p.x += (ox / od) * dt * 1.8;
      p.z += (oz / od) * dt * 1.8;
    }
  }
  collideCircleXZ(p, cfg.brute ? 0.85 : 0.52, world.colliders, world.circles);
  e.h.position.y = 0;
}

function enemyShoot(e) {
  if (e.dead || S.mode !== 'playing') return;
  const from = e.h.position.clone().setY(1.52);
  const to = player.pos.clone();
  to.y = (player.crouch ? 1.05 : 1.38) + rr(-0.22, 0.35);
  const d = from.distanceTo(to);
  const spread = clamp(d * 0.026, 0, 1.45) * (e.boss ? 0.64 : 1);
  to.x += rr(-spread, spread);
  to.y += rr(-spread * 0.4, spread * 0.25);
  to.z += rr(-spread, spread);
  const dir = to.clone().sub(from).normalize();
  const mesh = new THREE.Mesh(shotGeo, shotMat);
  mesh.position.copy(from);
  scene.add(mesh);
  enemyShots.push({ mesh, dir, speed: 40, life: 2.1, dmg: (e.boss ? 9.5 : 6.2) * S.diff });
  spawnTracer(from, from.clone().addScaledVector(dir, Math.min(d, 22)), 0xff7a3a);
  audio.enemyShot();
}

function updateEnemyShots(dt) {
  for (let i = enemyShots.length - 1; i >= 0; i--) {
    const s = enemyShots[i];
    const prev = s.mesh.position.clone();
    s.mesh.position.addScaledVector(s.dir, s.speed * dt);
    const next = s.mesh.position;
    s.life -= dt;

    // FIX v1 BUG: real cover blocks enemy bullets!
    if (segmentBlockedByCover(prev, next, world.colliders, world.circles)) {
      spawnBurst(next, 0xffc070, 7, 2.5, 0.055, 0.3, -4);
      scene.remove(s.mesh);
      enemyShots.splice(i, 1);
      continue;
    }

    const pp = player.pos.clone();
    pp.y += player.crouch ? 0.95 : 1.28;
    const hitPlayer = next.distanceTo(pp) < 0.95;
    const expired = next.y < 0 || s.life <= 0 || Math.abs(next.x) > 125 || Math.abs(next.z) > 125;

    if (hitPlayer) {
      damagePlayer(s.dmg, prev);
      spawnBurst(next, 0xff5a2a, 7, 2.2, 0.06, 0.3);
      scene.remove(s.mesh);
      enemyShots.splice(i, 1);
    } else if (expired) {
      scene.remove(s.mesh);
      enemyShots.splice(i, 1);
    }
  }
}

function clearEnemies() {
  for (const e of enemies) if (e.h.parent) scene.remove(e.h);
  enemies.length = 0;
  for (const s of enemyShots) scene.remove(s.mesh);
  enemyShots.length = 0;
  $('bossBar').classList.add('hidden');
}

function spawnWave(center, n, types) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = rr(0, Math.PI * 2);
    const r = rr(9, 22);
    const p = V3(clamp(center.x + Math.cos(a) * r, -110, 110), 0, clamp(center.z + Math.sin(a) * r, -110, 110));
    collideCircleXZ(p, 0.7, world.colliders, world.circles);
    out.push(spawnEnemy(pick(types), p));
  }
  return out;
}

/* ============================================================
   MARA & TOMÁS ALLY COMBAT AI
   ============================================================ */
function updateAllies(dt, t) {
  // Position Mara dynamically based on mission stage
  const isTruckDefend = !S.isHorde && S.chapter === 2 && S.stage?.type === 'defend';
  const maraTarget = isTruckDefend
    ? POS.truck.clone().add(V3(-4.2, 0, 2.4))
    : player.pos.clone().add(V3(Math.cos(S.yaw) * 3.2 + Math.sin(S.yaw) * 2.5, 0, -Math.sin(S.yaw) * 3.2 + Math.cos(S.yaw) * 2.5));

  const mdx = maraTarget.x - mara.g.position.x;
  const mdz = maraTarget.z - mara.g.position.z;
  const mdist = Math.hypot(mdx, mdz);
  let maraMoved = false;

  if (mdist > (isTruckDefend ? 1.0 : 2.6)) {
    const sp = mdist > 14 ? 8.8 : 5.4;
    mara.g.position.x += (mdx / mdist) * sp * dt;
    mara.g.position.z += (mdz / mdist) * sp * dt;
    collideCircleXZ(mara.g.position, 0.55, world.colliders, world.circles);
    mara.g.position.y = 0;
    mara.g.rotation.y += wrapAngle(Math.atan2(mdx, mdz) - mara.g.rotation.y) * Math.min(1, dt * 8);
    maraMoved = true;
  }

  // Mara scans & shoots nearest visible enemy!
  maraShootCd -= dt;
  let nearest = null;
  let bestD = 32;
  for (const e of enemies) {
    if (e.dead) continue;
    const d = e.h.position.distanceTo(mara.g.position);
    if (d < bestD) {
      const losBlocked = segmentBlockedByCover(
        mara.g.position.clone().setY(1.5),
        e.h.position.clone().setY(1.3),
        world.colliders,
        world.circles
      );
      if (!losBlocked) {
        bestD = d;
        nearest = e;
      }
    }
  }
  if (nearest) {
    const ex = nearest.h.position.x - mara.g.position.x;
    const ez = nearest.h.position.z - mara.g.position.z;
    mara.g.rotation.y += wrapAngle(Math.atan2(ex, ez) - mara.g.rotation.y) * Math.min(1, dt * 10);
    if (maraShootCd <= 0 && !isTruckDefend) {
      maraShootCd = rr(0.75, 1.25);
      const from = mara.g.position.clone().setY(1.48);
      const to = nearest.h.position.clone().setY(1.25);
      spawnTracer(from, to, 0x4cd4be);
      audio.allyShot();
      damageEnemy(nearest, 16 + S.confianza * 4, 'torso', to, false);
    }
  }

  // Mara walk / idle animation (GLB mixer or procedural articulated limbs)
  if (mara.isGLB && mara.mixer) {
    mara.mixer.update(dt);
    mara.setAnim(maraMoved ? 'run' : 'idle');
  } else if (maraMoved) {
    maraPhase += dt * 9.5;
    mara.legL.rotation.x = Math.sin(maraPhase) * 0.65;
    mara.legR.rotation.x = -Math.sin(maraPhase) * 0.65;
    mara.body.position.y = Math.abs(Math.sin(maraPhase)) * 0.05;
  } else {
    mara.legL.rotation.x = damp(mara.legL.rotation.x, 0, 8, dt);
    mara.legR.rotation.x = damp(mara.legR.rotation.x, 0, 8, dt);
    mara.body.position.y = Math.sin(t * 1.6) * 0.02;
  }

  // Tomás joins Plaza assault in Ep 3 when player earned high trust (confianza >= 2) or during Horde!
  const tomasActive = (!S.isHorde && S.chapter === 3 && S.confianza >= 2) || S.isHorde;
  if (tomasActive) {
    tomas.g.visible = true;
    const tTarget = player.pos.clone().add(V3(-Math.cos(S.yaw) * 4.2, 0, Math.sin(S.yaw) * 4.2));
    const tdx = tTarget.x - tomas.g.position.x;
    const tdz = tTarget.z - tomas.g.position.z;
    const tdist = Math.hypot(tdx, tdz);
    let tMoved = false;
    if (tdist > 3.2) {
      const sp = tdist > 14 ? 8.2 : 5.0;
      tomas.g.position.x += (tdx / tdist) * sp * dt;
      tomas.g.position.z += (tdz / tdist) * sp * dt;
      collideCircleXZ(tomas.g.position, 0.55, world.colliders, world.circles);
      tomas.g.rotation.y += wrapAngle(Math.atan2(tdx, tdz) - tomas.g.rotation.y) * Math.min(1, dt * 8);
      tMoved = true;
    }
    if (tomas.mixer) {
      tomas.mixer.update(dt);
      tomas.setAnim(tMoved ? 'run' : 'idle');
    }
    tomasShootCd -= dt;
    if (nearest && tomasShootCd <= 0) {
      tomasShootCd = rr(0.95, 1.5);
      const from = tomas.g.position.clone().setY(1.48);
      const to = nearest.h.position.clone().setY(1.3);
      spawnTracer(from, to, 0xffd23e);
      audio.allyShot();
      damageEnemy(nearest, 18, 'torso', to, false);
    }
  } else if (tomas.mixer) {
    tomas.mixer.update(dt);
  }
}

/* ============================================================
   FRAG GRENADES [G] & PICKUPS (SCRAP, AMMO, MEDKIT, GRENADE, FUEL)
   ============================================================ */
const grenades = [];
const grenGeo = new THREE.SphereGeometry(0.11, 10, 8);
const grenMat = new THREE.MeshStandardMaterial({ color: 0x3b4830, roughness: 0.5, metalness: 0.6 });

function throwGrenade() {
  if (S.mode !== 'playing') return;
  if (S.grenades <= 0) {
    audio.dry();
    toast('SIN GRANADAS', 'Consigue más en cajas o en la Mesa [B]');
    return;
  }
  S.grenades--;
  updateTacticalHUD();
  audio.grenadeThrow();
  if (Math.random() < 0.6) triggerRadio('elian_grenade');

  const dir = V3(0, 0, -1).applyEuler(new THREE.Euler(S.pitch, S.yaw, 0, 'YXZ')).normalize();
  const m = new THREE.Mesh(grenGeo, grenMat);
  m.position.copy(camera.position).addScaledVector(dir, 0.7);
  const light = new THREE.PointLight(0xff3018, 8, 5, 2);
  m.add(light);
  scene.add(m);
  const vel = dir.multiplyScalar(17).add(V3(0, 5.2, 0));
  grenades.push({ m, light, vel, fuse: 1.65 });
}

function updateGrenades(dt) {
  for (let i = grenades.length - 1; i >= 0; i--) {
    const g = grenades[i];
    g.fuse -= dt;
    g.vel.y -= 14 * dt;
    const prev = g.m.position.clone();
    g.m.position.addScaledVector(g.vel, dt);
    if (g.m.position.y < 0.14) {
      g.m.position.y = 0.14;
      g.vel.y = Math.abs(g.vel.y) * 0.42;
      g.vel.x *= 0.72;
      g.vel.z *= 0.72;
    }
    if (segmentBlockedByCover(prev, g.m.position, world.colliders, world.circles)) {
      g.m.position.copy(prev);
      g.vel.x *= -0.45;
      g.vel.z *= -0.45;
    }
    g.light.intensity = Math.sin(g.fuse * 26) > 0 ? 12 : 1;

    if (g.fuse <= 0) {
      explodeGrenade(g.m.position);
      scene.remove(g.m);
      grenades.splice(i, 1);
    }
  }
}

function explodeGrenade(pos) {
  audio.explosion();
  spawnBurst(pos.clone().setY(pos.y + 0.3), 0xff8c2a, 42, 7.5, 0.16, 0.75, -6);
  spawnBurst(pos.clone().setY(pos.y + 0.5), 0x453d36, 26, 4.5, 0.24, 0.95, 1.5);
  spawnShockRing(pos, 0xff9a38, 8.2);
  const distPlayer = pos.distanceTo(player.pos);
  if (distPlayer < 16) shake = Math.min(0.95, shake + (1 - distPlayer / 16) * 0.65);

  const radius = 7.6;
  for (const e of [...enemies]) {
    if (e.dead) continue;
    const d = e.h.position.distanceTo(pos);
    if (d <= radius) {
      const dmg = (1 - (d / radius) * 0.55) * 190;
      damageEnemy(e, dmg, 'torso', e.h.position.clone().setY(1.1), true);
    }
  }
}

function clearGrenades() {
  for (const g of grenades) scene.remove(g.m);
  grenades.length = 0;
}

function useMedkit() {
  if (S.mode !== 'playing') return;
  if (S.hp >= S.maxHp) {
    toast('SALUD AL MÁXIMO', '');
    return;
  }
  if (S.medkits <= 0) {
    audio.dry();
    toast('SIN BOTIQUINES', 'Compra en la Mesa [B] o saquea enemigos');
    return;
  }
  S.medkits--;
  S.hp = Math.min(S.maxHp, S.hp + 45);
  audio.medkit();
  toast('+45 SALUD', 'Botiquín aplicado');
  updateHealthHUD();
  updateTacticalHUD();
}

const pickups = [];
function spawnPickup(kind, pos, y = 1.0, value = 15) {
  const grp = new THREE.Group();
  grp.position.set(pos.x, y, pos.z);
  let ringColor = 0xffd23e;

  if (kind === 'medkit') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.3), new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.55 }));
    grp.add(b);
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.32), new THREE.MeshBasicMaterial({ color: 0xd83a2a })));
    grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.32), new THREE.MeshBasicMaterial({ color: 0xd83a2a })));
    ringColor = 0x8cc652;
  } else if (kind === 'ammo') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.34), new THREE.MeshStandardMaterial({ color: 0x565e44, roughness: 0.65, metalness: 0.3 }));
    grp.add(b);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.36), new THREE.MeshStandardMaterial({ color: 0xe0b03b, roughness: 0.5 }));
    s.position.y = 0.08;
    grp.add(s);
    ringColor = 0xffd23e;
  } else if (kind === 'grenade') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshStandardMaterial({ color: 0x425236, roughness: 0.5, metalness: 0.5 }));
    grp.add(b);
    ringColor = 0xff6230;
  } else if (kind === 'scrap') {
    const g = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), new THREE.MeshStandardMaterial({ color: 0xffa83e, emissive: 0x5a2808, roughness: 0.35, metalness: 0.8 }));
    grp.add(g);
    ringColor = 0xffb347;
  } else {
    // Fuel canister
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.64, 0.28), new THREE.MeshStandardMaterial({ color: 0xb02e1a, roughness: 0.5, metalness: 0.35 }));
    grp.add(b);
    const hnd = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.08), tex.darkMetal);
    hnd.position.y = 0.37;
    grp.add(hnd);
    ringColor = 0xff7a2f;
  }

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.04, 8, 22),
    new THREE.MeshBasicMaterial({ color: ringColor })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -y + 0.12;
  grp.add(ring);
  scene.add(grp);
  pickups.push({ grp, kind, value, t: rr(0, 6) });
}

function clearPickups() {
  for (const p of pickups) scene.remove(p.grp);
  pickups.length = 0;
}

function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.t += dt;
    p.grp.rotation.y += dt * 1.9;
    p.grp.position.y = (p.kind === 'scrap' ? 0.75 : 1.0) + Math.sin(p.t * 2.5) * 0.12;
    const d = Math.hypot(player.pos.x - p.grp.position.x, player.pos.z - p.grp.position.z);
    if (d < 2.2) {
      if (p.kind === 'medkit') {
        if (S.hp < S.maxHp * 0.85) {
          S.hp = Math.min(S.maxHp, S.hp + 35);
          toast('+35 SALUD', 'Botiquín recogido');
          updateHealthHUD();
        } else if (S.medkits < 3) {
          S.medkits++;
          toast('+1 BOTIQUÍN [Q]', `Tienes ${S.medkits}/3`);
        } else {
          continue;
        }
        audio.pickup();
      } else if (p.kind === 'ammo') {
        ammoReserve[0] += 60;
        ammoReserve[1] += 12;
        ammoReserve[2] += 36;
        ammoReserve[3] += 8;
        toast('MUNICIÓN +', 'Arsenal recargado');
        audio.pickup();
        updateAmmoHUD();
      } else if (p.kind === 'grenade') {
        S.grenades = Math.min(6, S.grenades + 1);
        toast('+1 GRANADA [G]', `Tienes ${S.grenades}`);
        audio.pickup();
      } else if (p.kind === 'scrap') {
        S.scrap += p.value;
        audio.scrap();
        if (!S.workbenchHinted && S.scrap >= 50) {
          S.workbenchHinted = true;
          triggerRadio('mara_workbench');
        }
      } else if (p.kind === 'fuel') {
        audio.pickup();
        toast('COMBUSTIBLE RECOGIDO', '');
        if (S.stage && S.stage.type === 'collect') {
          S.stage.collected = (S.stage.collected || 0) + 1;
          updateObjectiveHUD();
          if (S.stage.collected >= S.stage.need) completeStage();
        }
      }
      updateTacticalHUD();
      scene.remove(p.grp);
      pickups.splice(i, 1);
    }
  }
}

/* ============================================================
   CAMPAIGN & HORDE FLOW
   ============================================================ */
function persistState() {
  if (S.isHorde) return;
  saveCampaignProgress({
    chapter: S.chapter,
    stage: S.stageIdx,
    unlocked: S.unlocked,
    hp: Math.round(S.hp),
    medkits: S.medkits,
    grenades: S.grenades,
    scrap: S.scrap,
    confianza: S.confianza,
    flags: S.flags,
    upgrades: S.upgrades,
    weapons_unlocked: S.weaponsUnlocked,
    ammo_mag: ammoInMag,
    ammo_reserve: ammoReserve,
    horde_unlocked: true,
  });
}

function faceToward(pos, from) {
  S.yaw = Math.atan2(-(pos.x - from.x), -(pos.z - from.z));
  S.pitch = 0;
}

function hideAllViewmodels() {
  Object.values(viewmodels.models).forEach((v) => (v.g.visible = false));
}

function showCurrentWeapon() {
  hideAllViewmodels();
  const id = BASE_WEAPONS[curWpn].id;
  if (viewmodels.models[id]) viewmodels.models[id].g.visible = true;
}

function startMission(chIdx, fromSave = false) {
  S.isHorde = false;
  S.chapter = clamp(chIdx, 0, CHAPTERS.length - 1);
  const ch = CHAPTERS[S.chapter];
  S.stageIdx = fromSave ? clamp(S.stageIdx || 0, 0, ch.stages.length - 1) : 0;

  world.setAtmosphere(ch.atmosphere || 'ep1');
  audio.setMood(S.chapter === 0 ? 'prologue' : 'explore');
  $('hordeBanner').classList.add('hidden');

  clearEnemies();
  clearPickups();
  clearGrenades();

  player.pos.copy(ch.start);
  player.vy = 0;
  player.onGround = true;
  S.hp = clamp(S.hp || 100, 50, S.maxHp);

  // Position Mara & Tomás at chapter home
  mara.g.visible = true;
  mara.g.position.copy(ch.maraHome || POS.safe);
  tomas.g.visible = S.chapter === 1 || (S.chapter === 3 && S.confianza >= 2);
  if (S.chapter === 3 && S.confianza >= 2) {
    tomas.g.position.copy(POS.south).add(V3(-3.5, 0, -2));
    triggerRadio('tomas_support');
  }

  // Prologue starts with Pistol only; Episode 1+ unlocks AK
  if (ch.onlyPistol) {
    S.weaponsUnlocked = [false, false, true, false];
    curWpn = 2;
  } else {
    S.weaponsUnlocked[0] = true;
    S.weaponsUnlocked[2] = true;
    if (S.chapter >= 2) S.weaponsUnlocked[1] = true;
    if (S.chapter >= 3) S.weaponsUnlocked[3] = true;
    if (!S.weaponsUnlocked[curWpn]) curWpn = 0;
  }

  faceToward(ch.stages[S.stageIdx].pos, player.pos);
  beginPlay();
  toast(`${ch.tag} · ${ch.name}`, 'Sigue la columna de luz amarilla');
  startStage(S.stageIdx);
  persistState();
}

function startHordeMode() {
  S.isHorde = true;
  S.diff = parseFloat($('selDiff').value);
  S.diffName = $('selDiff').options[$('selDiff').selectedIndex].text.toLowerCase().includes('apocal')
    ? 'apocaliptica'
    : S.diff < 0.9
    ? 'superviviente'
    : 'normal';
  resetRun(true);
  S.weaponsUnlocked = [true, true, true, true];
  S.scrap = 95;
  S.medkits = 2;
  S.grenades = 3;
  ammoReserve = [180, 36, 96, 24];
  ammoInMag = BASE_WEAPONS.map((w, i) => activeWeaponStats(i).mag);
  curWpn = 0;

  world.setAtmosphere('ep3');
  clearEnemies();
  clearPickups();
  clearGrenades();

  player.pos.copy(POS.plaza).add(V3(0, 0, 12));
  player.vy = 0;
  player.onGround = true;
  mara.g.visible = true;
  mara.g.position.copy(player.pos).add(V3(3, 0, -2));
  tomas.g.visible = true;
  tomas.g.position.copy(player.pos).add(V3(-3, 0, -2));

  faceToward(POS.monument, player.pos);
  S.hordeWave = 0;
  S.hordeIntermission = 0;
  beginPlay();
  triggerRadio('horde_start');
  startNextHordeWave();
}

function startNextHordeWave() {
  S.hordeWave++;
  S.hordeIntermission = 0;
  S.hordePending = 5 + S.hordeWave * 3;
  S.hordeSpawnT = 0.6;
  audio.setMood(S.hordeWave % 5 === 0 ? 'boss' : 'combat');
  $('hordeBanner').textContent = `☠ HORDA · OLEADA ${S.hordeWave}`;
  $('hordeBanner').classList.remove('hidden');
  toast(`OLEADA ${S.hordeWave}`, S.hordeWave % 3 === 0 ? '¡Llegan Brutos y Acechadores!' : 'Defiende la Plaza Central');
  updateObjectiveHUD();
}

function checkHordeWaveClear() {
  if (!S.isHorde || S.hordeIntermission > 0) return;
  const alive = enemies.filter((e) => !e.dead).length;
  if (S.hordePending <= 0 && alive === 0) {
    S.hordeIntermission = 15;
    S.scrap += 45 + S.hordeWave * 15;
    S.hp = Math.min(S.maxHp, S.hp + 25);
    updateHealthHUD();
    updateTacticalHUD();
    audio.objective();
    audio.setMood('explore');
    triggerRadio('horde_clear');
    toast(`¡OLEADA ${S.hordeWave} DESPEJADA!`, '+Chatarra · Pulsa [B] para mejorar armas (15s)');
  }
}

function beginPlay() {
  S.mode = 'playing';
  S.suppressPause = false;
  $('drama').classList.add('hidden');
  $('menu').classList.add('hidden');
  $('pauseOv').classList.add('hidden');
  $('deathOv').classList.add('hidden');
  $('winOv').classList.add('hidden');
  $('workbenchOv').classList.add('hidden');
  $('lbOv').classList.add('hidden');
  $('hud').classList.remove('hidden');
  showCurrentWeapon();
  if (S.touchMode) $('touchUI').classList.remove('hidden');
  else canvas.requestPointerLock?.();
  updateAmmoHUD();
  updateHealthHUD();
  updateTacticalHUD();
  updateFlagsHUD();
  updateWeaponSlots();
  if (!S.startTime) S.startTime = performance.now();
}

function startStage(idx) {
  const ch = CHAPTERS[S.chapter];
  S.stageIdx = idx;
  const def = ch.stages[idx];
  S.stage = {
    ...def,
    kills: 0,
    collected: 0,
    hold: 0,
    spawned66: false,
    spawned33: false,
    ambushed: false,
    startPos: player.pos.clone(),
    startYaw: S.yaw,
    holdSpawnStep: 0,
  };
  clearEnemies();
  clearPickups();

  if (def.radio) triggerRadio(def.radio);
  if (def.type === 'collect' && def.cans) def.cans.forEach((p) => spawnPickup('fuel', p, 1.05));
  if (def.spawn) def.spawn.forEach(([type, n]) => spawnWave(def.pos, n, [type]));

  if (def.type === 'boss') {
    audio.setMood('boss');
    spawnEnemy('director', def.pos.clone().add(V3(0, 0, -6)));
    spawnWave(def.pos, 2, ['merodeador']);
    $('bossBar').classList.remove('hidden');
    updateBossBar();
  } else if (def.type === 'defend') {
    audio.setMood('combat');
    spawnWave(def.pos, 3, ['infectado', 'acechador', 'merodeador']);
    S.stage.spawnT = 2.4;
    if (S.flags.helped) {
      S.scrap += 55;
      toast('SUPERVIVIENTE RESCATADO', 'Reforzó el camión · +55 Chatarra');
      updateTacticalHUD();
    }
  } else if (def.type === 'hold') {
    audio.setMood('combat');
    spawnWave(def.pos, 2, ['infectado']);
  } else if (def.type === 'kill') {
    audio.setMood('combat');
  } else {
    audio.setMood(S.chapter === 0 ? 'prologue' : 'explore');
  }

  world.beacon.position.copy(objectivePos()).setY(0);
  updateObjectiveHUD();
  if (def.hint) showHint(def.hint, 9500);
  audio.objective();
  persistState();
}

function objectivePos() {
  if (S.isHorde) return POS.monument.clone();
  const st = S.stage;
  if (!st) return POS.plaza;
  if (st.type === 'collect') {
    const left = pickups.filter((p) => p.kind === 'fuel');
    if (left.length) {
      let best = left[0];
      let bd = 1e9;
      for (const p of left) {
        const d = p.grp.position.distanceTo(player.pos);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      return best.grp.position.clone().setY(0);
    }
  }
  return st.pos.clone();
}

function updateObjectiveHUD() {
  if (S.isHorde) {
    $('objCap').textContent = `MODO HORDA · OLEADA ${S.hordeWave}`;
    const alive = enemies.filter((e) => !e.dead).length + S.hordePending;
    $('objTxt').textContent =
      S.hordeIntermission > 0
        ? `Pausa táctica: mejora tus armas [B]`
        : 'Sobrevive y protege la Plaza Central';
    $('objCnt').textContent =
      S.hordeIntermission > 0
        ? `Siguiente oleada en ${Math.ceil(S.hordeIntermission)} s`
        : `${alive} enemigos restantes · Bajas: ${S.kills}`;
    return;
  }
  if (!S.stage) return;
  const st = S.stage;
  const ch = CHAPTERS[S.chapter];
  $('objCap').textContent = `${ch.tag} · ${ch.name}`;
  $('objTxt').textContent = st.text;
  let cnt = '';
  if (st.type === 'goto') {
    const dist = Math.round(Math.hypot(player.pos.x - st.pos.x, player.pos.z - st.pos.z));
    cnt = `Distancia: ${dist} m · Aliada Mara activa`;
  } else if (st.type === 'kill') cnt = `${Math.min(st.kills || 0, st.need)} / ${st.need} bajas`;
  else if (st.type === 'boss') {
    const b = enemies.find((e) => e.boss && !e.dead);
    cnt = b ? `Salud del Director: ${Math.max(0, Math.ceil((b.hp / b.maxHp) * 100))}%` : '';
  } else if (st.type === 'collect') cnt = `${st.collected || 0} / ${st.need} bidones`;
  else if (st.type === 'defend') cnt = `${Math.min(st.kills || 0, st.need)} / ${st.need} repelidos`;
  else if (st.type === 'hold') cnt = `Mantén E · ${Math.round(((st.hold || 0) / (st.seconds || 3.5)) * 100)}%`;
  $('objCnt').textContent = cnt;
}

function showHint(html, ms = 6500) {
  const h = $('hint');
  h.innerHTML = html;
  h.classList.remove('hidden');
  hintT = ms / 1000;
}

function toast(big, sub = '') {
  const t = $('toast');
  $('toastBig').textContent = big;
  $('toastSub').textContent = sub;
  t.classList.remove('hidden', 'show');
  void t.offsetWidth;
  t.classList.add('show');
  setTimeout(() => t.classList.add('hidden'), 2650);
}

function hitmark(crit = false) {
  const h = $('hitmark');
  h.classList.toggle('crit', crit);
  h.classList.remove('pop');
  void h.offsetWidth;
  h.classList.add('pop');
}

function completeStage() {
  if (!S.stage || S.mode !== 'playing') return;
  audio.objective();
  const ch = CHAPTERS[S.chapter];
  const next = S.stageIdx + 1;
  S.stage = null;
  if (next < ch.stages.length) {
    toast('OBJETIVO COMPLETO', '');
    setTimeout(() => {
      if (S.mode === 'playing') startStage(next);
    }, 850);
  } else {
    completeChapter();
  }
}

function checkStageKills() {
  const st = S.stage;
  if (!st) return;
  if (st.type === 'kill' && st.kills >= st.need) {
    toast('ZONA DESPEJADA', 'Bien hecho, Elián');
    setTimeout(() => completeStage(), 350);
  } else if (st.type === 'defend' && st.kills >= st.need) {
    toast('¡CAMIÓN REPARADO!', 'Mara: «¡Todos arriba!»');
    setTimeout(() => completeStage(), 350);
  } else if (st.type === 'boss') {
    const bossDead = !enemies.some((e) => e.boss && !e.dead);
    if (bossDead) {
      $('bossBar').classList.add('hidden');
      toast('EL DIRECTOR HA CAÍDO', 'Ahora conecta el repetidor del monumento');
      setTimeout(() => completeStage(), 650);
    }
  }
  updateObjectiveHUD();
}

function completeChapter() {
  S.stage = null;
  clearEnemies();
  clearPickups();
  S.unlocked = setUnlockedChapter(Math.min(CHAPTERS.length - 1, S.chapter + 1));

  if (S.chapter === 0) {
    S.weaponsUnlocked[0] = true;
    S.scrap += 45;
    persistState();
    setTimeout(() => {
      startDrama(
        SCENES.prologueOutro,
        () =>
          startDrama(
            SCENES.intro1,
            () => startMission(1),
            'JUGAR EPISODIO 1',
            'EPISODIO 1 · EL DESPERTAR',
            '214 días después. El Rifle AK está listo.'
          ),
        'CONTINUAR AL DÍA 214',
        'FIN DEL PRÓLOGO',
        'Sobreviviste a la noche del Pulso.'
      );
    }, 1000);
  } else if (S.chapter === 1) {
    S.weaponsUnlocked[1] = true;
    ammoReserve[1] += 24;
    S.scrap += 60;
    toast('ESCOPETA · ÓXIDO DESBLOQUEADA', 'Pulsa [2] · +60 Chatarra para mejoras [B]');
    persistState();
    setTimeout(() => {
      startDrama(
        SCENES.after1,
        () => startMission(2),
        'JUGAR EPISODIO 2',
        'FIN DEL EPISODIO 1',
        'El convoy te espera en el depósito de combustible.'
      );
    }, 1400);
  } else if (S.chapter === 2) {
    S.weaponsUnlocked[3] = true;
    ammoReserve[3] += 18;
    ammoReserve[0] += 90;
    S.scrap += 80;
    triggerRadio('tomas_sniper');
    toast('FRANCOTIRADOR · FRECUENCIA DESBLOQUEADO', 'Pulsa [4] · +80 Chatarra para mejoras [B]');
    persistState();
    setTimeout(() => {
      startDrama(
        SCENES.after2,
        () => startMission(3),
        'JUGAR EPISODIO 3',
        'FIN DEL EPISODIO 2',
        'El asalto final por la Plaza Central.'
      );
    }, 1400);
  } else {
    persistState();
    setTimeout(() => {
      startDrama(
        SCENES.endingFinal,
        () => {
          const endKey = resolveEnding(S.flags, S.confianza);
          const sc = endKey === 'amanecer' ? SCENES.endingTrue : endKey === 'verdad' ? SCENES.endingGood : SCENES.endingDark;
          const title = endKey === 'amanecer' ? 'AMANECER EN EL PUERTO' : endKey === 'verdad' ? 'LA VERDAD' : 'LA FRECUENCIA';
          startDrama(sc, () => showVictory(endKey), 'VER RESUMEN FINAL', title, 'Puerto Ceniza — Día 215.');
        },
        'TOMAR LA DECISIÓN FINAL',
        'EL DIRECTOR HA CAÍDO',
        'El Canal 9 espera tus palabras.'
      );
    }, 1200);
  }
}

async function showVictory(endKey) {
  S.mode = 'victory';
  S.suppressPause = true;
  if (document.pointerLockElement) document.exitPointerLock();
  clearEnemies();
  clearPickups();
  hideAllViewmodels();
  $('hud').classList.add('hidden');
  $('touchUI').classList.add('hidden');
  $('sniperScope').classList.add('hidden');

  const secs = Math.max(1, Math.floor((performance.now() - S.startTime) / 1000));
  const acc = S.shots ? Math.round(clamp(S.hits / S.shots, 0, 1) * 100) : 0;
  const score = calculateScore({
    kills: S.kills,
    accuracy: acc,
    deaths: S.deaths,
    diff: S.diff,
    ending: endKey,
    mode: 'campaign',
  });

  $('stScore').textContent = score.toLocaleString('es-419');
  $('stTime').textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('stKills').textContent = S.kills;
  $('stAcc').textContent = `${acc}%`;

  const titles = {
    amanecer: ['FINAL VERDADERO · AMANECER', 'AMANECER EN <span>EL PUERTO</span>', 'Gracias a tus decisiones (rescate + convoy + verdad), cien refugios respondieron en el Canal 9.'],
    verdad: ['FINAL DE LA RESISTENCIA', 'LA <span>VERDAD</span>', 'Transmitiste la verdad y rompiste el silencio del Pulso. El convoy partió hacia el norte.'],
    frecuencia: ['FINAL OSCURO', 'LA <span>FRECUENCIA</span>', 'Aceptaste el trato. Las familias salieron vivas, pero el Director sigue controlando Puerto Ceniza.'],
  };
  const [kick, heading, desc] = titles[endKey] || titles.verdad;
  $('winKick').textContent = kick;
  $('winHeading').innerHTML = heading;
  $('winText').textContent = desc;
  $('winOv').classList.remove('hidden');

  clearLocalSave();
  refreshMenuUI();

  // Submit score & ending telemetry to Base44 (with local fallback)
  await submitLeaderboardEntry({
    player_name: getPlayerAlias(),
    mode: 'campaign',
    difficulty: S.diffName,
    score,
    kills: S.kills,
    accuracy: acc,
    waves_survived: 0,
    duration_seconds: secs,
    ending: endKey,
  });
  await recordEndingTelemetry({
    ending: endKey,
    helped_survivor: Boolean(S.flags.helped),
    shared_supplies: Boolean(S.flags.shared),
    confianza: S.confianza,
    difficulty: S.diffName,
  });
  const tel = await fetchEndingTelemetry();
  $('telemetryBox').innerHTML = `
    <div class="tTitle">TELEMETRÍA GLOBAL DE DECISIONES (${isCloudEnabled() ? 'BASE44 NUBE' : 'REGISTRO LOCAL'})</div>
    <div class="telBarRow"><span>Final Amanecer</span><div class="telBarTrack"><i style="width:${tel.amanecer}%"></i></div><b>${tel.amanecer}%</b></div>
    <div class="telBarRow"><span>Final La Verdad</span><div class="telBarTrack"><i style="width:${tel.verdad}%"></i></div><b>${tel.verdad}%</b></div>
    <div class="telBarRow"><span>Final La Frecuencia</span><div class="telBarTrack"><i style="width:${tel.frecuencia}%"></i></div><b>${tel.frecuencia}%</b></div>
    <div class="telBarRow"><span>Rescató al superviviente</span><div class="telBarTrack"><i style="width:${tel.helped}%"></i></div><b>${tel.helped}%</b></div>
    <div class="telBarRow"><span>Compartió suministros</span><div class="telBarTrack"><i style="width:${tel.shared}%"></i></div><b>${tel.shared}%</b></div>
  `;
}

function restartStage() {
  if (S.isHorde) {
    startHordeMode();
    return;
  }
  const st = S.stage;
  if (!st) return;
  player.pos.copy(st.startPos || CHAPTERS[S.chapter].stages[S.stageIdx].pos);
  S.yaw = st.startYaw ?? S.yaw;
  S.pitch = 0;
  S.hp = S.maxHp;
  clearEnemies();
  clearPickups();
  clearGrenades();
  startStage(S.stageIdx);
}

/* ============================================================
   COMBAT: PLAYER SHOOTING & WEAPON HANDLING
   ============================================================ */
const raycaster = new THREE.Raycaster();

function switchWeapon(i) {
  if (i < 0 || i >= BASE_WEAPONS.length) return;
  if (i === curWpn || !S.weaponsUnlocked[i] || reloadT > 0) return;
  curWpn = i;
  switchT = 0.3;
  firing = false;
  ads = false;
  $('sniperScope').classList.add('hidden');
  showCurrentWeapon();
  audio.cock();
  updateAmmoHUD();
  updateWeaponSlots();
}

function startReload() {
  const w = activeWeaponStats();
  if (reloadT > 0 || ammoInMag[curWpn] >= w.mag) return;
  if (ammoReserve[curWpn] <= 0) {
    audio.dry();
    toast('SIN RESERVA', 'Recoge munición o compra en la Mesa [B]');
    return;
  }
  reloadT = w.reload;
  $('reloadTxt').classList.remove('hidden');
  audio.reload();
}

function finishReload() {
  const w = activeWeaponStats();
  const take = Math.min(w.mag - ammoInMag[curWpn], ammoReserve[curWpn]);
  ammoInMag[curWpn] += take;
  ammoReserve[curWpn] -= take;
  reloadT = 0;
  $('reloadTxt').classList.add('hidden');
  updateAmmoHUD();
}

function muzzleWorld() {
  const vm = viewmodels.models[BASE_WEAPONS[curWpn].id];
  vm.tip.updateWorldMatrix(true, false);
  return V3().setFromMatrixPosition(vm.tip.matrixWorld);
}

function shoot() {
  const w = activeWeaponStats();
  if (reloadT > 0 || switchT > 0) return;
  if (ammoInMag[curWpn] <= 0) {
    audio.dry();
    fireCd = 0.3;
    startReload();
    return;
  }
  fireCd = w.rate / 1000;
  ammoInMag[curWpn]--;
  S.shots++;
  audio.shot(w.id);

  recoil = Math.min(1, recoil + w.kick * 3.1);
  shake = Math.min(0.55, shake + (w.id === 'shotgun' || w.id === 'sniper' ? 0.14 : 0.045));
  S.pitch = clamp(S.pitch + w.kick * (ads ? 0.5 : 0.9), -1.45, 1.45);
  if (w.id === 'shotgun' || w.id === 'sniper') pumpT = 1;
  if (w.id === 'pistol') slideT = 1;
  viewmodels.ejectShell(w.id, camera.quaternion);

  const mw = muzzleWorld();
  flash.position.copy(mw);
  flash.material.rotation = rr(0, 6.28);
  const fs = w.id === 'shotgun' ? 0.85 : w.id === 'sniper' ? 0.72 : 0.5;
  flash.scale.set(fs * rr(0.8, 1.3), fs * rr(0.8, 1.3), 1);
  flashMat.opacity = 0.95;
  flashLight.position.copy(mw);
  flashLight.intensity = w.id === 'shotgun' ? 58 : 30;

  const baseDir = V3(0, 0, -1).applyEuler(new THREE.Euler(S.pitch, S.yaw, 0, 'YXZ'));
  const spread = ads ? w.adsSpread : w.spread;
  let anyHit = false;
  const enemyMeshes = hitMeshList();

  for (let p = 0; p < w.pellets; p++) {
    const dir = baseDir.clone();
    dir.x += rr(-spread, spread);
    dir.y += rr(-spread, spread);
    dir.z += rr(-spread, spread);
    dir.normalize();

    raycaster.set(camera.position, dir);
    raycaster.far = 280;
    const hits = raycaster.intersectObjects([...enemyMeshes, ...world.worldHit], false);
    let end = camera.position.clone().addScaledVector(dir, 140);
    if (hits.length) {
      const h = hits[0];
      end = h.point.clone();
      const e = h.object.userData.enemy;
      if (e && !e.dead) {
        anyHit = true;
        const falloff = w.id === 'sniper' ? 1 : clamp(1 - h.distance / 140, 0.45, 1);
        damageEnemy(e, w.dmg * falloff, h.object.userData.part, h.point, true);
      } else {
        spawnBurst(h.point, 0xcbb28a, 7, 2.2, 0.05, 0.35, -3);
      }
    }
    spawnTracer(mw, end, w.id === 'sniper' ? 0x7fe0d0 : p === 0 ? 0xffd98a : 0xffb060);
  }
  if (anyHit) S.hits++;
  if (ammoInMag[curWpn] === 0) {
    setTimeout(() => {
      if (S.mode === 'playing') startReload();
    }, 320);
  }
  updateAmmoHUD();
}

async function damagePlayer(dmg, fromPos) {
  if (S.mode !== 'playing' || dmg <= 0) return;
  S.hp -= dmg;
  dmgFlash = 1;
  if (fromPos) {
    dmgDirAng = Math.atan2(fromPos.x - player.pos.x, -(fromPos.z - player.pos.z)) + S.yaw;
  }
  dmgDirT = 1;
  audio.hurt();
  shake = Math.min(0.7, shake + 0.18);
  updateHealthHUD();

  if (S.hp > 0 && S.hp < 35 && S.lowHpRadioCd <= 0) {
    S.lowHpRadioCd = 20;
    triggerRadio('mara_lowhp');
  }

  if (S.hp <= 0) {
    S.hp = 0;
    S.deaths++;
    S.mode = 'dead';
    S.suppressPause = true;
    if (document.pointerLockElement) document.exitPointerLock();
    firing = false;
    ads = false;
    $('sniperScope').classList.add('hidden');
    $('touchUI').classList.add('hidden');
    $('deathOv').classList.remove('hidden');

    if (S.isHorde) {
      const secs = Math.max(1, Math.floor((performance.now() - S.startTime) / 1000));
      const acc = S.shots ? Math.round(clamp(S.hits / S.shots, 0, 1) * 100) : 0;
      const score = calculateScore({
        kills: S.kills,
        accuracy: acc,
        waves: S.hordeWave,
        diff: S.diff,
        mode: 'horde',
      });
      $('deathTitle').innerHTML = `HORDA · <span>OLEADA ${S.hordeWave}</span>`;
      $('deathDesc').textContent = `Caíste defendiendo la Plaza Central. Tu puntaje se guardó en el Ranking.`;
      $('hordeEndStats').classList.remove('hidden');
      $('hordeEndStats').innerHTML = `<div id="statsGrid">
        <div class="stat"><div class="v">${score.toLocaleString('es-419')}</div><div class="k">PUNTAJE</div></div>
        <div class="stat"><div class="v">${S.hordeWave}</div><div class="k">OLEADA</div></div>
        <div class="stat"><div class="v">${S.kills}</div><div class="k">BAJAS</div></div>
        <div class="stat"><div class="v">${acc}%</div><div class="k">PUNTERÍA</div></div>
      </div>`;
      $('btnRespawn').textContent = 'REINTENTAR HORDA';
      await submitLeaderboardEntry({
        player_name: getPlayerAlias(),
        mode: 'horde',
        difficulty: S.diffName,
        score,
        kills: S.kills,
        accuracy: acc,
        waves_survived: S.hordeWave,
        duration_seconds: secs,
        ending: 'none',
      });
    } else {
      $('deathTitle').innerHTML = 'HAS CAÍDO<span>.</span>';
      $('deathDesc').textContent = 'Ceniza sobre ceniza. Mara te arrastra de vuelta al último punto seguro.';
      $('hordeEndStats').classList.add('hidden');
      $('btnRespawn').textContent = 'REAPARECER';
    }
  }
}

/* ============================================================
   HUD & 3D WORKBENCH & BASE44 LEADERBOARD UI
   ============================================================ */
function updateBossBar() {
  const b = enemies.find((e) => e.boss && !e.dead);
  if (!b) {
    $('bossBar').classList.add('hidden');
    return;
  }
  $('bossBarFill').style.width = `${clamp((b.hp / b.maxHp) * 100, 0, 100)}%`;
}

function updateHealthHUD() {
  const pct = clamp((S.hp / S.maxHp) * 100, 0, 100);
  $('healthFill').style.width = `${pct}%`;
  $('healthFill').classList.toggle('low', pct < 35);
  $('hpNum').textContent = Math.ceil(S.hp);
}

function updateTacticalHUD() {
  $('medkitBadge').textContent = `[Q] BOTIQUINES ×${S.medkits}`;
  $('scrapBadge').textContent = `⚙ CHATARRA: ${S.scrap}`;
  $('grenadeBadge').textContent = `[G] GRANADAS ×${S.grenades}`;
}

function updateAmmoHUD() {
  const w = activeWeaponStats();
  const el = $('ammoTxt');
  el.innerHTML = `${ammoInMag[curWpn]} <small>/ ${ammoReserve[curWpn]}</small>`;
  el.classList.toggle('low', ammoInMag[curWpn] <= Math.ceil(w.mag * 0.25));
  const lv = w.levelTotal > 0 ? ` [NV.${w.levelTotal}]` : '';
  $('weaponName').textContent = `${w.name}${lv}`;
}

function updateWeaponSlots() {
  $('wpnSlots').innerHTML = BASE_WEAPONS.map((w, i) => {
    const locked = !S.weaponsUnlocked[i];
    return `<b class="${i === curWpn ? 'on' : ''}" style="${locked ? 'opacity:.35;text-decoration:line-through' : ''}">${locked ? '🔒 ' : ''}${w.shortName}</b>`;
  }).join('');
}

function updateFlagsHUD() {
  const parts = [];
  if (S.confianza > 0) parts.push(`♥ Confianza Mara ×${S.confianza}`);
  if (S.flags.helped) parts.push('Superviviente a salvo');
  if (S.flags.shared) parts.push('Convoy abastecido');
  $('flags').textContent = parts.join(' · ') || '♥ Mara te cubre · [B] Mejoras';
}

function openWorkbench() {
  if (S.mode !== 'playing' && S.mode !== 'paused') return;
  S.mode = 'workbench';
  S.suppressPause = true;
  firing = false;
  ads = false;
  $('sniperScope').classList.add('hidden');
  $('pauseOv').classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  renderWorkbench();
  $('workbenchOv').classList.remove('hidden');
}

function closeWorkbench() {
  if (S.mode !== 'workbench') return;
  $('workbenchOv').classList.add('hidden');
  S.mode = 'playing';
  S.suppressPause = false;
  updateAmmoHUD();
  updateTacticalHUD();
  persistState();
  if (!S.touchMode) canvas.requestPointerLock?.();
}

function renderWorkbench() {
  $('wbScrapVal').textContent = `⚙ CHATARRA DISPONIBLE: ${S.scrap}`;
  const tilts = [
    { ry: 8, tz: 4 },
    { ry: 3, tz: 18 },
    { ry: -3, tz: 18 },
    { ry: -8, tz: 4 },
  ];
  $('wbCards').innerHTML = BASE_WEAPONS.map((w, idx) => {
    const locked = !S.weaponsUnlocked[idx];
    const u = S.upgrades[w.id] || { dmg: 0, mag: 0, reload: 0 };
    const eff = activeWeaponStats(idx);
    const rows = [
      ['dmg', 'DAÑO', `${eff.dmg}`, u.dmg],
      ['mag', 'CARGADOR', `${eff.mag}`, u.mag],
      ['reload', 'RECARGA', `${eff.reload}s`, u.reload],
    ]
      .map(([key, label, val, lvl]) => {
        const maxed = lvl >= MAX_UPGRADE_LEVEL;
        const cost = getUpgradeCost(w.id, key, lvl);
        const pct = Math.round(((lvl + 1) / (MAX_UPGRADE_LEVEL + 1)) * 100);
        return `
          <div class="wbStatRow">
            <div class="wbStatTop"><span>${label} · NV.${lvl}/${MAX_UPGRADE_LEVEL}</span><span>${val}</span></div>
            <div class="wbBar"><i style="width:${pct}%"></i></div>
            <button class="wbUpBtn" data-up="${w.id}:${key}" ${locked || maxed || S.scrap < cost ? 'disabled' : ''}>
              ${locked ? 'BLOQUEADA' : maxed ? 'MÁXIMO ★' : `MEJORAR · ⚙ ${cost}`}
            </button>
          </div>`;
      })
      .join('');

    return `
      <div class="wbCard ${locked ? 'locked' : ''}" style="--ry:${tilts[idx].ry}deg;--tz:${tilts[idx].tz}px">
        <div class="slot">SLOT ${w.slot}${locked ? ' · 🔒' : ''}</div>
        <div class="wname">${w.name}</div>
        ${rows}
      </div>`;
  }).join('');

  $('wbCards').querySelectorAll('[data-up]').forEach((btn) => {
    btn.onclick = () => {
      const [wid, stat] = btn.dataset.up.split(':');
      const res = applyWeaponUpgrade(S, wid, stat);
      if (res.ok) {
        audio.upgrade();
        if (stat === 'mag') {
          const i = BASE_WEAPONS.findIndex((x) => x.id === wid);
          if (i >= 0) ammoInMag[i] = activeWeaponStats(i).mag;
        }
        renderWorkbench();
      }
    };
  });

  $('wbShop').innerHTML = Object.values(SHOP_ITEMS)
    .map(
      (it) => `
      <div class="shopItem">
        <div><b>${it.label}</b><small>${it.desc}</small></div>
        <button class="wbUpBtn" data-shop="${it.id}" ${S.scrap < it.cost ? 'disabled' : ''}>⚙ ${it.cost}</button>
      </div>`
    )
    .join('');

  $('wbShop').querySelectorAll('[data-shop]').forEach((btn) => {
    btn.onclick = () => {
      const it = SHOP_ITEMS[btn.dataset.shop];
      if (!it || S.scrap < it.cost) return;
      S.scrap -= it.cost;
      if (it.id === 'ammo') {
        ammoReserve[0] += 60;
        ammoReserve[1] += 12;
        ammoReserve[2] += 36;
        ammoReserve[3] += 8;
      } else if (it.id === 'medkit') {
        S.medkits = Math.min(3, S.medkits + 1);
      } else if (it.id === 'grenade') {
        S.grenades = Math.min(6, S.grenades + 2);
      }
      audio.pickup();
      renderWorkbench();
    };
  });
}

async function openLeaderboard(filter = 'all') {
  $('lbOv').classList.remove('hidden');
  $('lbList').innerHTML = '<div style="padding:18px;color:#b7a98f">Cargando supervivientes…</div>';
  const res = await fetchLeaderboard(filter, 12);
  $('lbSource').textContent = res.cloud ? 'BASE44 · RANKING GLOBAL EN VIVO' : 'BASE44 · RANKING LOCAL (LISTO PARA NUBE)';
  $('lbList').innerHTML = res.rows
    .map((r, idx) => {
      const rank = `#${String(idx + 1).padStart(2, '0')}`;
      const meta =
        r.mode === 'horde'
          ? `HORDA · OLEADA ${r.waves_survived || 1} · ${r.kills || 0} BAJAS`
          : `CAMPAÑA · ${(r.difficulty || 'normal').toUpperCase()} · ${(r.ending || 'verdad').toUpperCase()}`;
      return `<div class="lbRow">
        <div class="lbRank ${idx === 0 ? 'top' : ''}">${rank}</div>
        <div><div class="lbName">${r.player_name}</div><div class="lbMeta">${meta}</div></div>
        <div class="lbPts">${Number(r.score || 0).toLocaleString('es-419')} PTS</div>
      </div>`;
    })
    .join('');
}

/* ============================================================
   COMPASS & MINIMAP
   ============================================================ */
{
  const strip = $('compassStrip');
  let html = '';
  for (let rep = -1; rep <= 1; rep++) {
    for (let d = 0; d < 360; d += 15) {
      const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
      html += `<span class="${d === 0 ? 'cN' : ''}" style="position:absolute;left:${(rep * 360 + d) * 3.2}px">${labels[d] || '·'}</span>`;
    }
  }
  strip.innerHTML = html;
  strip.style.width = '3500px';
  for (let rep = -1; rep <= 1; rep++) {
    const s = document.createElement('span');
    s.className = 'cObj cObjMark';
    s.textContent = '◆';
    s.style.cssText = `position:absolute;top:9px;left:${rep * 360 * 3.2}px`;
    s.dataset.rep = rep;
    strip.appendChild(s);
  }
}

const mmCtx = $('minimap').getContext('2d');
function drawMinimap() {
  const W = 148;
  const C = W / 2;
  const scale = W / 250;
  mmCtx.clearRect(0, 0, W, W);
  mmCtx.fillStyle = '#1c1611';
  mmCtx.fillRect(0, 0, W, W);
  mmCtx.strokeStyle = 'rgba(200,170,110,.32)';
  mmCtx.lineWidth = 17 * scale;
  mmCtx.beginPath();
  mmCtx.moveTo(C, C - 250 * scale);
  mmCtx.lineTo(C, C + 250 * scale);
  mmCtx.moveTo(C - 250 * scale, C);
  mmCtx.lineTo(C + 250 * scale, C);
  mmCtx.stroke();

  const toMap = (x, z) => [C + x * scale, C + z * scale];
  const op = objectivePos();
  const [ox, oy] = toMap(op.x - player.pos.x, op.z - player.pos.z);
  const pulse = 1 + Math.sin(performance.now() / 220) * 0.25;
  mmCtx.fillStyle = '#ffd23e';
  mmCtx.save();
  mmCtx.translate(clamp(ox, 7, W - 7), clamp(oy, 7, W - 7));
  mmCtx.rotate(Math.PI / 4);
  mmCtx.fillRect(-4 * pulse, -4 * pulse, 8 * pulse, 8 * pulse);
  mmCtx.restore();

  for (const e of enemies) {
    if (e.dead) continue;
    const [ex, ey] = toMap(e.h.position.x - player.pos.x, e.h.position.z - player.pos.z);
    if (Math.hypot(ex - C, ey - C) > C - 4) continue;
    mmCtx.fillStyle = e.boss || e.cfg.brute ? '#ff2a12' : '#e63b2e';
    mmCtx.beginPath();
    mmCtx.arc(ex, ey, e.boss ? 5 : 3, 0, Math.PI * 2);
    mmCtx.fill();
  }
  const [mx, my] = toMap(mara.g.position.x - player.pos.x, mara.g.position.z - player.pos.z);
  if (Math.hypot(mx - C, my - C) < C - 3) {
    mmCtx.fillStyle = '#4cd4be';
    mmCtx.beginPath();
    mmCtx.arc(mx, my, 3.6, 0, Math.PI * 2);
    mmCtx.fill();
  }
  mmCtx.save();
  mmCtx.translate(C, C);
  mmCtx.rotate(-S.yaw);
  mmCtx.fillStyle = '#fff';
  mmCtx.beginPath();
  mmCtx.moveTo(0, -8);
  mmCtx.lineTo(5, 6);
  mmCtx.lineTo(0, 3);
  mmCtx.lineTo(-5, 6);
  mmCtx.closePath();
  mmCtx.fill();
  mmCtx.restore();
}

/* ============================================================
   INPUT & MENU WIRING
   ============================================================ */
const keys = {};
const mouseSway = { x: 0, y: 0 };

addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyM') {
    const next = !audio.muted;
    audio.setMuted(next);
    voice.setMuted(next);
    $('muteBtn').textContent = next ? '🔇' : '🔊';
  }
  if (S.mode === 'drama' && (e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault();
    cinematics.nextLine();
    return;
  }
  if (S.mode === 'workbench' && (e.code === 'KeyB' || e.code === 'Escape')) {
    e.preventDefault();
    closeWorkbench();
    return;
  }
  if (S.mode === 'playing') {
    if (e.code === 'KeyR') startReload();
    if (e.code === 'Digit1') switchWeapon(0);
    if (e.code === 'Digit2') switchWeapon(1);
    if (e.code === 'Digit3') switchWeapon(2);
    if (e.code === 'Digit4') switchWeapon(3);
    if (e.code === 'KeyG') throwGrenade();
    if (e.code === 'KeyQ') useMedkit();
    if (e.code === 'KeyB') openWorkbench();
    if (e.code === 'Space') e.preventDefault();
  }
});
addEventListener('keyup', (e) => (keys[e.code] = false));

canvas.addEventListener('mousedown', (e) => {
  audio.init();
  if (S.mode !== 'playing' || S.touchMode) return;
  if (!document.pointerLockElement) {
    canvas.requestPointerLock?.();
    return;
  }
  if (e.button === 0) {
    firing = true;
    triggerHeld = true;
  }
  if (e.button === 2) {
    ads = true;
    if (BASE_WEAPONS[curWpn].scoped) $('sniperScope').classList.remove('hidden');
  }
});
addEventListener('mouseup', (e) => {
  if (e.button === 0) firing = false;
  if (e.button === 2) {
    ads = false;
    $('sniperScope').classList.add('hidden');
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || S.mode !== 'playing') return;
  const sens = ads ? (BASE_WEAPONS[curWpn].scoped ? 0.00055 : 0.0011) : 0.0021;
  S.yaw -= e.movementX * sens;
  S.pitch = clamp(S.pitch - e.movementY * sens, -1.45, 1.45);
  mouseSway.x = clamp(mouseSway.x - e.movementX * 0.0006, -0.05, 0.05);
  mouseSway.y = clamp(mouseSway.y + e.movementY * 0.0006, -0.04, 0.04);
});
canvas.addEventListener('wheel', (e) => {
  if (S.mode !== 'playing') return;
  const d = e.deltaY > 0 ? 1 : -1;
  let n = curWpn;
  for (let k = 0; k < BASE_WEAPONS.length; k++) {
    n = (n + d + BASE_WEAPONS.length) % BASE_WEAPONS.length;
    if (S.weaponsUnlocked[n]) break;
  }
  switchWeapon(n);
});

document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && S.mode === 'playing' && !S.suppressPause && !S.touchMode) {
    S.mode = 'paused';
    firing = false;
    ads = false;
    $('sniperScope').classList.add('hidden');
    $('pauseOv').classList.remove('hidden');
    $('pauseInfo').textContent = S.isHorde
      ? `Modo Horda · Oleada ${S.hordeWave} — Bajas: ${S.kills}`
      : `${CHAPTERS[S.chapter].tag} · ${CHAPTERS[S.chapter].name} — ${S.stage ? S.stage.text : ''}`;
  }
  if (document.pointerLockElement) S.suppressPause = false;
});

// Touch controls
const touch = { moveX: 0, moveY: 0, lookId: null, lx: 0, ly: 0, fire: false };
function bindHold(id, on, off) {
  const el = $(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.init(); on(); });
  el.addEventListener('pointerup', (e) => { e.preventDefault(); off?.(); });
  el.addEventListener('pointerleave', () => off?.());
  el.addEventListener('pointercancel', () => off?.());
}
bindHold('btnFire', () => { touch.fire = true; firing = true; }, () => { touch.fire = false; firing = false; });
bindHold('btnAds', () => {
  ads = !ads;
  $('sniperScope').classList.toggle('hidden', !(ads && BASE_WEAPONS[curWpn].scoped));
});
bindHold('btnJump', () => (keys.Space = true), () => (keys.Space = false));
bindHold('btnReload', () => startReload());
bindHold('btnUse', () => (keys.KeyE = true), () => (keys.KeyE = false));
bindHold('btnGren', () => throwGrenade());
bindHold('btnMed', () => useMedkit());
bindHold('btnWpn', () => {
  let n = curWpn;
  for (let k = 0; k < BASE_WEAPONS.length; k++) {
    n = (n + 1) % BASE_WEAPONS.length;
    if (S.weaponsUnlocked[n]) break;
  }
  switchWeapon(n);
});

{
  const base = $('joyBase');
  const knob = $('joyKnob');
  let jid = null;
  const setKnob = (dx, dy) => (knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`);
  base.addEventListener('pointerdown', (e) => { jid = e.pointerId; base.setPointerCapture(jid); });
  base.addEventListener('pointermove', (e) => {
    if (e.pointerId !== jid) return;
    const r = base.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > 44) { dx *= 44 / m; dy *= 44 / m; }
    setKnob(dx, dy);
    touch.moveX = dx / 44;
    touch.moveY = dy / 44;
  });
  const end = (e) => { if (e.pointerId === jid) { jid = null; touch.moveX = touch.moveY = 0; setKnob(0, 0); } };
  base.addEventListener('pointerup', end);
  base.addEventListener('pointercancel', end);
}

$('subtitle').addEventListener('click', () => { if (S.mode === 'drama') cinematics.nextLine(); });
$('skipBtn').addEventListener('click', (e) => { e.stopPropagation(); cinematics.skip(); });

function resetRun(horde = false) {
  S.kills = 0;
  S.deaths = 0;
  S.shots = 0;
  S.hits = 0;
  S.confianza = 0;
  S.flags = {};
  S.hp = S.maxHp;
  S.medkits = 1;
  S.grenades = 2;
  S.scrap = horde ? 95 : 30;
  S.upgrades = createDefaultUpgrades();
  S.weaponsUnlocked = [true, false, true, false];
  S.startTime = performance.now();
  ammoInMag = BASE_WEAPONS.map((w) => w.mag);
  ammoReserve = BASE_WEAPONS.map((w) => w.reserve);
  curWpn = 0;
}

function refreshMenuUI() {
  const sv = loadLocalSave();
  $('btnContinue').disabled = !sv;
  $('inpAlias').value = getPlayerAlias();
  $('cloudBadge').textContent = isCloudEnabled() ? '☁ BASE44 NUBE ACTIVA' : '☁ BASE44 MODO LOCAL';

  const row = $('epRow');
  row.innerHTML = '';
  const fan = [
    { ry: 14, tz: 0 },
    { ry: 7, tz: 16 },
    { ry: 0, tz: 32 },
    { ry: -7, tz: 16 },
    { ry: -14, tz: 0 },
  ];

  CHAPTERS.forEach((ch, i) => {
    const unlocked = i <= Math.max(1, S.unlocked);
    const b = document.createElement('button');
    b.className = 'epCard';
    b.disabled = !unlocked;
    b.style.setProperty('--ry', `${fan[i].ry}deg`);
    b.style.setProperty('--tz', `${fan[i].tz}px`);
    b.innerHTML = `<div class="n">${ch.tag}</div><div class="t">${ch.name}</div><div class="d">${ch.desc}</div><span class="badge">${unlocked ? 'JUGAR CAPÍTULO ▸' : 'BLOQUEADO 🔒'}</span>`;
    b.onclick = () => {
      audio.init();
      audio.ui();
      applySelectedDiff();
      resetRun(false);
      if (i === 0) {
        startDrama(SCENES.prologueIntro, () => startMission(0), 'JUGAR PRÓLOGO', 'PRÓLOGO · DÍA 0', 'El Pulso duró once segundos.');
      } else if (i === 1) {
        startDrama(SCENES.intro1, () => startMission(1), 'JUGAR EPISODIO 1', 'EPISODIO 1 · EL DESPERTAR', 'Día 214 tras el Pulso.');
      } else {
        startMission(i);
      }
    };
    row.appendChild(b);
  });

  // 5th 3D Fan Card: Modo Horda
  const hb = document.createElement('button');
  hb.className = 'epCard horde';
  hb.style.setProperty('--ry', `${fan[4].ry}deg`);
  hb.style.setProperty('--tz', `${fan[4].tz}px`);
  hb.innerHTML = `<div class="n">MODO ARCADE</div><div class="t">HORDA · LA PLAZA</div><div class="d">Oleadas infinitas con Mara y Tomás, chatarra, mejoras y Ranking Global Base44.</div><span class="badge">TOP 100 🏆</span>`;
  hb.onclick = () => {
    audio.init();
    audio.ui();
    startHordeMode();
  };
  row.appendChild(hb);
}

function applySelectedDiff() {
  S.diff = parseFloat($('selDiff').value);
  S.diffName = S.diff >= 1.4 ? 'apocaliptica' : S.diff <= 0.8 ? 'superviviente' : 'normal';
}

$('inpAlias').addEventListener('change', (e) => setPlayerAlias(e.target.value));
$('btnNew').onclick = () => {
  audio.init();
  audio.ui();
  applySelectedDiff();
  resetRun(false);
  clearLocalSave();
  startDrama(SCENES.prologueIntro, () => startMission(0), 'JUGAR PRÓLOGO', 'PRÓLOGO · DÍA 0', 'Los 11 segundos en que cayó Puerto Ceniza.');
};
$('btnContinue').onclick = async () => {
  audio.init();
  audio.ui();
  applySelectedDiff();
  const sv = await loadCampaignProgress();
  if (!sv) return;
  S.chapter = sv.chapter ?? 0;
  S.stageIdx = sv.stage ?? 0;
  S.hp = sv.hp || 100;
  S.medkits = sv.medkits ?? 1;
  S.grenades = sv.grenades ?? 2;
  S.scrap = sv.scrap ?? 30;
  S.confianza = sv.confianza ?? 0;
  S.flags = sv.flags || {};
  S.upgrades = sv.upgrades || createDefaultUpgrades();
  if (Array.isArray(sv.weapons_unlocked)) S.weaponsUnlocked = sv.weapons_unlocked;
  if (Array.isArray(sv.ammo_mag)) ammoInMag = sv.ammo_mag;
  if (Array.isArray(sv.ammo_reserve)) ammoReserve = sv.ammo_reserve;
  S.startTime = performance.now();
  startMission(S.chapter, true);
};
$('btnHorde').onclick = () => { audio.init(); audio.ui(); startHordeMode(); };
$('btnLeaderboard').onclick = () => { audio.init(); audio.ui(); openLeaderboard('all'); };
$('btnCloseLb').onclick = () => $('lbOv').classList.add('hidden');
$('btnDeathLb').onclick = () => openLeaderboard(S.isHorde ? 'horde' : 'campaign');
$('btnWinLb').onclick = () => openLeaderboard('campaign');
$('btnWinHorde').onclick = () => { $('winOv').classList.add('hidden'); startHordeMode(); };
$('btnCloseWb').onclick = closeWorkbench;
$('btnPauseWb').onclick = openWorkbench;
$('btnResume').onclick = () => {
  audio.init();
  audio.ui();
  $('pauseOv').classList.add('hidden');
  S.mode = 'playing';
  if (!S.touchMode) canvas.requestPointerLock?.();
  else $('touchUI').classList.remove('hidden');
};
$('btnRestartStage').onclick = () => {
  audio.init();
  audio.ui();
  $('pauseOv').classList.add('hidden');
  S.mode = 'playing';
  restartStage();
  if (!S.touchMode) canvas.requestPointerLock?.();
};
$('btnRespawn').onclick = () => {
  audio.init();
  audio.ui();
  $('deathOv').classList.add('hidden');
  S.mode = 'playing';
  restartStage();
  if (!S.touchMode) canvas.requestPointerLock?.();
  else $('touchUI').classList.remove('hidden');
};
$('btnPlayAgain').onclick = () => {
  audio.init();
  resetRun(false);
  $('winOv').classList.add('hidden');
  startDrama(SCENES.prologueIntro, () => startMission(0), 'JUGAR PRÓLOGO', 'PRÓLOGO · DÍA 0', 'De vuelta a Puerto Ceniza.');
};
$('btnQuitMenu').onclick = goMenu;
$('btnDeathMenu').onclick = goMenu;
$('btnWinMenu').onclick = goMenu;
$('muteBtn').onclick = () => {
  audio.init();
  const next = !audio.muted;
  audio.setMuted(next);
  voice.setMuted(next);
  $('muteBtn').textContent = next ? '🔇' : '🔊';
};
$('selQual').onchange = (e) => {
  const q = e.target.value;
  if (q === 'high') { useComposer = true; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); }
  else if (q === 'mid') { useComposer = true; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); }
  else { useComposer = false; renderer.setPixelRatio(1); }
  onResize();
};
document.querySelectorAll('[data-lb]').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('[data-lb]').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    openLeaderboard(b.dataset.lb);
  };
});

function goMenu() {
  S.mode = 'menu';
  S.suppressPause = true;
  voice.stopAll();
  audio.setMood('explore');
  world.setAtmosphere('ep1');
  if (document.pointerLockElement) document.exitPointerLock();
  clearEnemies();
  clearPickups();
  clearGrenades();
  hideAllViewmodels();
  ['pauseOv', 'deathOv', 'winOv', 'workbenchOv', 'lbOv', 'hud', 'touchUI', 'drama', 'sniperScope'].forEach((id) =>
    $(id).classList.add('hidden')
  );
  $('menu').classList.remove('hidden');
  refreshMenuUI();
}

refreshMenuUI();

/* ============================================================
   MAIN LOOP
   ============================================================ */
const clock = new THREE.Clock();
let mmTimer = 0;
let elapsed = 0;

function updateInteract(dt) {
  const st = S.stage;
  const el = $('interact');
  if (!st || st.type !== 'hold') {
    el.classList.add('hidden');
    return;
  }
  const d = Math.hypot(player.pos.x - st.pos.x, player.pos.z - st.pos.z);
  if (d < 4.8) {
    el.classList.remove('hidden');
    if (keys.KeyE) {
      st.hold = (st.hold || 0) + dt;
      $('intRing').style.setProperty('--p', clamp(st.hold / st.seconds, 0, 1));
      $('intRing').textContent = '⚡';
      if (Math.random() < dt * 8) spawnBurst(st.pos.clone().setY(2.4), 0xffd23e, 5, 1.5, 0.05, 0.3, -1);
      updateObjectiveHUD();
      if (st.hold >= st.seconds) {
        el.classList.add('hidden');
        toast(S.chapter === 3 ? '¡CANAL 9 EN VIVO!' : 'ANTENA ACTIVADA', 'Todo Puerto Ceniza escucha');
        setTimeout(() => completeStage(), 450);
      }
    } else {
      $('intRing').textContent = 'E';
      $('intRing').style.setProperty('--p', clamp((st.hold || 0) / st.seconds, 0, 1));
    }
  } else {
    el.classList.add('hidden');
    if ((st.hold || 0) > 0) {
      st.hold = Math.max(0, st.hold - dt * 0.05);
      updateObjectiveHUD();
    }
  }
}

function animateWeapon(dt, moving) {
  const w = activeWeaponStats();
  const vm = viewmodels.models[w.id];
  if (!vm) return;
  const m = vm.g;
  // Hide viewmodel cleanly when looking through sniper scope
  m.visible = !(ads && w.scoped);
  const hipPos = V3(0.25, -0.25, -0.56);
  const adsPos = V3(0, -0.115, -0.48);
  const target = ads ? adsPos : hipPos;
  mouseSway.x = damp(mouseSway.x, 0, 7, dt);
  mouseSway.y = damp(mouseSway.y, 0, 7, dt);
  const bobX = moving ? Math.sin(bobT) * 0.012 : 0;
  const bobY = moving ? Math.abs(Math.cos(bobT)) * 0.014 : 0;
  let dip = 0;
  if (reloadT > 0) {
    const p = 1 - reloadT / w.reload;
    dip = Math.sin(clamp(p, 0, 1) * Math.PI) * 0.16;
    if (vm.mag) vm.mag.position.y = -0.09 - Math.sin(clamp(p, 0, 1) * Math.PI) * 0.14;
  } else if (vm.mag) {
    vm.mag.position.y = damp(vm.mag.position.y, -0.09, 14, dt);
  }
  const raise = switchT > 0 ? Math.sin((switchT / 0.3) * Math.PI * 0.5) * 0.28 : 0;

  m.position.x = damp(m.position.x, target.x + bobX + (ads ? 0 : mouseSway.x), 16, dt);
  m.position.y = damp(m.position.y, target.y - bobY - dip - raise + (ads ? 0 : mouseSway.y), 16, dt);
  m.position.z = damp(m.position.z, target.z + recoil * 0.085, 18, dt);
  m.rotation.x = damp(m.rotation.x, (ads ? 0 : 0.02) - dip * 0.85 + recoil * 0.06, 14, dt);
  m.rotation.z = damp(m.rotation.z, ads ? 0 : mouseSway.x * 1.4, 10, dt);
  m.rotation.y = damp(m.rotation.y, ads ? 0 : -mouseSway.x * 0.8, 10, dt);

  if (vm.pump) vm.pump.position.z = -0.44 + (pumpT > 0 ? Math.sin((1 - pumpT) * Math.PI) * 0.16 : 0);
  if (vm.bolt) vm.bolt.rotation.z = pumpT > 0 ? Math.sin((1 - pumpT) * Math.PI) * 1.1 : 0;
  if (vm.slide) vm.slide.position.z = -0.11 + slideT * 0.065;
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  const t = elapsed;

  world.updateAmbient(dt, t);
  viewmodels.updateShells(dt);

  // Update bursts & shock rings
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.t += dt;
    const arr = b.pts.geometry.attributes.position.array;
    for (let j = 0; j < b.vel.length; j++) {
      const v = b.vel[j];
      v.y += b.grav * dt;
      arr[j * 3] += v.x * dt;
      arr[j * 3 + 1] += v.y * dt;
      arr[j * 3 + 2] += v.z * dt;
      if (arr[j * 3 + 1] < 0.05) { arr[j * 3 + 1] = 0.05; v.y *= -0.3; }
    }
    b.pts.geometry.attributes.position.needsUpdate = true;
    b.pts.material.opacity = 1 - b.t / b.life;
    if (b.t >= b.life) {
      scene.remove(b.pts);
      b.pts.geometry.dispose();
      b.pts.material.dispose();
      bursts.splice(i, 1);
    }
  }
  for (let i = shockRings.length - 1; i >= 0; i--) {
    const r = shockRings[i];
    r.t += dt;
    const p = r.t / r.life;
    r.ring.scale.setScalar(1 + p * r.maxScale);
    r.ring.material.opacity = (1 - p) * 0.85;
    if (r.t >= r.life) {
      scene.remove(r.ring);
      r.ring.geometry.dispose();
      r.ring.material.dispose();
      shockRings.splice(i, 1);
    }
  }
  for (const tr of tracers) {
    if (tr.t > 0) {
      tr.t -= dt;
      tr.m.material.opacity = Math.max(0, tr.t / 0.075) * 0.92;
      if (tr.t <= 0) tr.m.visible = false;
    }
  }
  if (flashMat.opacity > 0) flashMat.opacity = Math.max(0, flashMat.opacity - dt * 14);
  if (flashLight.intensity > 0) flashLight.intensity = Math.max(0, flashLight.intensity - dt * 380);

  if (relicHelmet) relicHelmet.rotation.y += dt * 0.85;

  if (S.mode === 'menu') {
    const a = t * 0.048;
    camera.position.set(Math.cos(a) * 66, 13 + Math.sin(t * 0.12) * 3, Math.sin(a) * 66);
    camera.lookAt(-4, 3, -6);
    camera.fov = damp(camera.fov, 54, 3, dt);
    camera.updateProjectionMatrix();
    if (tomas.mixer) tomas.mixer.update(dt);
    if (mara.mixer) mara.mixer.update(dt);
  } else if (S.mode === 'drama') {
    cinematics.update(dt, t);
  } else if (S.mode === 'playing' || S.mode === 'paused' || S.mode === 'workbench' || S.mode === 'dead' || S.mode === 'victory') {
    if (S.mode === 'playing') {
      if (S.lowHpRadioCd > 0) S.lowHpRadioCd -= dt;
      const w = activeWeaponStats();
      const fwd = V3(-Math.sin(S.yaw), 0, -Math.cos(S.yaw));
      const right = V3(Math.cos(S.yaw), 0, -Math.sin(S.yaw));
      let ix = 0;
      let iz = 0;
      if (keys.KeyW || keys.ArrowUp) iz += 1;
      if (keys.KeyS || keys.ArrowDown) iz -= 1;
      if (keys.KeyA || keys.ArrowLeft) ix -= 1;
      if (keys.KeyD || keys.ArrowRight) ix += 1;
      ix += touch.moveX;
      iz += -touch.moveY;
      const ilen = Math.hypot(ix, iz);
      if (ilen > 1) { ix /= ilen; iz /= ilen; }
      const sprint = (keys.ShiftLeft || keys.ShiftRight) && iz > 0 && !ads && S.stamina > 0.02;
      player.crouch = Boolean(keys.KeyC);
      let speed = ads ? 2.6 : sprint ? 8.4 : 5.3;
      if (player.crouch) speed = 2.4;
      if (sprint) S.stamina = Math.max(0, S.stamina - dt * 0.28);
      else S.stamina = Math.min(1, S.stamina + dt * 0.18);

      const moveDir = fwd.clone().multiplyScalar(iz).addScaledVector(right, ix);
      player.pos.addScaledVector(moveDir, speed * dt);
      collideCircleXZ(player.pos, 0.55, world.colliders, world.circles);

      if (keys.Space && player.onGround && !player.crouch) {
        player.vy = 4.7;
        player.onGround = false;
        audio.jump();
      }
      player.vy -= 11.2 * dt;
      player.pos.y += player.vy * dt;
      if (player.pos.y <= 0) {
        player.pos.y = 0;
        player.vy = 0;
        player.onGround = true;
      }

      const moving = ilen > 0.1 && player.onGround;
      if (moving) bobT += dt * (sprint ? 11 : 8);
      const eyeY = player.crouch ? 1.18 : 1.66;
      camera.position.set(player.pos.x, player.pos.y + eyeY + Math.sin(bobT * 2) * 0.026 * (moving ? 1 : 0), player.pos.z);

      fireCd -= dt;
      const wAuto = w.auto || touch.fire;
      if (firing && (wAuto || triggerHeld) && fireCd <= 0) {
        shoot();
        if (!w.auto && !touch.fire) triggerHeld = false;
      }
      if (!firing) triggerHeld = false;
      if (reloadT > 0) {
        reloadT -= dt;
        if (reloadT <= 0) finishReload();
      }
      if (switchT > 0) switchT -= dt;
      if (pumpT > 0) pumpT = Math.max(0, pumpT - dt * 2.5);
      if (slideT > 0) slideT = Math.max(0, slideT - dt * 10);
      recoil = damp(recoil, 0, 9, dt);
      animateWeapon(dt, moving);
      updateInteract(dt);

      // FIX v1 BUG: complete `type: 'goto'` stages cleanly on arrival!
      const st = S.stage;
      if (st && st.type === 'goto') {
        const d = Math.hypot(player.pos.x - st.pos.x, player.pos.z - st.pos.z);
        if (st.ambush && !st.ambushed && d < 32) {
          st.ambushed = true;
          st.ambush.forEach(([type, n]) =>
            spawnWave(player.pos.clone().add(V3(rr(-14, 14), 0, rr(-14, 14))), n, [type])
          );
          toast('¡EMBOSCADA!', 'Cúbrete detrás de autos o barricadas');
          audio.groan();
          audio.setMood('combat');
        }
        if (checkGotoComplete(st, player.pos)) {
          completeStage();
        } else {
          updateObjectiveHUD();
        }
      }

      // Defend spawner
      if (st && st.type === 'defend' && (st.kills || 0) < st.need) {
        st.spawnT = (st.spawnT || 2) - dt;
        const alive = enemies.filter((e) => !e.dead).length;
        if (st.spawnT <= 0 && alive < (st.cap || 5)) {
          st.spawnT = rr(2.1, 3.2);
          spawnWave(st.pos, 2, [Math.random() < 0.5 ? 'infectado' : Math.random() < 0.6 ? 'acechador' : 'merodeador']);
        }
      }

      // Hold spawner
      if (st && st.type === 'hold' && st.hold > 0) {
        const step = Math.floor((st.hold / st.seconds) * 3);
        if (step > (st.holdSpawnStep || 0)) {
          st.holdSpawnStep = step;
          spawnWave(st.pos, 2, ['infectado', 'merodeador']);
          toast('¡VIENEN POR LA ANTENA!', 'Mantén la posición');
        }
      }

      // Horde Mode wave loop
      if (S.isHorde) {
        if (S.hordeIntermission > 0) {
          S.hordeIntermission -= dt;
          updateObjectiveHUD();
          if (S.hordeIntermission <= 0) startNextHordeWave();
        } else if (S.hordePending > 0) {
          S.hordeSpawnT -= dt;
          const alive = enemies.filter((e) => !e.dead).length;
          if (S.hordeSpawnT <= 0 && alive < 9) {
            S.hordeSpawnT = rr(1.2, 2.0);
            const pool =
              S.hordeWave >= 3
                ? ['infectado', 'acechador', 'merodeador', 'merodeador', 'bruto']
                : S.hordeWave === 2
                ? ['infectado', 'acechador', 'merodeador']
                : ['infectado', 'infectado', 'acechador'];
            const type = S.hordeWave % 5 === 0 && S.hordePending === 1 ? 'bruto' : pick(pool);
            spawnWave(POS.plaza, 1, [type]);
            S.hordePending--;
            updateObjectiveHUD();
          }
        }
      }

      for (const e of enemies) updateEnemy(e, dt, t);
      for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].removed) enemies.splice(i, 1);
      updateEnemyShots(dt);
      updateGrenades(dt);
      updatePickups(dt);
      updateAllies(dt, t);

      if (hintT > 0) {
        hintT -= dt;
        if (hintT <= 0) $('hint').classList.add('hidden');
      }
    }

    shake = Math.max(0, shake - dt * 1.8);
    const shx = (Math.random() - 0.5) * shake * 0.05;
    const shy = (Math.random() - 0.5) * shake * 0.05;
    camera.rotation.order = 'YXZ';
    camera.rotation.set(S.pitch + shy + recoil * 0.012, S.yaw + shx, 0);
    const wFov = activeWeaponStats().adsFov || 48;
    const targetFov = ads ? wFov : 74;
    if (Math.abs(camera.fov - targetFov) > 0.1) {
      camera.fov = damp(camera.fov, targetFov, 14, dt);
      camera.updateProjectionMatrix();
    }

    world.beacon.visible = S.mode === 'playing' && !S.isHorde;
    if (S.mode === 'playing') {
      const op = objectivePos();
      world.beacon.position.lerp(V3(op.x, 0, op.z), 1 - Math.exp(-dt * 4));
      $('stamFill').style.width = `${S.stamina * 100}%`;
      const objHead = Math.atan2(op.x - player.pos.x, -(op.z - player.pos.z));
      $('objArrow').style.transform = `rotate(${((objHead + S.yaw) * 180) / Math.PI - 90}deg)`;

      dmgFlash = Math.max(0, dmgFlash - dt * 1.4);
      const lowHp = S.hp < 35 && S.hp > 0 ? 0.35 + Math.sin(t * 5) * 0.15 : 0;
      $('dmgVin').style.opacity = Math.max(dmgFlash * 0.95, lowHp);
      dmgDirT = Math.max(0, dmgDirT - dt * 1.1);
      $('dmgDir').style.opacity = dmgDirT;
      $('dmgDir').style.transform = `translate(-50%,-50%) rotate(${(dmgDirAng * 180) / Math.PI}deg)`;

      let yawDeg = ((-S.yaw * 180) / Math.PI) % 360;
      if (yawDeg < 0) yawDeg += 360;
      let objDeg = (Math.atan2(op.x - player.pos.x, -(op.z - player.pos.z)) * 180) / Math.PI;
      if (objDeg < 0) objDeg += 360;
      const strip = $('compassStrip');
      strip.style.transform = `translateX(${170 - (360 + yawDeg) * 3.2}px)`;
      strip.querySelectorAll('.cObjMark').forEach((m) => {
        m.style.left = `${(parseInt(m.dataset.rep, 10) * 360 + objDeg) * 3.2}px`;
      });
      mmTimer -= dt;
      if (mmTimer <= 0) {
        mmTimer = 0.12;
        drawMinimap();
      }
    }
  }

  if (useComposer) composer.render();
  else renderer.render(scene, camera);
}

function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', onResize);

// Expose hooks for automated & browser verification
window.__game = {
  S,
  player,
  enemies,
  get mara() { return mara; },
  get tomas() { return tomas; },
  modelLib,
  startMission,
  startHordeMode,
  startDrama,
  openWorkbench,
  closeWorkbench,
  openLeaderboard,
  throwGrenade,
  useMedkit,
  shoot,
  switchWeapon,
  SCENES,
  CHAPTERS,
};
window.__ready = true;
animate();
