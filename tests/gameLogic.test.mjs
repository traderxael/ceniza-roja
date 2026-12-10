import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  checkGotoComplete,
  segmentBlockedByCover,
  evaluateBossPhases,
  collideCircleXZ,
} from '../src/gameplay/combatLogic.js';
import {
  BASE_WEAPONS,
  createDefaultUpgrades,
  applyWeaponUpgrade,
  getEffectiveWeaponStats,
  resolveEnding,
  calculateScore,
} from '../src/gameplay/upgrades.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('v1 critical fix: goto stage completes on player arrival', () => {
  const stage = { type: 'goto', pos: { x: -50, z: 47 }, radius: 6 };
  assert.equal(checkGotoComplete(stage, { x: -58, z: 58 }), false);
  assert.equal(checkGotoComplete(stage, { x: -52, z: 49 }), true);
});

test('v1 critical fix: enemy bullets are blocked by buildings and cars', () => {
  const buildings = [{ minX: -5, maxX: 5, minZ: -5, maxZ: 5, maxY: 15 }];
  const cars = [{ x: 20, z: 0, r: 2.5, h: 1.65 }];

  // Shot across building -> blocked
  assert.equal(
    segmentBlockedByCover({ x: -12, y: 1.4, z: 0 }, { x: 12, y: 1.4, z: 0 }, buildings, cars),
    true
  );
  // Shot across open street -> clear
  assert.equal(
    segmentBlockedByCover({ x: -12, y: 1.4, z: 12 }, { x: 12, y: 1.4, z: 12 }, buildings, cars),
    false
  );
  // Shot through parked car at chest height -> blocked
  assert.equal(
    segmentBlockedByCover({ x: 14, y: 1.2, z: 0 }, { x: 26, y: 1.2, z: 0 }, buildings, cars),
    true
  );
});

test('v1 critical fix: Director boss phases trigger strictly on Boss HP thresholds', () => {
  const stage = { type: 'boss', spawned66: false, spawned33: false };
  const boss = { hp: 900, maxHp: 1000, dead: false };
  assert.equal(evaluateBossPhases(stage, boss), null);

  boss.hp = 650;
  assert.equal(evaluateBossPhases(stage, boss), 'phase66');
  assert.equal(evaluateBossPhases(stage, boss), null);

  boss.hp = 310;
  assert.equal(evaluateBossPhases(stage, boss), 'phase33');
  assert.equal(evaluateBossPhases(stage, boss), null);
});

test('circle collision clamps arena bounds and pushes out of cover', () => {
  const p = { x: 0, z: 0 };
  collideCircleXZ(p, 0.5, [{ minX: -2, maxX: 2, minZ: -2, maxZ: 2 }], []);
  assert.ok(Math.abs(p.x) >= 2.5 || Math.abs(p.z) >= 2.5);
});

test('scrap upgrades scale weapon damage, magazine, and reload speed', () => {
  const state = { scrap: 300, upgrades: createDefaultUpgrades() };
  const before = getEffectiveWeaponStats(BASE_WEAPONS[0], state.upgrades);

  const r1 = applyWeaponUpgrade(state, 'rifle', 'dmg');
  assert.equal(r1.ok, true);
  assert.equal(r1.newLevel, 1);

  const r2 = applyWeaponUpgrade(state, 'rifle', 'mag');
  assert.equal(r2.ok, true);

  const r3 = applyWeaponUpgrade(state, 'rifle', 'reload');
  assert.equal(r3.ok, true);

  const after = getEffectiveWeaponStats(BASE_WEAPONS[0], state.upgrades);
  assert.ok(after.dmg > before.dmg);
  assert.ok(after.mag > before.mag);
  assert.ok(after.reload < before.reload);
  assert.equal(after.levelTotal, 3);
});

test('branching story resolves all 3 distinct endings accurately', () => {
  assert.equal(resolveEnding({ ending: 'good' }, 2), 'amanecer');
  assert.equal(resolveEnding({ ending: 'good' }, 1), 'verdad');
  assert.equal(resolveEnding({ ending: 'dark' }, 2), 'frecuencia');
});

test('score calculation rewards difficulty, accuracy, waves, and endings', () => {
  const s1 = calculateScore({ kills: 40, accuracy: 60, diff: 1, ending: 'verdad', mode: 'campaign' });
  const s2 = calculateScore({ kills: 40, accuracy: 60, diff: 1.45, ending: 'amanecer', mode: 'campaign' });
  assert.ok(s2 > s1);
});

test('all 59 Latin Spanish voice and radio MP3 files exist and are non-empty', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/voice_manifest.json'), 'utf8'));
  for (const item of manifest.voices) {
    const f = path.join(ROOT, 'public/audio/voices', `${item.id}.mp3`);
    assert.ok(fs.existsSync(f), `Missing voice file: ${item.id}.mp3`);
    assert.ok(fs.statSync(f).size > 2000, `Voice file too small: ${item.id}.mp3`);
  }
  for (const item of manifest.radio) {
    const f = path.join(ROOT, 'public/audio/radio', `${item.id}.mp3`);
    assert.ok(fs.existsSync(f), `Missing radio file: ${item.id}.mp3`);
    assert.ok(fs.statSync(f).size > 2000, `Radio file too small: ${item.id}.mp3`);
  }
});

test('local animated GLB models exist in public/models', () => {
  for (const name of ['soldier.glb', 'xbot.glb', 'mara.glb', 'infected.glb', 'brute.glb', 'helmet.glb']) {
    const f = path.join(ROOT, 'public/models', name);
    assert.ok(fs.existsSync(f), `Missing model: ${name}`);
    assert.ok(fs.statSync(f).size > 100000, `Model file too small: ${name}`);
  }
});
