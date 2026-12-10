import * as THREE from 'three';
import { V3, rr } from '../utils/math.js';

export function createWeaponViewmodels(camera, scene, tex) {
  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x4b4640,
    normalMap: tex.rustNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.42,
    metalness: 0.72,
  });
  const darkMetal = tex.darkMetal;
  const wood = tex.woodMat;
  const glove = new THREE.MeshStandardMaterial({ color: 0x2f2822, roughness: 0.92 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x453b31, roughness: 0.94 });
  const opticGlow = new THREE.MeshBasicMaterial({ color: 0xff6230 });
  const sniperGlow = new THREE.MeshBasicMaterial({ color: 0x4cd4be });

  const addPart = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  function addHands(g, leftPos, rightPos) {
    // Support hand + forearm
    const lh = addPart(g, new THREE.BoxGeometry(0.085, 0.085, 0.13), glove, leftPos[0], leftPos[1], leftPos[2], 0.1, 0.25, 0);
    addPart(lh, new THREE.CylinderGeometry(0.045, 0.055, 0.26, 8), sleeve, -0.05, -0.09, 0.16, 1.15, 0, -0.25);
    // Trigger hand + forearm
    const rh = addPart(g, new THREE.BoxGeometry(0.08, 0.09, 0.11), glove, rightPos[0], rightPos[1], rightPos[2], 0.2, 0, 0);
    addPart(rh, new THREE.CylinderGeometry(0.044, 0.054, 0.24, 8), sleeve, 0.04, -0.1, 0.16, 1.2, 0, 0.2);
  }

  function buildRifle() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(0.072, 0.105, 0.62), gunMetal, 0, 0, -0.08);
    addPart(g, new THREE.BoxGeometry(0.06, 0.036, 0.44), darkMetal, 0, 0.062, -0.02); // ribbed dust cover
    addPart(g, new THREE.CylinderGeometry(0.02, 0.02, 0.46, 12), darkMetal, 0, 0.015, -0.62, Math.PI / 2);
    addPart(g, new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10), gunMetal, 0, 0.052, -0.44, Math.PI / 2); // gas tube
    addPart(g, new THREE.BoxGeometry(0.056, 0.06, 0.1), darkMetal, 0, 0.015, -0.87); // compensator
    // Detachable curved magazine
    const mag = new THREE.Group();
    mag.position.set(0, -0.09, -0.2);
    addPart(mag, new THREE.BoxGeometry(0.052, 0.19, 0.072), darkMetal, 0, -0.04, 0, 0.32);
    g.add(mag);
    addPart(g, new THREE.BoxGeometry(0.052, 0.13, 0.055), wood, 0, -0.1, 0.13, 0.28); // pistol grip
    addPart(g, new THREE.BoxGeometry(0.06, 0.095, 0.28), wood, 0, -0.02, 0.32); // stock
    addPart(g, new THREE.BoxGeometry(0.056, 0.065, 0.3), wood, 0, -0.01, -0.4); // handguard
    // Reflex red-dot sight frame
    addPart(g, new THREE.BoxGeometry(0.056, 0.018, 0.09), darkMetal, 0, 0.086, -0.04);
    addPart(g, new THREE.BoxGeometry(0.008, 0.048, 0.06), darkMetal, -0.026, 0.11, -0.04);
    addPart(g, new THREE.BoxGeometry(0.008, 0.048, 0.06), darkMetal, 0.026, 0.11, -0.04);
    addPart(g, new THREE.SphereGeometry(0.004, 6, 6), opticGlow, 0, 0.112, -0.04);
    addPart(g, new THREE.BoxGeometry(0.016, 0.052, 0.02), darkMetal, 0, 0.075, -0.82); // front post
    addHands(g, [-0.02, -0.065, -0.38], [0.015, -0.105, 0.14]);
    const tip = new THREE.Object3D();
    tip.position.set(0, 0.015, -0.94);
    g.add(tip);
    const eject = new THREE.Object3D();
    eject.position.set(0.055, 0.03, -0.12);
    g.add(eject);
    return { g, tip, eject, mag };
  }

  function buildShotgun() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(0.076, 0.11, 0.56), gunMetal, 0, 0, -0.05);
    addPart(g, new THREE.CylinderGeometry(0.028, 0.028, 0.62, 12), darkMetal, 0, 0.025, -0.58, Math.PI / 2);
    addPart(g, new THREE.CylinderGeometry(0.022, 0.022, 0.54, 10), gunMetal, 0, -0.032, -0.54, Math.PI / 2); // under-tube
    addPart(g, new THREE.BoxGeometry(0.062, 0.095, 0.3), wood, 0, -0.03, 0.3);
    addPart(g, new THREE.BoxGeometry(0.055, 0.13, 0.055), wood, 0, -0.095, 0.12, 0.32);
    // Side-saddle red shotgun shells
    const shellRed = new THREE.MeshStandardMaterial({ color: 0xb8281c, roughness: 0.4 });
    for (let i = 0; i < 4; i++) {
      addPart(g, new THREE.CylinderGeometry(0.011, 0.011, 0.065, 8), shellRed, -0.046, 0.005, -0.02 - i * 0.036);
    }
    const pump = new THREE.Group();
    pump.position.set(0, -0.032, -0.44);
    addPart(pump, new THREE.CylinderGeometry(0.044, 0.044, 0.21, 12), wood, 0, 0, 0, Math.PI / 2);
    g.add(pump);
    addPart(g, new THREE.BoxGeometry(0.018, 0.042, 0.018), opticGlow, 0, 0.072, -0.84);
    addHands(g, [-0.015, -0.08, -0.44], [0.015, -0.1, 0.13]);
    const tip = new THREE.Object3D();
    tip.position.set(0, 0.025, -0.92);
    g.add(tip);
    const eject = new THREE.Object3D();
    eject.position.set(0.055, 0.02, -0.08);
    g.add(eject);
    return { g, tip, eject, pump };
  }

  function buildPistol() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(0.052, 0.045, 0.29), darkMetal, 0, 0.005, -0.11); // frame
    const slide = new THREE.Group();
    slide.position.set(0, 0.042, -0.11);
    addPart(slide, new THREE.BoxGeometry(0.056, 0.052, 0.31), gunMetal, 0, 0, 0);
    addPart(slide, new THREE.BoxGeometry(0.012, 0.018, 0.014), opticGlow, 0, 0.034, -0.14);
    addPart(slide, new THREE.BoxGeometry(0.036, 0.018, 0.016), darkMetal, 0, 0.032, 0.13);
    g.add(slide);
    addPart(g, new THREE.BoxGeometry(0.048, 0.125, 0.075), darkMetal, 0, -0.075, 0.035, 0.28);
    const mag = new THREE.Group();
    mag.position.set(0, -0.11, 0.045);
    addPart(mag, new THREE.BoxGeometry(0.04, 0.1, 0.055), gunMetal, 0, 0, 0, 0.28);
    g.add(mag);
    addHands(g, [-0.03, -0.085, 0.02], [0.02, -0.085, 0.05]);
    const tip = new THREE.Object3D();
    tip.position.set(0, 0.042, -0.3);
    g.add(tip);
    const eject = new THREE.Object3D();
    eject.position.set(0.045, 0.055, -0.1);
    g.add(eject);
    return { g, tip, eject, slide, mag };
  }

  function buildSniper() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(0.076, 0.105, 0.68), darkMetal, 0, 0, -0.08);
    addPart(g, new THREE.CylinderGeometry(0.022, 0.028, 0.72, 12), gunMetal, 0, 0.02, -0.74, Math.PI / 2);
    addPart(g, new THREE.BoxGeometry(0.068, 0.06, 0.13), darkMetal, 0, 0.02, -1.12); // heavy brake
    addPart(g, new THREE.BoxGeometry(0.058, 0.1, 0.34), gunMetal, 0, -0.02, 0.36); // skeleton stock
    // Optical scope
    addPart(g, new THREE.CylinderGeometry(0.032, 0.032, 0.34, 14), darkMetal, 0, 0.115, -0.14, Math.PI / 2);
    addPart(g, new THREE.CylinderGeometry(0.042, 0.034, 0.1, 14), darkMetal, 0, 0.115, -0.34, Math.PI / 2);
    addPart(g, new THREE.CylinderGeometry(0.038, 0.032, 0.08, 14), darkMetal, 0, 0.115, 0.05, Math.PI / 2);
    addPart(g, new THREE.BoxGeometry(0.012, 0.012, 0.012), sniperGlow, 0, 0.155, -0.14);
    const bolt = new THREE.Group();
    bolt.position.set(0.045, 0.025, 0.02);
    addPart(bolt, new THREE.CylinderGeometry(0.01, 0.01, 0.075, 8), gunMetal, 0.035, 0, 0, 0, 0, Math.PI / 2);
    addPart(bolt, new THREE.SphereGeometry(0.019, 8, 8), darkMetal, 0.075, 0, 0);
    g.add(bolt);
    const mag = new THREE.Group();
    mag.position.set(0, -0.085, -0.18);
    addPart(mag, new THREE.BoxGeometry(0.056, 0.14, 0.11), darkMetal, 0, -0.02, 0);
    g.add(mag);
    addHands(g, [-0.02, -0.065, -0.44], [0.015, -0.1, 0.12]);
    const tip = new THREE.Object3D();
    tip.position.set(0, 0.02, -1.18);
    g.add(tip);
    const eject = new THREE.Object3D();
    eject.position.set(0.055, 0.035, -0.05);
    g.add(eject);
    return { g, tip, eject, bolt, mag };
  }

  const builders = {
    rifle: buildRifle,
    shotgun: buildShotgun,
    pistol: buildPistol,
    sniper: buildSniper,
  };

  const models = {};
  for (const [id, fn] of Object.entries(builders)) {
    const built = fn();
    built.g.scale.setScalar(0.84);
    built.g.visible = false;
    camera.add(built.g);
    models[id] = built;
  }

  // Dedicated weapon fill light so viewmodels always look metallic & crisp
  const gunLight = new THREE.PointLight(0xffe4c4, 1.3, 4.5, 1.6);
  gunLight.position.set(0.32, 0.18, -0.18);
  camera.add(gunLight);

  // Brass shell casing pool
  const shellGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.032, 6);
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.3, metalness: 0.85 });
  const shells = [];

  function ejectShell(wpnId, cameraQuat) {
    const vm = models[wpnId];
    if (!vm?.eject) return;
    vm.eject.updateWorldMatrix(true, false);
    const pos = V3().setFromMatrixPosition(vm.eject.matrixWorld);
    const m = new THREE.Mesh(shellGeo, shellMat);
    m.position.copy(pos);
    m.quaternion.copy(cameraQuat);
    scene.add(m);
    const right = V3(1, 0, 0).applyQuaternion(cameraQuat);
    const up = V3(0, 1, 0).applyQuaternion(cameraQuat);
    const vel = right.multiplyScalar(rr(1.6, 2.8)).addScaledVector(up, rr(1.2, 2.2));
    shells.push({ m, vel, spin: V3(rr(8, 18), rr(8, 18), rr(8, 18)), life: 1.2 });
    if (shells.length > 24) {
      const old = shells.shift();
      scene.remove(old.m);
    }
  }

  function updateShells(dt) {
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.life -= dt;
      s.vel.y -= 9.8 * dt;
      s.m.position.addScaledVector(s.vel, dt);
      s.m.rotation.x += s.spin.x * dt;
      s.m.rotation.y += s.spin.y * dt;
      if (s.m.position.y < 0.03) {
        s.m.position.y = 0.03;
        s.vel.y *= -0.35;
        s.vel.x *= 0.7;
        s.vel.z *= 0.7;
      }
      if (s.life <= 0) {
        scene.remove(s.m);
        shells.splice(i, 1);
      }
    }
  }

  return { models, ejectShell, updateShells };
}
