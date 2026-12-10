import * as THREE from 'three';
import { rr, rnd } from '../utils/math.js';

export function radialTex(inner, outer, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const h = size / 2;
  const gr = g.createRadialGradient(h, h, 3, h, h, h - 2);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

/**
 * Generates a Sobel tangent-space Normal Map directly from a grayscale height canvas.
 */
function heightCanvasToNormal(srcCanvas, strength = 2.2, rx = 1, ry = 1) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d');
  const img = outCtx.createImageData(w, h);
  const dst = img.data;

  const sample = (x, y) => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    const idx = (yy * w + xx) * 4;
    return (src[idx] * 0.3 + src[idx + 1] * 0.59 + src[idx + 2] * 0.11) / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(out);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  return tex;
}

function makeCanvasPair(w, h, draw, rx = 1, ry = 1, normalStrength = 2.2) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(rx, ry);
  map.anisotropy = 4;
  const normalMap = heightCanvasToNormal(c, normalStrength, rx, ry);
  return { map, normalMap };
}

export function createTextures() {
  const smokeTex = radialTex('rgba(75,66,58,0.62)', 'rgba(75,66,58,0)');
  const glowTex = radialTex('rgba(255,205,110,1)', 'rgba(255,110,24,0)');
  const emberTex = radialTex('rgba(255,150,50,1)', 'rgba(255,60,10,0)', 64);

  const asphalt = makeCanvasPair(
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#383430';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 11000; i++) {
        const v = rr(24, 98) | 0;
        g.fillStyle = `rgba(${v},${(v * 0.94) | 0},${(v * 0.86) | 0},${rr(0.12, 0.5)})`;
        g.fillRect(rr(0, w), rr(0, h), rr(1, 3), rr(1, 3));
      }
      // Deep fractures
      for (let i = 0; i < 34; i++) {
        let x = rr(0, w);
        let y = rr(0, h);
        g.strokeStyle = 'rgba(12,10,9,0.88)';
        g.lineWidth = rr(1.2, 2.8);
        g.beginPath();
        g.moveTo(x, y);
        for (let j = 0; j < 8; j++) {
          x += rr(-44, 44);
          y += rr(-44, 44);
          g.lineTo(x, y);
        }
        g.stroke();
      }
      // Ash & dust stains
      for (let i = 0; i < 14; i++) {
        g.fillStyle = `rgba(${rr(75, 115) | 0},${rr(62, 90) | 0},48,${rr(0.12, 0.3)})`;
        g.beginPath();
        g.ellipse(rr(0, w), rr(0, h), rr(20, 88), rr(12, 46), rr(0, 3), 0, Math.PI * 2);
        g.fill();
      }
    },
    26,
    26,
    2.6
  );

  const concrete = makeCanvasPair(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#797063';
      g.fillRect(0, 0, w, h);
      // Formwork horizontal seams
      g.fillStyle = 'rgba(26,22,18,0.38)';
      for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 3);
      for (let i = 0; i < 4200; i++) {
        const v = rr(32, 110) | 0;
        g.fillStyle = `rgba(${v},${(v * 0.92) | 0},${(v * 0.8) | 0},${rr(0.08, 0.34)})`;
        g.fillRect(rr(0, w), rr(0, h), rr(1, 4), rr(1, 4));
      }
    },
    2,
    1,
    2.8
  );

  const rust = makeCanvasPair(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#5e4332';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2400; i++) {
        g.fillStyle = `rgba(${rr(90, 195) | 0},${rr(42, 98) | 0},${rr(18, 42) | 0},${rr(0.14, 0.52)})`;
        g.fillRect(rr(0, w), rr(0, h), rr(2, 10), rr(2, 10));
      }
      // Rivets / panel lines
      g.strokeStyle = 'rgba(25,18,14,0.6)';
      g.lineWidth = 2;
      g.strokeRect(6, 6, w - 12, h - 12);
    },
    1,
    1,
    3.0
  );

  const wood = makeCanvasPair(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#6f4828';
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) {
        const shade = rr(65, 130) | 0;
        g.fillStyle = `rgba(${shade},${(shade * 0.62) | 0},${(shade * 0.34) | 0},0.36)`;
        g.fillRect(0, y, w, rr(1, 3));
      }
    },
    1,
    1,
    2.0
  );

  function facadePair(base, cols, floors, graffiti) {
    return makeCanvasPair(
      256,
      512,
      (g, w, h) => {
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        // Brick/panel grid
        g.fillStyle = 'rgba(20,16,12,0.18)';
        for (let y = 0; y < h; y += 24) g.fillRect(0, y, w, 2);
        for (let i = 0; i < 3200; i++) {
          g.fillStyle = `rgba(${rr(0, 58) | 0},${rr(0, 48) | 0},${rr(0, 40) | 0},${rr(0.05, 0.25)})`;
          g.fillRect(rr(0, w), rr(0, h), rr(2, 6), rr(2, 6));
        }
        // Soot & rain streaks
        for (let i = 0; i < 18; i++) {
          g.fillStyle = `rgba(22,18,14,${rr(0.14, 0.42)})`;
          g.fillRect(rr(0, w), rr(0, h * 0.45), rr(2, 7), rr(70, 320));
        }
        const cw = w / cols;
        const fh = h / floors;
        for (let cx = 0; cx < cols; cx++) {
          for (let fy = 0; fy < floors; fy++) {
            const x = cx * cw + cw * 0.18;
            const y = fy * fh + fh * 0.18;
            const ww = cw * 0.64;
            const hh = fh * 0.58;
            const r = rnd();
            // Deep concrete window sill & lintel
            g.fillStyle = '#201a14';
            g.fillRect(x - 3, y - 3, ww + 6, hh + 6);
            g.fillStyle = '#928574';
            g.fillRect(x - 4, y + hh + 2, ww + 8, 4);

            if (r < 0.16) {
              // Boarded up planks
              g.fillStyle = '#3f362d';
              g.fillRect(x, y, ww, hh);
              g.fillStyle = '#6c4d30';
              g.fillRect(x - 1, y + hh * 0.24, ww + 2, 5);
              g.fillRect(x - 1, y + hh * 0.62, ww + 2, 5);
            } else if (r < 0.34) {
              // Shattered glass
              g.fillStyle = '#1b1917';
              g.fillRect(x, y, ww, hh);
              g.fillStyle = '#736d65';
              for (let sN = 0; sN < 4; sN++) {
                const sx = x + rnd() * ww * 0.7;
                g.beginPath();
                g.moveTo(sx, y + hh);
                g.lineTo(sx + ww * 0.16, y + hh * 0.48);
                g.lineTo(sx + ww * 0.32, y + hh);
                g.fill();
              }
            } else if (r < 0.44) {
              // Warm dimly lit interior ember glow
              g.fillStyle = '#4e331f';
              g.fillRect(x, y, ww, hh);
              g.fillStyle = 'rgba(255,140,55,0.28)';
              g.fillRect(x + 2, y + hh * 0.35, ww - 4, hh * 0.6);
            } else {
              // Dark reflective dusty glass
              g.fillStyle = '#12181f';
              g.fillRect(x, y, ww, hh);
              g.fillStyle = 'rgba(195,212,225,0.18)';
              g.fillRect(x + 2, y + 2, ww * 0.38, hh * 0.36);
            }
          }
        }
        if (graffiti) {
          g.font = '900 24px Impact, Arial Black, sans-serif';
          g.fillStyle = 'rgba(235,84,42,0.82)';
          g.save();
          g.translate(rr(14, 34), rr(340, 465));
          g.rotate(rr(-0.06, 0.06));
          g.fillText(graffiti, 0, 0);
          g.restore();
        }
      },
      1,
      1,
      2.4
    );
  }

  const facadeSpecs = [
    ['#6c6055', 5, 9, 'CANAL 9 VIVE'],
    ['#776853', 4, 7, ''],
    ['#59544d', 6, 11, 'CONVOY →'],
    ['#6e5d4a', 4, 6, 'EL PULSO FUE'],
    ['#63584d', 5, 8, ''],
    ['#695644', 3, 5, 'ZONA ROJA'],
  ];
  const facadeMats = facadeSpecs.map(([b, c, f, t]) => {
    const p = facadePair(b, c, f, t);
    return new THREE.MeshStandardMaterial({
      map: p.map,
      normalMap: p.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.92,
      metalness: 0.04,
    });
  });

  const signTex = (txt, accent = '#e8b06a', bg = '#231e19') => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 320, 96);
    g.strokeStyle = accent;
    g.lineWidth = 5;
    g.strokeRect(6, 6, 308, 84);
    g.font = '900 34px Impact, Arial Black, sans-serif';
    g.fillStyle = accent;
    g.textAlign = 'center';
    g.fillText(txt, 160, 61);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    smokeTex,
    glowTex,
    emberTex,
    asphaltMat: new THREE.MeshStandardMaterial({
      map: asphalt.map,
      normalMap: asphalt.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.95,
    }),
    concreteMat: new THREE.MeshStandardMaterial({
      map: concrete.map,
      normalMap: concrete.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.94,
    }),
    metalMat: new THREE.MeshStandardMaterial({
      map: rust.map,
      normalMap: rust.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.65,
      metalness: 0.58,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x33302c,
      normalMap: rust.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.44,
      metalness: 0.82,
    }),
    woodMat: new THREE.MeshStandardMaterial({
      map: wood.map,
      normalMap: wood.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.82,
      metalness: 0.04,
    }),
    roofMat: new THREE.MeshStandardMaterial({ color: 0x453e37, roughness: 0.96 }),
    glassMat: new THREE.MeshStandardMaterial({ color: 0x162028, roughness: 0.18, metalness: 0.72 }),
    tyreMat: new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95 }),
    facadeMats,
    signTex,
    rustMap: rust.map,
    rustNormal: rust.normalMap,
  };
}
