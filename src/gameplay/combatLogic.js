/**
 * Pure geometry, collision, and mission progression helpers.
 * Zero DOM/WebGL dependency so Node unit tests verify every bugfix directly.
 */

export function clampVal(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function collideCircleXZ(p, r, colliders, circles, bound = 118) {
  p.x = clampVal(p.x, -bound, bound);
  p.z = clampVal(p.z, -bound, bound);
  for (const c of colliders) {
    if (p.x > c.minX - r && p.x < c.maxX + r && p.z > c.minZ - r && p.z < c.maxZ + r) {
      const dxl = p.x - (c.minX - r);
      const dxr = c.maxX + r - p.x;
      const dzl = p.z - (c.minZ - r);
      const dzr = c.maxZ + r - p.z;
      const m = Math.min(dxl, dxr, dzl, dzr);
      if (m === dxl) p.x = c.minX - r;
      else if (m === dxr) p.x = c.maxX + r;
      else if (m === dzl) p.z = c.minZ - r;
      else p.z = c.maxZ + r;
    }
  }
  for (const c of circles) {
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const d2 = dx * dx + dz * dz;
    const rr = c.r + r;
    if (d2 < rr * rr && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      p.x = c.x + (dx / d) * rr;
      p.z = c.z + (dz / d) * rr;
    }
  }
  return p;
}

/**
 * 2D slab intersection on XZ + height check against building/cover colliders.
 * Used to guarantee enemy bullets never pass through walls, cars, or sandbags.
 */
export function segmentBlockedByCover(a, b, colliders, circles) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const segLen2 = dx * dx + dz * dz;
  if (segLen2 < 1e-8) return false;

  // Check AABB building/wall colliders
  for (const c of colliders) {
    const maxY = c.maxY ?? 20;
    if (Math.min(a.y, b.y) > maxY) continue;
    let tmin = 0;
    let tmax = 1;
    if (Math.abs(dx) < 1e-8) {
      if (a.x < c.minX || a.x > c.maxX) continue;
    } else {
      let tx1 = (c.minX - a.x) / dx;
      let tx2 = (c.maxX - a.x) / dx;
      if (tx1 > tx2) [tx1, tx2] = [tx2, tx1];
      tmin = Math.max(tmin, tx1);
      tmax = Math.min(tmax, tx2);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) < 1e-8) {
      if (a.z < c.minZ || a.z > c.maxZ) continue;
    } else {
      let tz1 = (c.minZ - a.z) / dz;
      let tz2 = (c.maxZ - a.z) / dz;
      if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];
      tmin = Math.max(tmin, tz1);
      tmax = Math.min(tmax, tz2);
      if (tmin > tmax) continue;
    }
    if (tmin <= tmax && tmax >= 0 && tmin <= 1) {
      return true;
    }
  }

  // Check circular cover (cars, trucks, barricades, monument) when bullet is below cover height
  for (const c of circles) {
    const coverH = c.h ?? 1.85;
    if (Math.min(a.y, b.y) > coverH) continue;
    const t = clampVal(((c.x - a.x) * dx + (c.z - a.z) * dz) / segLen2, 0, 1);
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const dist2 = (px - c.x) * (px - c.x) + (pz - c.z) * (pz - c.z);
    const r = Math.max(0.3, c.r * 0.82);
    if (dist2 < r * r) return true;
  }
  return false;
}

/**
 * Fixes the v1 critical bug where `type: 'goto'` stages never completed.
 */
export function checkGotoComplete(stage, playerPos) {
  if (!stage || stage.type !== 'goto' || !stage.pos) return false;
  const radius = stage.radius ?? 5.5;
  const dist = Math.hypot(playerPos.x - stage.pos.x, playerPos.z - stage.pos.z);
  return dist <= radius;
}

/**
 * Fixes the v1 boss phase bug: triggers reinforcements strictly by Boss HP ratio
 * (<= 66% and <= 33%), instead of minion kill count.
 */
export function evaluateBossPhases(stage, boss) {
  if (!stage || stage.type !== 'boss' || !boss || boss.dead) return null;
  const ratio = boss.hp / Math.max(1, boss.maxHp);
  if (ratio <= 0.66 && !stage.spawned66) {
    stage.spawned66 = true;
    return 'phase66';
  }
  if (ratio <= 0.33 && !stage.spawned33) {
    stage.spawned33 = true;
    return 'phase33';
  }
  return null;
}
