import { createClient } from '@base44/sdk';

const LOCAL_SAVE_KEY = 'ceniza-v2-save';
const LOCAL_LB_KEY = 'ceniza-v2-leaderboard';
const LOCAL_STATS_KEY = 'ceniza-v2-ending-stats';
const LOCAL_ALIAS_KEY = 'ceniza-v2-alias';
const LOCAL_UNLOCKED_KEY = 'ceniza-v2-unlocked';

const appId = import.meta.env?.VITE_BASE44_APP_ID || '';
let client = null;

if (appId) {
  try {
    client = createClient({
      appId,
      options: {
        onError: (err) => {
          console.warn('[Base44] Fallback local activo:', err?.message || err);
        },
      },
    });
  } catch (e) {
    console.warn('[Base44] No se pudo iniciar cliente remoto:', e);
    client = null;
  }
}

export function isCloudEnabled() {
  return Boolean(client);
}

export function getPlayerAlias() {
  try {
    return localStorage.getItem(LOCAL_ALIAS_KEY) || 'ELIÁN_ROJAS';
  } catch {
    return 'ELIÁN_ROJAS';
  }
}

export function setPlayerAlias(alias) {
  const clean = String(alias || 'ELIÁN_ROJAS').trim().toUpperCase().slice(0, 18) || 'ELIÁN_ROJAS';
  try {
    localStorage.setItem(LOCAL_ALIAS_KEY, clean);
  } catch {}
  return clean;
}

export function getUnlockedChapter() {
  try {
    return parseInt(localStorage.getItem(LOCAL_UNLOCKED_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function setUnlockedChapter(ch) {
  try {
    const prev = getUnlockedChapter();
    const next = Math.max(prev, ch);
    localStorage.setItem(LOCAL_UNLOCKED_KEY, String(next));
    return next;
  } catch {
    return ch;
  }
}

export function loadLocalSave() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_SAVE_KEY) || 'null');
  } catch {
    return null;
  }
}

export function clearLocalSave() {
  try {
    localStorage.removeItem(LOCAL_SAVE_KEY);
  } catch {}
}

export async function saveCampaignProgress(payload) {
  const record = {
    slot_key: `slot_${getPlayerAlias()}`,
    player_name: getPlayerAlias(),
    ...payload,
  };
  try {
    localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(record));
    setUnlockedChapter(record.unlocked || 0);
  } catch {}

  if (!client) return { synced: false, local: true };

  try {
    const existing = await client.entities.CampaignSave.filter(
      { slot_key: record.slot_key },
      '-updated_date',
      1,
      0
    );
    if (existing && existing.length > 0 && existing[0]?.id) {
      await client.entities.CampaignSave.update(existing[0].id, record);
    } else {
      await client.entities.CampaignSave.create(record);
    }
    return { synced: true, local: true };
  } catch {
    return { synced: false, local: true };
  }
}

export async function loadCampaignProgress() {
  const local = loadLocalSave();
  if (!client) return local;
  try {
    const rows = await client.entities.CampaignSave.filter(
      { slot_key: `slot_${getPlayerAlias()}` },
      '-updated_date',
      1,
      0
    );
    if (rows && rows.length > 0) {
      const cloud = rows[0];
      try {
        localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(cloud));
        setUnlockedChapter(cloud.unlocked || 0);
      } catch {}
      return cloud;
    }
  } catch {}
  return local;
}

const DEFAULT_LEADERBOARD = [
  { player_name: 'MARA_MX', mode: 'horde', difficulty: 'apocaliptica', score: 14850, kills: 142, accuracy: 68, waves_survived: 12, duration_seconds: 640, ending: 'none' },
  { player_name: 'ROJAS_CL', mode: 'campaign', difficulty: 'apocaliptica', score: 12420, kills: 89, accuracy: 62, waves_survived: 0, duration_seconds: 910, ending: 'amanecer' },
  { player_name: 'CANAL9_CO', mode: 'horde', difficulty: 'normal', score: 10980, kills: 110, accuracy: 59, waves_survived: 9, duration_seconds: 515, ending: 'none' },
  { player_name: 'CENIZA_AR', mode: 'campaign', difficulty: 'normal', score: 9310, kills: 76, accuracy: 55, waves_survived: 0, duration_seconds: 840, ending: 'verdad' },
];

export async function submitLeaderboardEntry(entry) {
  const clean = {
    player_name: setPlayerAlias(entry.player_name || getPlayerAlias()),
    mode: entry.mode === 'horde' ? 'horde' : 'campaign',
    difficulty: entry.difficulty || 'normal',
    score: Math.max(0, Math.round(entry.score || 0)),
    kills: Math.max(0, Math.round(entry.kills || 0)),
    accuracy: Math.max(0, Math.min(100, Math.round(entry.accuracy || 0))),
    waves_survived: Math.max(0, Math.round(entry.waves_survived || 0)),
    duration_seconds: Math.max(0, Math.round(entry.duration_seconds || 0)),
    ending: entry.ending || 'none',
  };

  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_LB_KEY) || '[]');
    list.push({ ...clean, created_local: Date.now() });
    list.sort((a, b) => b.score - a.score);
    localStorage.setItem(LOCAL_LB_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {}

  if (!client) return { synced: false, entry: clean };
  try {
    await client.entities.LeaderboardEntry.create(clean);
    return { synced: true, entry: clean };
  } catch {
    return { synced: false, entry: clean };
  }
}

export async function fetchLeaderboard(mode = 'all', limit = 12) {
  let local = [];
  try {
    local = JSON.parse(localStorage.getItem(LOCAL_LB_KEY) || '[]');
  } catch {
    local = [];
  }

  let remote = [];
  if (client) {
    try {
      const q = mode === 'all' ? {} : { mode };
      remote = await client.entities.LeaderboardEntry.filter(q, '-score', limit, 0);
    } catch {
      remote = [];
    }
  }

  const merged = [...(remote || []), ...local, ...DEFAULT_LEADERBOARD];
  const filtered = mode === 'all' ? merged : merged.filter((r) => r.mode === mode);
  filtered.sort((a, b) => (b.score || 0) - (a.score || 0));
  return {
    cloud: Boolean(client && remote.length > 0),
    rows: filtered.slice(0, limit),
  };
}

export async function recordEndingTelemetry({ ending, helped_survivor, shared_supplies, confianza, difficulty }) {
  const rec = {
    ending,
    helped_survivor: Boolean(helped_survivor),
    shared_supplies: Boolean(shared_supplies),
    confianza: Number(confianza || 0),
    difficulty: difficulty || 'normal',
  };
  try {
    const arr = JSON.parse(localStorage.getItem(LOCAL_STATS_KEY) || '[]');
    arr.push(rec);
    localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(arr.slice(-50)));
  } catch {}

  if (client) {
    try {
      await client.entities.EndingStats.create(rec);
    } catch {}
  }
}

export async function fetchEndingTelemetry() {
  const baseline = [
    { ending: 'amanecer', helped_survivor: true, shared_supplies: true },
    { ending: 'amanecer', helped_survivor: true, shared_supplies: true },
    { ending: 'verdad', helped_survivor: true, shared_supplies: false },
    { ending: 'verdad', helped_survivor: false, shared_supplies: true },
    { ending: 'frecuencia', helped_survivor: false, shared_supplies: false },
  ];
  let rows = [...baseline];
  try {
    const local = JSON.parse(localStorage.getItem(LOCAL_STATS_KEY) || '[]');
    rows = [...rows, ...local];
  } catch {}
  if (client) {
    try {
      const cloudRows = await client.entities.EndingStats.list('-created_date', 200);
      if (Array.isArray(cloudRows) && cloudRows.length) {
        rows = [...cloudRows, ...rows];
      }
    } catch {}
  }
  const total = Math.max(1, rows.length);
  const pct = (fn) => Math.round((rows.filter(fn).length / total) * 100);
  return {
    total,
    amanecer: pct((r) => r.ending === 'amanecer'),
    verdad: pct((r) => r.ending === 'verdad'),
    frecuencia: pct((r) => r.ending === 'frecuencia'),
    helped: pct((r) => r.helped_survivor),
    shared: pct((r) => r.shared_supplies),
  };
}
