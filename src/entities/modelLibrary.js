import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

function stdMat(c, r = 0.86, m = 0.05) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
}

export function nameSprite(txt, color = '#ffb347') {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 68;
  const g = c.getContext('2d');
  g.font = '900 30px Impact, Arial Black, sans-serif';
  g.textAlign = 'center';
  const w = Math.min(300, g.measureText(txt).width + 32);
  g.fillStyle = 'rgba(10,8,6,0.78)';
  g.fillRect(160 - w / 2, 10, w, 46);
  g.strokeStyle = color;
  g.lineWidth = 2;
  g.strokeRect(160 - w / 2, 10, w, 46);
  g.fillStyle = color;
  g.fillText(txt, 160, 44);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  sp.scale.set(1.85, 0.42, 1);
  return sp;
}

/**
 * High-detail articulated PBR humanoid rig used for Infected, Acechador, Bruto,
 * Mara, Elián, and as instant zero-latency fallback before/if a GLB is cloned.
 */
export function buildDetailedHumanoid(cfg) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);

  const bulk = cfg.bulk || 1;
  const cloth = stdMat(cfg.cloth, 0.88, 0.06);
  const pants = stdMat(cfg.pants, 0.92, 0.04);
  const skin = stdMat(cfg.skin, 0.72, 0.02);
  const hairM = stdMat(cfg.hair || 0x241d17, 0.92);
  const accent = stdMat(cfg.accent || 0x3b332a, 0.55, 0.42);
  const armorM = stdMat(cfg.armor || 0x2c2b28, 0.42, 0.65);

  const parts = [];
  const add = (mesh, part) => {
    mesh.userData.part = part;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parts.push(mesh);
    return mesh;
  };

  function makeLeg(x) {
    const hip = new THREE.Group();
    hip.position.set(x * bulk, 0.96, 0);
    body.add(hip);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088 * bulk, 0.34, 4, 10), pants);
    thigh.position.y = -0.22;
    hip.add(add(thigh, 'leg'));
    // Knee pad
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.14 * bulk, 0.12, 0.14), armorM);
    pad.position.set(0, -0.44, 0.05);
    hip.add(add(pad, 'leg'));
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.074 * bulk, 0.32, 4, 10), pants);
    shin.position.y = -0.62;
    hip.add(add(shin, 'leg'));
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16 * bulk, 0.13, 0.3), stdMat(0x1f1914, 0.85, 0.1));
    boot.position.set(0, -0.88, 0.06);
    hip.add(add(boot, 'leg'));
    return hip;
  }

  const legL = makeLeg(-0.15);
  const legR = makeLeg(0.15);

  // Pelvis + belt + tactical pouches
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38 * bulk, 0.18, 0.24 * bulk), pants);
  pelvis.position.y = 0.98;
  body.add(add(pelvis, 'torso'));
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.41 * bulk, 0.08, 0.27 * bulk), armorM);
  belt.position.y = 1.06;
  body.add(add(belt, 'torso'));

  // Torso + chest rig / armor plates
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21 * bulk, 0.42, 6, 14), cloth);
  torso.position.y = 1.32;
  torso.scale.set(1.06, 1, 0.74);
  body.add(add(torso, 'torso'));

  if (cfg.vest || cfg.heavyArmor) {
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42 * bulk, 0.44, 0.1 * bulk), armorM);
    chest.position.set(0, 1.34, 0.15 * bulk);
    body.add(add(chest, 'torso'));
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.4 * bulk, 0.44, 0.08 * bulk), armorM);
    back.position.set(0, 1.34, -0.15 * bulk);
    body.add(add(back, 'torso'));
    // Tactical mag pouches
    for (const px of [-0.11, 0, 0.11]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.06), accent);
      p.position.set(px * bulk, 1.24, 0.22 * bulk);
      body.add(add(p, 'torso'));
    }
  }

  if (cfg.heavyArmor) {
    // Massive Bruto pauldrons & glowing pulse core
    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.2 * bulk, 10, 8), armorM);
      pauldron.position.set(sx * 0.36 * bulk, 1.54, 0);
      pauldron.scale.set(1, 0.85, 1.15);
      body.add(add(pauldron, 'torso'));
    }
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.095 * bulk),
      new THREE.MeshBasicMaterial({ color: 0xff4518 })
    );
    core.position.set(0, 1.36, 0.22 * bulk);
    body.add(core);
  }

  if (cfg.scarf) {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.055, 8, 16), stdMat(cfg.scarf, 0.85));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.56;
    body.add(scarf);
  }

  if (cfg.backpack) {
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.19), accent);
    bp.position.set(0, 1.34, -0.24);
    body.add(add(bp, 'torso'));
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.015, 0.55, 6), armorM);
    ant.position.set(0.12, 1.72, -0.25);
    body.add(ant);
  }

  // Head + helmet / visor / glowing infected eyes
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.072, 0.14, 8), skin);
  neck.position.y = 1.59;
  body.add(neck);

  const headG = new THREE.Group();
  headG.position.y = 1.71;
  body.add(headG);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.142, 16, 12), skin);
  head.position.y = 0.03;
  head.scale.set(0.92, 1.14, 0.98);
  headG.add(add(head, 'head'));

  if (cfg.helmet) {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, 1.9), armorM);
    helm.position.y = 0.06;
    headG.add(add(helm, 'head'));
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.065, 0.09),
      new THREE.MeshStandardMaterial({
        color: cfg.visorColor || 0x181c20,
        emissive: cfg.visorEmissive || 0x000000,
        emissiveIntensity: cfg.visorEmissive ? 1.4 : 0,
        roughness: 0.2,
        metalness: 0.85,
      })
    );
    visor.position.set(0, 0.055, 0.125);
    headG.add(add(visor, 'head'));
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10, 0, Math.PI * 2, 0, 1.6), hairM);
    hair.position.y = 0.055;
    hair.scale.set(0.96, 1.03, 1.02);
    headG.add(add(hair, 'head'));
  }

  if (cfg.headlamp) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: 0x7fe0d0 }));
    lamp.position.set(0, 0.11, 0.145);
    headG.add(lamp);
  }

  if (cfg.glowEyes) {
    const eyeCol = cfg.eyeColor || 0xff2d12;
    const em = new THREE.MeshBasicMaterial({ color: eyeCol });
    [-0.05, 0.05].forEach((ex) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), em);
      e.position.set(ex, 0.055, 0.13);
      headG.add(e);
    });
  }

  function makeArm(x) {
    const sh = new THREE.Group();
    sh.position.set(x * bulk, 1.51, 0);
    body.add(sh);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 * bulk, 0.36, 4, 8), cloth);
    upper.position.y = -0.24;
    sh.add(add(upper, 'torso'));
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.1 * bulk, 0.14, 0.1 * bulk), stdMat(0x231c16, 0.88));
    glove.position.y = -0.54;
    sh.add(add(glove, 'torso'));
    return sh;
  }

  const armL = makeArm(-0.31);
  const armR = makeArm(0.31);

  let gun = null;
  if (cfg.gun) {
    gun = new THREE.Group();
    gun.position.set(0.28 * bulk, 1.46, 0.48);
    body.add(gun);
    const dark = stdMat(0x282624, 0.45, 0.8);
    const gb = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.72), dark);
    gun.add(gb);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.5, 8), dark);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(0, 0.03, 0.56);
    gun.add(bar);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.22, 0.085), dark);
    mag.position.set(0, -0.15, 0.08);
    mag.rotation.x = 0.28;
    gun.add(mag);
    armR.rotation.x = -1.42;
    armR.rotation.z = 0.1;
    armL.rotation.x = -1.16;
    armL.rotation.z = 0.48;
  }

  if (cfg.hunched) {
    body.rotation.x = 0.26;
  }

  return {
    g,
    body,
    parts,
    headG,
    armL,
    armR,
    legL,
    legR,
    gun,
    mats: [cloth, pants, skin, accent, armorM],
    mixer: null,
    actions: null,
    activeAction: null,
    isGLB: false,
  };
}

/**
 * ModelLibrary — Loads local animated `.glb` characters (`./models/soldier.glb`, `./models/xbot.glb`)
 * and clones them cleanly via `SkeletonUtils.clone()` with faction tinting + hitboxes.
 */
export class ModelLibrary {
  constructor() {
    this.loader = new GLTFLoader();
    this.templates = {};
  }

  async preload() {
    await Promise.allSettled([
      this._loadTemplate('soldier', './models/soldier.glb', 1.8),
      this._loadTemplate('xbot', './models/xbot.glb', 1.78),
      this._loadTemplate('mara', './models/mara.glb', 1.72),
      this._loadTemplate('infected', './models/infected.glb', 1.76),
      this._loadTemplate('brute', './models/brute.glb', 2.45),
      this._loadTemplate('helmet', './models/helmet.glb', 0.42),
    ]);
  }

  _loadTemplate(key, url, targetHeight) {
    return new Promise((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          root.updateMatrixWorld(true);
          const bb = new THREE.Box3().setFromObject(root);
          const sz = new THREE.Vector3();
          bb.getSize(sz);
          const normScale = sz.y > 0.001 ? targetHeight / sz.y : 1;
          this.templates[key] = { scene: root, animations: gltf.animations || [], normScale };
          resolve(true);
        },
        undefined,
        () => resolve(false)
      );
    });
  }

  /**
   * Clones a static or decorative PBR prop from a loaded GLB template (e.g. DamagedHelmet).
   */
  createProp(glbKey, targetHeight = null) {
    const tmpl = this.templates[glbKey];
    if (!tmpl) return null;
    const grp = new THREE.Group();
    const clone = SkeletonUtils.clone(tmpl.scene);
    clone.updateMatrixWorld(true);
    let bb = new THREE.Box3().setFromObject(clone);
    const sz = new THREE.Vector3();
    bb.getSize(sz);
    const s = targetHeight && sz.y > 0.001 ? targetHeight / sz.y : tmpl.normScale;
    clone.scale.setScalar(s);
    clone.updateMatrixWorld(true);
    bb = new THREE.Box3().setFromObject(clone);
    clone.position.y -= bb.min.y;
    clone.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    grp.add(clone);
    return grp;
  }

  /**
   * Creates an animated GLB character clone with proper hitbox proxies (`head` and `torso`)
   * and faction tinting. Falls back cleanly to `buildDetailedHumanoid` if GLB isn't loaded.
   */
  createCharacter(cfg) {
    const tmpl = cfg.glbKey ? this.templates[cfg.glbKey] : null;
    if (!tmpl) return buildDetailedHumanoid(cfg);

    const g = new THREE.Group();
    const body = new THREE.Group();
    g.add(body);

    const unitScale = cfg.glbScale || 1;
    const hitScale = unitScale * (cfg.glbKey === 'brute' ? 1.35 : 1);
    const clone = SkeletonUtils.clone(tmpl.scene);
    clone.scale.setScalar(tmpl.normScale * unitScale);
    // Soldier.glb faces -Z by default; others face +Z unless overridden
    clone.rotation.y = cfg.glbKey === 'soldier' ? Math.PI : (cfg.glbYawOffset ?? 0);
    clone.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(clone);
    if (Number.isFinite(bb.min.y)) {
      clone.position.y -= bb.min.y;
    }

    const mats = [];
    const tint = cfg.tint ? new THREE.Color(cfg.tint) : null;
    clone.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material) {
          o.material = o.material.clone();
          if (tint && o.material.color) {
            o.material.color.lerp(tint, cfg.tintStrength ?? 0.58);
          }
          if (o.material.emissive === undefined) {
            o.material.emissive = new THREE.Color(0x000000);
          }
          mats.push(o.material);
        }
      }
    });
    body.add(clone);

    // Optional faction accents (visor / glowing eyes / DamagedHelmet / gun muzzle reference)
    let gun = null;
    if (cfg.gun) {
      gun = new THREE.Group();
      gun.position.set(0.24 * unitScale, 1.42 * unitScale, 0.55);
      body.add(gun);
    }
    if (cfg.visorEmissive) {
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(0.2 * hitScale, 0.052 * hitScale, 0.08),
        new THREE.MeshBasicMaterial({ color: cfg.visorEmissive })
      );
      glow.position.set(0, 1.66 * hitScale, 0.15 * hitScale);
      body.add(glow);
    }
    if (cfg.glowEyes) {
      const eyeMat = new THREE.MeshBasicMaterial({ color: cfg.eyeColor || 0xff2d12 });
      const ey = (cfg.glbKey === 'brute' ? 2.15 : 1.56) * unitScale;
      for (const ex of [-0.048, 0.048]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.024 * unitScale, 6, 6), eyeMat);
        e.position.set(ex * unitScale, ey, 0.14 * unitScale);
        body.add(e);
      }
    }
    if (cfg.attachHelmet && this.templates.helmet) {
      const helm = this.createProp('helmet', 0.36 * unitScale);
      if (helm) {
        helm.position.set(0, 1.52 * unitScale, 0.02);
        body.add(helm);
      }
    }

    // Invisible accurate raycast hitboxes (scaled cleanly for Bruto / Boss / Standard)
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const parts = [];
    const headHit = new THREE.Mesh(new THREE.SphereGeometry(0.21 * hitScale, 8, 6), hitMat);
    headHit.position.set(0, 1.66 * hitScale, 0);
    headHit.userData.part = 'head';
    body.add(headHit);
    parts.push(headHit);

    const torsoHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.33 * hitScale, 0.29 * hitScale, 1.3 * hitScale, 8),
      hitMat
    );
    torsoHit.position.set(0, 0.85 * hitScale, 0);
    torsoHit.userData.part = 'torso';
    body.add(torsoHit);
    parts.push(torsoHit);

    // Skeletal AnimationMixer (supports Soldier, Michelle, CesiumMan, RobotExpressive, Xbot)
    const mixer = new THREE.AnimationMixer(clone);
    const actions = {};
    for (const clip of tmpl.animations) {
      const name = clip.name.toLowerCase();
      if (name.includes('idle') || name.includes('stand')) actions.idle = actions.idle || mixer.clipAction(clip);
      else if (name.includes('run')) actions.run = actions.run || mixer.clipAction(clip);
      else if (name.includes('walk')) actions.walk = actions.walk || mixer.clipAction(clip);
      else if (name.includes('punch') || name.includes('attack')) actions.attack = actions.attack || mixer.clipAction(clip);
    }
    const firstClip = tmpl.animations[0];
    if (!actions.idle && firstClip) actions.idle = mixer.clipAction(firstClip);
    if (!actions.walk) actions.walk = actions.run || actions.idle;
    if (!actions.run) actions.run = actions.walk || actions.idle;

    const initial = actions.idle || actions.walk;
    if (initial) initial.play();

    // Dummy limb handles so procedural code can safely read them
    const dummy = new THREE.Group();
    return {
      g,
      body,
      parts,
      headG: dummy,
      armL: dummy,
      armR: dummy,
      legL: dummy,
      legR: dummy,
      gun,
      mats,
      mixer,
      actions,
      activeAction: initial,
      isGLB: true,
      setAnim(stateName) {
        const next = actions[stateName] || actions.idle;
        if (!next || next === this.activeAction) return;
        next.reset().fadeIn(0.18).play();
        if (this.activeAction) this.activeAction.fadeOut(0.18);
        this.activeAction = next;
      },
    };
  }
}
