export const BASE_WEAPONS = [
  {
    id: 'rifle',
    slot: 1,
    name: 'RIFLE AK · CENIZA',
    shortName: '1 AK',
    dmg: 34,
    rate: 115,
    mag: 30,
    reload: 1.55,
    spread: 0.015,
    adsSpread: 0.0035,
    pellets: 1,
    auto: true,
    reserve: 120,
    kick: 0.052,
    headMult: 2.1,
    adsFov: 48,
    locked: false,
  },
  {
    id: 'shotgun',
    slot: 2,
    name: 'ESCOPETA · ÓXIDO',
    shortName: '2 ESCOPETA',
    dmg: 16,
    rate: 780,
    mag: 6,
    reload: 2.05,
    spread: 0.068,
    adsSpread: 0.048,
    pellets: 8,
    auto: false,
    reserve: 18,
    kick: 0.15,
    headMult: 1.85,
    adsFov: 56,
    locked: true,
  },
  {
    id: 'pistol',
    slot: 3,
    name: 'PISTOLA P9 · SERVICIO',
    shortName: '3 P9',
    dmg: 26,
    rate: 225,
    mag: 14,
    reload: 1.05,
    spread: 0.018,
    adsSpread: 0.005,
    pellets: 1,
    auto: false,
    reserve: 84,
    kick: 0.036,
    headMult: 2.2,
    adsFov: 52,
    locked: false,
  },
  {
    id: 'sniper',
    slot: 4,
    name: 'FRANCO · FRECUENCIA',
    shortName: '4 FRANCO',
    dmg: 128,
    rate: 1050,
    mag: 5,
    reload: 2.25,
    spread: 0.035,
    adsSpread: 0.0008,
    pellets: 1,
    auto: false,
    reserve: 20,
    kick: 0.17,
    headMult: 2.6,
    adsFov: 24,
    scoped: true,
    locked: true,
  },
];

export const MAX_UPGRADE_LEVEL = 3;

export function createDefaultUpgrades() {
  const out = {};
  for (const w of BASE_WEAPONS) {
    out[w.id] = { dmg: 0, mag: 0, reload: 0 };
  }
  return out;
}

export function getUpgradeCost(weaponId, stat, currentLevel) {
  const base = weaponId === 'sniper' ? 55 : weaponId === 'shotgun' ? 45 : weaponId === 'rifle' ? 40 : 30;
  const statMult = stat === 'dmg' ? 1.15 : stat === 'mag' ? 1.0 : 0.9;
  return Math.round(base * statMult * (currentLevel + 1));
}

export function getEffectiveWeaponStats(weaponBase, upgrades = {}) {
  const u = upgrades[weaponBase.id] || { dmg: 0, mag: 0, reload: 0 };
  return {
    ...weaponBase,
    dmg: Math.round(weaponBase.dmg * (1 + 0.16 * (u.dmg || 0))),
    mag: Math.round(weaponBase.mag * (1 + 0.22 * (u.mag || 0))),
    reload: Number((weaponBase.reload * Math.max(0.55, 1 - 0.15 * (u.reload || 0))).toFixed(2)),
    levelTotal: (u.dmg || 0) + (u.mag || 0) + (u.reload || 0),
  };
}

export function applyWeaponUpgrade(state, weaponId, stat) {
  if (!state.upgrades) state.upgrades = createDefaultUpgrades();
  if (!state.upgrades[weaponId]) state.upgrades[weaponId] = { dmg: 0, mag: 0, reload: 0 };
  const lvl = state.upgrades[weaponId][stat] || 0;
  if (lvl >= MAX_UPGRADE_LEVEL) return { ok: false, reason: 'max' };
  const cost = getUpgradeCost(weaponId, stat, lvl);
  if ((state.scrap || 0) < cost) return { ok: false, reason: 'scrap', cost };
  state.scrap -= cost;
  state.upgrades[weaponId][stat] = lvl + 1;
  return { ok: true, newLevel: lvl + 1, cost, remainingScrap: state.scrap };
}

export const SHOP_ITEMS = {
  ammo: { id: 'ammo', label: 'Caja de Munición', cost: 35, desc: '+60 AK · +12 Escopeta · +36 P9 · +8 Franco' },
  medkit: { id: 'medkit', label: 'Botiquín Portátil [Q]', cost: 40, desc: '+1 Botiquín (+45 HP al instante)' },
  grenade: { id: 'grenade', label: 'Pack Granadas [G]', cost: 45, desc: '+2 Granadas de fragmentación' },
};

export function resolveEnding(flags = {}, confianza = 0) {
  if (flags.ending === 'dark') return 'frecuencia';
  if ((confianza || 0) >= 2) return 'amanecer';
  return 'verdad';
}

export function calculateScore({ kills = 0, accuracy = 0, deaths = 0, waves = 0, diff = 1, ending = 'none', mode = 'campaign' }) {
  const diffMult = diff >= 1.4 ? 1.45 : diff <= 0.8 ? 0.8 : 1.0;
  const base =
    kills * 110 +
    Math.round(accuracy * 22) +
    waves * 650 +
    (mode === 'campaign' ? (ending === 'amanecer' ? 2500 : ending === 'verdad' ? 1800 : 1200) : 0) -
    deaths * 350;
  return Math.max(100, Math.round(base * diffMult));
}
