import * as THREE from 'three';
import { V3, rr, rnd, pick, resetSeed } from '../utils/math.js';

export const POS = {
  prologueSpawn: V3(-16, 0, 74),
  prologuePatrol: V3(-6, 0, 62),
  prologueMara: V3(-28, 0, 56),
  spawn: V3(-58, 0, 58),
  safe: V3(-50, 0, 47),
  street: V3(-34, 0, 24),
  tower: V3(-42, 0, -62),
  depot: V3(58, 0, -18),
  truck: V3(63, 0, -19),
  south: V3(0, 0, 38),
  plaza: V3(0, 0, 0),
  plazaN: V3(0, 0, -14),
  monument: V3(0, 0, -6),
};

export const ATMOSPHERE_PRESETS = {
  prologue: {
    hor: new THREE.Color(0.98, 0.34, 0.12),
    mid: new THREE.Color(0.58, 0.2, 0.14),
    zen: new THREE.Color(0.14, 0.08, 0.11),
    fogColor: 0x6e3522,
    fogDensity: 0.0068,
    sunColor: 0xff6e30,
    sunIntensity: 3.4,
    hemiSky: 0xd97d54,
    hemiGround: 0x2d1812,
    exposure: 1.28,
  },
  ep1: {
    hor: new THREE.Color(0.92, 0.56, 0.3),
    mid: new THREE.Color(0.54, 0.43, 0.35),
    zen: new THREE.Color(0.22, 0.26, 0.32),
    fogColor: 0x876a50,
    fogDensity: 0.0052,
    sunColor: 0xffb36c,
    sunIntensity: 3.1,
    hemiSky: 0xc8a888,
    hemiGround: 0x3b3026,
    exposure: 1.24,
  },
  ep2: {
    hor: new THREE.Color(0.95, 0.48, 0.2),
    mid: new THREE.Color(0.52, 0.34, 0.26),
    zen: new THREE.Color(0.16, 0.18, 0.26),
    fogColor: 0x76503a,
    fogDensity: 0.0056,
    sunColor: 0xff9448,
    sunIntensity: 2.9,
    hemiSky: 0xb88668,
    hemiGround: 0x32221a,
    exposure: 1.22,
  },
  ep3: {
    hor: new THREE.Color(0.45, 0.18, 0.16),
    mid: new THREE.Color(0.18, 0.14, 0.2),
    zen: new THREE.Color(0.06, 0.08, 0.13),
    fogColor: 0x2a1c1c,
    fogDensity: 0.0064,
    sunColor: 0xff7755,
    sunIntensity: 1.85,
    hemiSky: 0x685568,
    hemiGround: 0x1c1414,
    exposure: 1.32,
  },
  epilogueGood: {
    hor: new THREE.Color(1.0, 0.72, 0.42),
    mid: new THREE.Color(0.56, 0.58, 0.66),
    zen: new THREE.Color(0.22, 0.34, 0.52),
    fogColor: 0x9b8268,
    fogDensity: 0.0038,
    sunColor: 0xffd088,
    sunIntensity: 3.5,
    hemiSky: 0xd8c6aa,
    hemiGround: 0x45392c,
    exposure: 1.28,
  },
  epilogueDark: {
    hor: new THREE.Color(0.56, 0.16, 0.12),
    mid: new THREE.Color(0.22, 0.12, 0.14),
    zen: new THREE.Color(0.08, 0.06, 0.08),
    fogColor: 0x381918,
    fogDensity: 0.0066,
    sunColor: 0xe64a35,
    sunIntensity: 1.9,
    hemiSky: 0x754542,
    hemiGround: 0x201212,
    exposure: 1.18,
  },
};

export function buildCity(scene, renderer, tex) {
  resetSeed(1379);

  const colliders = [];
  const circles = [];
  const worldHit = [];
  const fires = [];
  const smokeColumns = [];
  const clouds = [];
  const workbenches = [];
  const strobes = [];

  // Sky dome with live atmosphere uniforms
  const sunDir = V3(-0.55, 0.22, -0.45).normalize();
  const skyUniforms = {
    uSun: { value: sunDir.clone() },
    uHor: { value: ATMOSPHERE_PRESETS.ep1.hor.clone() },
    uMid: { value: ATMOSPHERE_PRESETS.ep1.mid.clone() },
    uZen: { value: ATMOSPHERE_PRESETS.ep1.zen.clone() },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `varying vec3 vW; void main(){ vW=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vW; uniform vec3 uSun; uniform vec3 uHor; uniform vec3 uMid; uniform vec3 uZen;
      void main(){
        float h = clamp(vW.y, -0.05, 1.0);
        vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.24, h));
        c = mix(c, uZen, smoothstep(0.2, 0.78, h));
        float s = max(dot(normalize(vW), uSun), 0.0);
        c += vec3(1.0, 0.56, 0.24) * pow(s, 18.0) * 0.85 + vec3(1.0, 0.74, 0.42) * pow(s, 160.0) * 1.5;
        c = mix(uMid * 0.65, c, smoothstep(-0.05, 0.02, vW.y));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), skyMat));

  // Lights
  const sun = new THREE.DirectionalLight(0xffb36c, 3.1);
  sun.position.copy(sunDir).multiplyScalar(140);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -105;
  sun.shadow.camera.right = 105;
  sun.shadow.camera.top = 105;
  sun.shadow.camera.bottom = -105;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 330;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight(0xc8a888, 0x3b3026, 1.05);
  scene.add(hemi);
  const fill = new THREE.DirectionalLight(0xffe0bb, 0.55);
  fill.position.set(60, 42, 80);
  scene.add(fill);

  // Night spotlight over the Plaza monument for Ep. 3
  const plazaSpot = new THREE.PointLight(0xff8e42, 0, 44, 1.5);
  plazaSpot.position.set(0, 12, -6);
  scene.add(plazaSpot);

  function setAtmosphere(key) {
    const p = ATMOSPHERE_PRESETS[key] || ATMOSPHERE_PRESETS.ep1;
    skyUniforms.uHor.value.copy(p.hor);
    skyUniforms.uMid.value.copy(p.mid);
    skyUniforms.uZen.value.copy(p.zen);
    scene.fog = new THREE.FogExp2(p.fogColor, p.fogDensity);
    sun.color.setHex(p.sunColor);
    sun.intensity = p.sunIntensity;
    hemi.color.setHex(p.hemiSky);
    hemi.groundColor.setHex(p.hemiGround);
    renderer.toneMappingExposure = p.exposure;
    plazaSpot.intensity = key === 'ep3' || key === 'epilogueDark' ? 42 : 0;
  }

  // Ground + roads
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), tex.asphaltMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.world = true;
  scene.add(ground);
  worldHit.push(ground);

  const roadMat = new THREE.MeshStandardMaterial({ color: 0x26221e, roughness: 0.98 });
  [
    [0, 0, 18, 260],
    [0, 0, 260, 18],
  ].forEach(([x, z, w, d]) => {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(x, 0.02, z);
    r.receiveShadow = true;
    scene.add(r);
  });

  // Sidewalk curbs
  const curbMat = tex.concreteMat;
  for (const s of [-9.5, 9.5]) {
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 240), curbMat);
    c1.position.set(s, 0.09, 0);
    c1.receiveShadow = true;
    scene.add(c1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(240, 0.18, 0.9), curbMat);
    c2.position.set(0, 0.09, s);
    c2.receiveShadow = true;
    scene.add(c2);
  }

  // Road dashes (instanced)
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xc2a14c, roughness: 0.96 });
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.36, 3.1), dashMat, 90);
  {
    const d = new THREE.Object3D();
    let i = 0;
    for (let v = -120; v < 120 && i < 45; v += 5.4) {
      d.position.set(0, 0.04, v);
      d.rotation.set(-Math.PI / 2, 0, 0);
      d.updateMatrix();
      dashes.setMatrixAt(i++, d.matrix);
    }
    for (let v = -120; v < 120 && i < 90; v += 5.4) {
      d.position.set(v, 0.04, 0);
      d.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      d.updateMatrix();
      dashes.setMatrixAt(i++, d.matrix);
    }
  }
  scene.add(dashes);

  const box = (w, h, d, mat, x, y, z, ry = 0, parent = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Protected story zones
  const storyZones = [
    POS.prologueSpawn,
    POS.prologuePatrol,
    POS.prologueMara,
    POS.spawn,
    POS.safe,
    POS.street,
    POS.tower,
    POS.depot,
    POS.plaza,
    POS.south,
  ];
  const nearZone = (x, z, r = 17.5) => storyZones.some((s) => Math.hypot(s.x - x, s.z - z) < r);

  // Detailed multi-tier buildings with cornices, balconies, rooftop AC units, and dishes
  function makeBuilding(x, z) {
    const w = rr(11.5, 19.5);
    const d = rr(11.5, 19.5);
    const h = rr(10, 30) * (rnd() < 0.2 ? 1.45 : 1);
    const mat = pick(tex.facadeMats);
    const mats = [mat, mat, tex.roofMat, tex.roofMat, mat, mat];
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
    b.position.set(x, h / 2, z);
    b.castShadow = b.receiveShadow = true;
    b.userData.world = true;
    scene.add(b);
    worldHit.push(b);
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, maxY: h });

    // Ground-floor plinth & upper cornice band
    const plinth = box(w + 0.5, 2.2, d + 0.5, tex.concreteMat, x, 1.1, z);
    plinth.userData.world = true;
    const cornice = box(w + 0.7, 0.7, d + 0.7, tex.concreteMat, x, h + 0.15, z);
    cornice.castShadow = false;

    // Protruding balconies on random floors
    if (rnd() < 0.65) {
      const levels = Math.min(4, Math.floor(h / 5));
      for (let fl = 1; fl <= levels; fl++) {
        if (rnd() < 0.45) continue;
        const by = fl * 4.2;
        const side = rnd() < 0.5 ? 1 : -1;
        const bal = box(w * 0.55, 0.26, 1.4, tex.concreteMat, x + rr(-w * 0.12, w * 0.12), by, z + side * (d / 2 + 0.65));
        bal.castShadow = false;
        const rail = box(w * 0.55, 0.75, 0.12, tex.darkMetal, bal.position.x, by + 0.45, bal.position.z + side * 0.62);
        rail.castShadow = false;
      }
    }

    // Rooftop details: stairwell shack, AC units, antennas
    const shack = box(rr(2.4, 4.4), rr(1.8, 3.0), rr(2.4, 4.4), tex.concreteMat, x + rr(-w * 0.2, w * 0.2), h + 1.2, z + rr(-d * 0.2, d * 0.2));
    shack.userData.world = true;
    for (let i = 0; i < 2; i++) {
      box(rr(1.1, 2.0), rr(0.8, 1.4), rr(1.1, 1.8), tex.darkMetal, x + rr(-w * 0.3, w * 0.3), h + 0.65, z + rr(-d * 0.3, d * 0.3), rr(0, 1.5));
    }
    if (rnd() < 0.5) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, rr(4, 9), 6), tex.darkMetal);
      pole.position.set(x + rr(-w * 0.25, w * 0.25), h + 3.5, z + rr(-d * 0.25, d * 0.25));
      scene.add(pole);
    }
    if (rnd() < 0.38) {
      const s = new THREE.Mesh(
        new THREE.PlaneGeometry(rr(3.4, 5.2), rr(1.0, 1.6)),
        new THREE.MeshStandardMaterial({
          map: tex.signTex(pick(['ZONA ROJA', 'REFUGIO SUR', 'CANAL 9', 'PELIGRO PULSO', 'SALIDA NORTE'])),
        })
      );
      s.position.set(x + rr(-w / 5, w / 5), rr(2.7, 4.2), z + d / 2 + 0.32);
      scene.add(s);
    }
  }

  for (let gx = -99; gx <= 99; gx += 22) {
    for (let gz = -99; gz <= 99; gz += 22) {
      const x = gx + rr(-2.4, 2.4);
      const z = gz + rr(-2.4, 2.4);
      if (Math.abs(x) < 15.5 || Math.abs(z) < 15.5) continue;
      if (nearZone(x, z)) continue;
      if (rnd() < 0.2) continue;
      makeBuilding(x, z);
    }
  }

  // Distant silhouette skyline
  const skylineMat = new THREE.MeshStandardMaterial({ color: 0x3b322b, roughness: 1 });
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2 + rr(-0.04, 0.04);
    const r = rr(152, 212);
    const h = rr(26, 78);
    box(rr(14, 26), h, rr(14, 26), skylineMat, Math.cos(a) * r, h / 2, Math.sin(a) * r, rr(0, 1)).castShadow = false;
  }

  // Smoke plumes
  function smokeColumn(x, y, z, s = 1) {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    const pool = [];
    for (let i = 0; i < 9; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex.smokeTex, transparent: true, opacity: 0, depthWrite: false })
      );
      sp.userData.ph = i / 9;
      grp.add(sp);
      pool.push(sp);
    }
    scene.add(grp);
    smokeColumns.push({ grp, pool, s });
  }
  smokeColumn(-30, 25, -44, 1.6);
  smokeColumn(38, 20, 30, 1.3);
  smokeColumn(8, 28, -86, 1.9);
  smokeColumn(-18, 12, 68, 1.15);

  // Rubble + dry weeds (instanced)
  {
    const rub = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({ color: 0x675e52, roughness: 0.96 }),
      420
    );
    const d = new THREE.Object3D();
    for (let i = 0; i < 420; i++) {
      d.position.set(rr(-112, 112), 0.12, rr(-112, 112));
      if (Math.abs(d.position.x) < 9.5 || Math.abs(d.position.z) < 9.5) d.position.x += 14;
      d.rotation.set(rr(0, 3), rr(0, 3), rr(0, 3));
      const s = rr(0.24, 1.45);
      d.scale.set(s, s * rr(0.4, 0.8), s);
      d.updateMatrix();
      rub.setMatrixAt(i, d.matrix);
    }
    rub.castShadow = rub.receiveShadow = true;
    scene.add(rub);
  }

  // Detailed wrecked cars (sloped cabin, bumpers, wheel arches, flickering headlights)
  const carColors = [0x7c3928, 0x455561, 0x6a6147, 0x4f5357, 0x76452b, 0x26394d];
  function makeCar(x, z, ry, opts = {}) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: opts.color ?? pick(carColors),
      map: tex.rustMap,
      normalMap: tex.rustNormal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.72,
      metalness: 0.52,
    });
    const chassis = box(4.5, 0.76, 1.9, bodyMat, 0, 0.64, 0, 0, g);
    chassis.userData.world = true;
    worldHit.push(chassis);

    // Front/rear bumpers
    box(0.24, 0.28, 1.96, tex.darkMetal, 2.28, 0.44, 0, 0, g);
    box(0.24, 0.28, 1.96, tex.darkMetal, -2.28, 0.44, 0, 0, g);

    // Cabin + angled windshields
    const cab = box(2.05, 0.68, 1.66, bodyMat, -0.22, 1.32, 0, 0, g);
    cab.userData.world = true;
    worldHit.push(cab);
    const windF = box(0.08, 0.64, 1.54, tex.glassMat, 0.95, 1.28, 0, 0, g);
    windF.rotation.z = 0.48;
    const windR = box(0.08, 0.6, 1.54, tex.glassMat, -1.36, 1.26, 0, 0, g);
    windR.rotation.z = -0.42;

    // Hood bent slightly
    const hood = box(1.25, 0.14, 1.72, bodyMat, 1.55, 1.06, 0, 0, g);
    hood.rotation.z = rr(-0.18, 0.08);

    // Wheels + hubcaps
    [
      [-1.48, 0.96],
      [1.48, 0.96],
      [-1.48, -0.96],
      [1.48, -0.96],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.28, 14), tex.tyreMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.39, wz);
      w.castShadow = true;
      g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.3, 10), tex.darkMetal);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(wx, 0.39, wz);
      g.add(hub);
    });

    // Optional police/emergency lightbar (for Prologue patrol car!)
    if (opts.patrol) {
      const bar = box(0.28, 0.16, 1.2, tex.darkMetal, -0.1, 1.72, 0, 0, g);
      const red = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.42), new THREE.MeshBasicMaterial({ color: 0xff2820 }));
      red.position.set(0, 0.02, 0.34);
      bar.add(red);
      const blue = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.42), new THREE.MeshBasicMaterial({ color: 0x3080ff }));
      blue.position.set(0, 0.02, -0.34);
      bar.add(blue);
      const pl = new THREE.PointLight(0xff3030, 14, 18, 1.8);
      pl.position.set(0, 2.2, 0);
      g.add(pl);
      strobes.push({ red, blue, light: pl, ph: rr(0, 6) });
    } else if (rnd() < 0.22) {
      g.rotation.z = Math.PI;
      g.position.y = 1.65;
    }

    scene.add(g);
    circles.push({ x, z, r: 2.55, h: 1.65 });
    return g;
  }

  // Prologue wrecked firetruck near Elián's Day 0 spawn
  {
    const g = new THREE.Group();
    g.position.set(-10, 0, 74);
    g.rotation.set(0, -0.35, 0.22);
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xa42218,
      map: tex.rustMap,
      roughness: 0.65,
      metalness: 0.4,
    });
    const body = box(2.4, 2.1, 6.8, redMat, 0, 1.45, 0, 0, g);
    body.userData.world = true;
    worldHit.push(body);
    box(2.2, 0.9, 0.12, tex.glassMat, 0, 2.0, 3.42, 0, g);
    box(0.5, 0.32, 6.2, tex.darkMetal, 0.6, 2.75, -0.4, 0, g); // ladder
    const st = new THREE.PointLight(0xff4218, 18, 22, 1.8);
    st.position.set(0, 3.0, 2.6);
    g.add(st);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.26), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
    b1.position.set(0, 2.65, 2.8);
    g.add(b1);
    strobes.push({ red: b1, blue: b1, light: st, ph: 1.2 });
    scene.add(g);
    circles.push({ x: -10, z: 74, r: 3.4, h: 2.6 });
  }
  // Prologue patrol car where Elián picks up P9 pistol
  makeCar(POS.prologuePatrol.x + 2.5, POS.prologuePatrol.z, 0.85, { color: 0x1e2833, patrol: true });

  // Sandbag barricades, crates, barrels
  function barricade(x, z, ry) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    scene.add(g);
    const bag = new THREE.MeshStandardMaterial({ color: 0x7a6a42, roughness: 1 });
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 5; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), bag);
        b.scale.set(1.25, 0.56, 0.82);
        b.position.set(-1.7 + i * 0.85 + (row % 2) * 0.4, 0.27 + row * 0.42, rr(-0.05, 0.05));
        b.rotation.y = rr(-0.3, 0.3);
        b.castShadow = b.receiveShadow = true;
        g.add(b);
        if (row === 1 && i === 2) {
          b.userData.world = true;
          worldHit.push(b);
        }
      }
    }
    circles.push({ x, z, r: 2.1, h: 1.45 });
    return g;
  }

  function crate(x, z, ry, s = 1) {
    const c = box(1.15 * s, 1.15 * s, 1.15 * s, rnd() < 0.5 ? tex.metalMat : tex.concreteMat, x, 0.58 * s, z, ry);
    c.userData.world = true;
    worldHit.push(c);
    circles.push({ x, z, r: 0.88 * s, h: 1.2 * s });
    return c;
  }

  function barrel(x, z) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.08, 12), tex.metalMat);
    b.position.set(x, 0.54, z);
    b.castShadow = b.receiveShadow = true;
    b.userData.world = true;
    scene.add(b);
    worldHit.push(b);
    circles.push({ x, z, r: 0.62, h: 1.1 });
    return b;
  }

  // Upgrade Workbench Crates (at Safehouse, Depot, Plaza South)
  function makeWorkbench(x, z, ry = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const table = box(2.1, 0.95, 1.0, tex.metalMat, 0, 0.48, 0, 0, g);
    table.userData.world = true;
    worldHit.push(table);
    box(2.2, 0.09, 1.1, tex.woodMat, 0, 0.99, 0, 0, g);
    box(0.55, 0.32, 0.34, new THREE.MeshStandardMaterial({ color: 0xd95d14, roughness: 0.5, metalness: 0.4 }), -0.55, 1.18, 0, 0.2, g);
    const lamp = new THREE.PointLight(0xffa042, 9, 12, 1.8);
    lamp.position.set(0, 1.9, 0.3);
    g.add(lamp);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.54),
      new THREE.MeshStandardMaterial({ map: tex.signTex('MESA [B] · MEJORAS', '#ffb347', '#1a120b'), emissive: 0x331a08 })
    );
    sign.position.set(0, 1.65, -0.45);
    g.add(sign);
    scene.add(g);
    circles.push({ x, z, r: 1.25, h: 1.2 });
    workbenches.push(V3(x, 0, z));
  }
  makeWorkbench(POS.safe.x - 3.6, POS.safe.z - 2.6, 0.6);
  makeWorkbench(POS.depot.x - 4.5, POS.depot.z + 5.2, -0.5);
  makeWorkbench(POS.south.x + 6.5, POS.south.z - 4.5, -0.8);

  // Streetlights
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0x2c2c2c, emissive: 0xffa040, emissiveIntensity: 0.3 });
  [
    [12, -40], [12, 20], [-12, -14], [-12, 44], [30, 12], [-46, 12], [64, -12], [-70, -12],
  ].forEach(([x, z]) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.z = rr(-0.08, 0.08);
    scene.add(g);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.6, 8), tex.darkMetal);
    pole.position.y = 3.3;
    pole.castShadow = true;
    g.add(pole);
    box(1.8, 0.1, 0.1, tex.darkMetal, (x > 0 ? -1 : 1) * 0.85, 6.5, 0, 0, g);
    box(0.7, 0.15, 0.3, lampHeadMat, (x > 0 ? -1 : 1) * 1.6, 6.44, 0, 0, g);
    circles.push({ x, z, r: 0.4, h: 6.5 });
  });

  // Props along roads & combat arenas
  makeCar(4, -32, 0.2);
  makeCar(-4.5, 14, Math.PI / 2 + 0.15);
  makeCar(3.5, 52, -0.1);
  makeCar(-3, -66, 1.65);
  makeCar(18, -6, 1.2);
  makeCar(-24, 5, 1.85);
  makeCar(44, 6, 0.3);
  makeCar(-52, -4, 4.4);
  makeCar(60, -30, 2.8);
  makeCar(-62, 44, 0.5);
  makeCar(26, 38, 2.2);
  makeCar(-14, -30, 3.4);

  barricade(-8, 30, 0);
  barricade(9, -48, 0.2);
  barricade(-30, -8, Math.PI / 2);
  barricade(24, 10, Math.PI / 2 + 0.1);
  barricade(-25, 55, 0.4); // Prologue barricade near Mara
  barricade(-9, -2, 0.3); // Plaza cover
  barricade(9, -2, -0.3); // Plaza cover

  crate(-50, 44, 0.4);
  crate(-48.6, 45.4, 1.1, 0.85);
  crate(56, -14, 0.7);
  crate(63, -24, 2.1);
  crate(4, 10, 0.3, 0.95);
  crate(-4, -10, 1.4);
  barrel(-53, 51);
  barrel(-49, 52);
  barrel(55, -22);
  barrel(66, -12);
  barrel(-6, -58);
  barrel(8, 34);
  barrel(5, -6);

  // Radio Tower with rotating dish
  let radarDish = null;
  {
    const g = new THREE.Group();
    g.position.copy(POS.tower);
    scene.add(g);
    const legMat = tex.metalMat;
    for (const [sx, sz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.23, 25, 8), legMat);
      leg.position.set(sx * 0.55, 12.5, sz * 0.55);
      leg.rotation.z = -sx * 0.07;
      leg.rotation.x = sz * 0.07;
      leg.castShadow = true;
      g.add(leg);
    }
    for (let i = 1; i <= 6; i++) {
      const y = i * 3.5;
      const s = 3.5 - i * 0.28;
      box(s, 0.16, s, legMat, 0, y, 0, 0, g).castShadow = false;
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 10, 8), tex.darkMetal);
    mast.position.y = 29;
    g.add(mast);
    radarDish = new THREE.Mesh(new THREE.SphereGeometry(2.3, 18, 10, 0, Math.PI * 2, 0, 1.1), tex.darkMetal);
    radarDish.position.set(0, 21.5, 0);
    radarDish.rotation.x = Math.PI * 0.72;
    g.add(radarDish);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
    beacon.position.y = 34.2;
    g.add(beacon);
    const bglow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex.glowTex, color: 0xff4030, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    bglow.scale.set(6.5, 6.5, 1);
    bglow.position.y = 34.2;
    g.add(bglow);
    fires.push({ beacon, bglow, ph: 0, isBeacon: true });

    box(4.2, 1.2, 3.0, tex.concreteMat, -5, 0.6, 4, 0.4, g);
    box(3.5, 1.1, 2.7, tex.concreteMat, 5.4, 0.55, -3.6, 1.2, g);
    colliders.push({ minX: POS.tower.x - 4, maxX: POS.tower.x + 4, minZ: POS.tower.z - 4, maxZ: POS.tower.z + 4, maxY: 25 });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 1.6),
      new THREE.MeshStandardMaterial({ map: tex.signTex('TORRE · CANAL 9') })
    );
    sign.position.set(0, 2.6, 3.45);
    g.add(sign);
  }

  // Armored Convoy Truck at depot (with working headlights)
  let truckGroup = null;
  {
    const g = new THREE.Group();
    g.position.set(POS.truck.x, 0, POS.truck.z);
    g.rotation.y = 0.5;
    scene.add(g);
    const cabMat = new THREE.MeshStandardMaterial({
      color: 0x555e45,
      map: tex.rustMap,
      normalMap: tex.rustNormal,
      roughness: 0.68,
      metalness: 0.52,
    });
    const cab = box(2.55, 2.15, 2.35, cabMat, 0, 1.95, 3.45, 0, g);
    cab.userData.world = true;
    worldHit.push(cab);
    box(2.38, 0.92, 0.12, tex.glassMat, 0, 2.35, 4.64, 0, g);
    box(2.65, 0.45, 0.35, tex.darkMetal, 0, 0.85, 4.72, 0, g); // armored ram bumper

    const cargo = box(2.65, 2.75, 6.5, new THREE.MeshStandardMaterial({ color: 0x7e7054, map: tex.rustMap, roughness: 0.85 }), 0, 2.1, -0.95, 0, g);
    cargo.userData.world = true;
    worldHit.push(cargo);

    // Headlights
    for (const sx of [-0.95, 0.95]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10), new THREE.MeshBasicMaterial({ color: 0xffe4a0 }));
      hl.rotation.x = Math.PI / 2;
      hl.position.set(sx, 1.25, 4.65);
      g.add(hl);
    }
    const truckLight = new THREE.PointLight(0xffd284, 16, 22, 1.7);
    truckLight.position.set(0, 1.5, 6.2);
    g.add(truckLight);

    [
      [-1.18, 3.65], [1.18, 3.65],
      [-1.18, -1.7], [1.18, -1.7],
      [-1.18, -3.45], [1.18, -3.45],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.38, 14), tex.tyreMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.58, wz);
      w.castShadow = true;
      g.add(w);
    });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 1.15),
      new THREE.MeshStandardMaterial({ map: tex.signTex('CONVOY · PUERTO CENIZA') })
    );
    sign.position.set(1.36, 2.15, -0.6);
    sign.rotation.y = Math.PI / 2;
    g.add(sign);
    circles.push({ x: POS.truck.x, z: POS.truck.z, r: 4.5, h: 3.2 });
    truckGroup = g;
  }

  // Plaza Monument + Canal 9 Repeater Console
  {
    const g = new THREE.Group();
    g.position.copy(POS.monument);
    scene.add(g);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.2, 1.15, 20), tex.concreteMat);
    base.position.y = 0.58;
    base.castShadow = base.receiveShadow = true;
    base.userData.world = true;
    g.add(base);
    worldHit.push(base);

    const obelisk = box(1.5, 5.6, 1.5, tex.concreteMat, 0, 3.8, 0, 0.15, g);
    obelisk.userData.world = true;
    worldHit.push(obelisk);
    // Repeater transmitter dish mounted on monument
    const rep = box(0.95, 1.4, 0.65, tex.darkMetal, 0, 1.85, 2.6, 0, g);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshBasicMaterial({ color: 0x4cd4be }));
    screen.position.set(0, 0.25, 0.34);
    rep.add(screen);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 4.5, 8), tex.darkMetal);
    ant.position.set(0, 7.6, 0);
    g.add(ant);
    const topGlow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
    topGlow.position.set(0, 9.9, 0);
    g.add(topGlow);

    const fallen = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 3.2, 10), tex.concreteMat);
    fallen.position.set(2.9, 0.5, 1.9);
    fallen.rotation.set(0, 0.7, Math.PI / 2.1);
    g.add(fallen);
    circles.push({ x: POS.monument.x, z: POS.monument.z, r: 5.3, h: 4.5 });
  }

  // Barrel fires
  function makeFire(x, z, withLight = true) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 1, 12), tex.metalMat);
    b.position.y = 0.5;
    b.castShadow = true;
    b.userData.world = true;
    g.add(b);
    worldHit.push(b);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 1.15, 8),
      new THREE.MeshBasicMaterial({ color: 0xff7a26, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    flame.position.y = 1.48;
    g.add(flame);
    const inner = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.72, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    inner.position.y = 1.38;
    g.add(inner);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex.glowTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    glow.scale.set(3.4, 3.4, 1);
    glow.position.y = 1.52;
    g.add(glow);
    let light = null;
    if (withLight) {
      light = new THREE.PointLight(0xff8c3a, 24, 26, 1.9);
      light.position.y = 1.85;
      g.add(light);
    }
    circles.push({ x, z, r: 0.72, h: 1.1 });
    fires.push({ flame, inner, glow, light, ph: rr(0, 9) });
  }
  makeFire(-51, 50);
  makeFire(61, -19);
  makeFire(-6, 4);
  makeFire(-14, 68);
  makeFire(34, -44, false);
  makeFire(-38, -58, false);

  // Clouds, falling ash & glowing embers
  for (let i = 0; i < 10; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex.smokeTex, color: 0x9a8874, transparent: true, opacity: rr(0.15, 0.3), depthWrite: false })
    );
    sp.scale.set(rr(90, 190), rr(18, 36), 1);
    sp.position.set(rr(-260, 260), rr(80, 132), rr(-260, 260));
    scene.add(sp);
    clouds.push(sp);
  }

  function makePoints(n, size, color, op, map = null) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = rr(-120, 120);
      pos[i * 3 + 1] = rr(0, 44);
      pos[i * 3 + 2] = rr(-120, 120);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      size,
      color,
      map,
      transparent: true,
      opacity: op,
      depthWrite: false,
      sizeAttenuation: true,
      blending: map ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const p = new THREE.Points(geo, m);
    scene.add(p);
    return p;
  }

  const ash = makePoints(650, 0.14, 0xd8c9a8, 0.55);
  const embers = makePoints(220, 0.24, 0xff8a30, 0.72, tex.emberTex);

  // Objective beacon
  const beacon = new THREE.Group();
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.52, 26, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd23e, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  beam.position.y = 13;
  beacon.add(beam);
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.48), new THREE.MeshBasicMaterial({ color: 0xffd23e }));
  diamond.position.y = 3.4;
  beacon.add(diamond);
  scene.add(beacon);

  function updateAmbient(dt, t) {
    if (radarDish) radarDish.rotation.y += dt * 0.45;
    for (const f of fires) {
      if (f.isBeacon) {
        const on = Math.sin(t * 2.4) > 0.2 ? 1 : 0.06;
        f.beacon.material.color.setRGB(on, on * 0.16, on * 0.1);
        f.bglow.material.opacity = on * 0.75;
        continue;
      }
      const fl = 1 + Math.sin(t * 11 + f.ph) * 0.14 + Math.sin(t * 23 + f.ph * 2) * 0.1;
      f.flame.scale.set(1, fl, 1);
      f.flame.rotation.y += dt * 2;
      f.inner.scale.set(1, 2 - fl * 0.6, 1);
      f.glow.material.opacity = 0.42 + Math.sin(t * 9 + f.ph) * 0.1;
      if (f.light) f.light.intensity = 22 + Math.sin(t * 12 + f.ph) * 6 + Math.sin(t * 29 + f.ph) * 3;
    }
    for (const st of strobes) {
      const s = Math.sin(t * 9 + st.ph) > 0;
      st.light.color.setHex(s ? 0xff2820 : 0x3588ff);
      st.light.intensity = 12 + Math.abs(Math.sin(t * 9 + st.ph)) * 8;
    }
    for (const sc of smokeColumns) {
      for (const sp of sc.pool) {
        sp.userData.ph += dt * 0.07;
        if (sp.userData.ph > 1) sp.userData.ph = 0;
        const p = sp.userData.ph;
        sp.position.set(Math.sin(p * 9 + sc.grp.position.x) * 2 * p + p * 7, p * 26 * sc.s, Math.cos(p * 7) * p * 2);
        const s = (4 + p * 20) * sc.s;
        sp.scale.set(s, s, 1);
        sp.material.opacity = Math.sin(p * Math.PI) * 0.32;
      }
    }
    const a = ash.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= dt * 1.5;
      a[i] += dt * 0.65;
      if (a[i + 1] < 0) a[i + 1] = 42;
      if (a[i] > 125) a[i] = -125;
    }
    ash.geometry.attributes.position.needsUpdate = true;

    const e = embers.geometry.attributes.position.array;
    for (let i = 0; i < e.length; i += 3) {
      e[i + 1] += dt * 0.85;
      e[i] += dt * 1.4;
      if (e[i + 1] > 38) e[i + 1] = 0.5;
      if (e[i] > 125) e[i] = -125;
    }
    embers.geometry.attributes.position.needsUpdate = true;

    for (const c of clouds) {
      c.position.x += dt * 0.65;
      if (c.position.x > 290) c.position.x = -290;
    }
    diamond.rotation.y += dt * 1.8;
    diamond.position.y = 3.4 + Math.sin(t * 2.4) * 0.35;
    beam.material.opacity = 0.13 + Math.sin(t * 3.2) * 0.045;
  }

  return {
    colliders,
    circles,
    worldHit,
    workbenches,
    beacon,
    truckGroup,
    setAtmosphere,
    updateAmbient,
  };
}
