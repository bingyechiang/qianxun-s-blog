// game.js — 世界状态、日推进、生产、建造、研究、国策、外交、AI
import { EQUIP, BAT, TERRAIN, TECHS, FOCUS, CONSCRIPTION, ECONOMY, TRADE, ADVISORS, IDEOLOGY, EVENTS } from './data.js';
import { divStats, resolveBattle } from './rules.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (v) => Math.round(v * 10) / 10;
let uid = 1;
const nid = () => 'd' + (uid++);

// ---------------- 地形推断 ----------------
const MOUNT = /Switzerland|Nepal|Bhutan|Afghanistan|Bolivia|Peru|Chile|Tibet|Ecuador|Colombia|Iran|Turkey|Greece|Norway|Austria|Ethiopia|Kenya|Yugoslavia|Albania|Armenia|Georgia|Mongolia|Bhutan/i;
const PLAIN = /United States|Ukraine|Poland|Germany|France|Hungary|Romania|Iraq|Syria|Libya|Egypt|Argentina|Brazil|India|China|Netherlands|Belgium|Denmark/i;
function terrainOf(c) {
  if (MOUNT.test(c.name)) return 'mountain';
  const lat = c.cy, lon = c.cx;
  if (lat > 60) return 'arctic';
  if (lat > 50) return 'forest';
  if (lat > 14 && lat < 34 && lon > -18 && lon < 62) return 'desert';
  if (lat > 16 && lat < 34 && lon > 60 && lon < 78) return 'desert';
  if (lat > -12 && lat < 22 && lon > 92 && lon < 152) return 'jungle';
  if (PLAIN.test(c.name)) return 'plains';
  if (lat > 34 && lat < 52) return 'hills';
  return 'plains';
}

function ideologyOf(c) {
  const n = c.name;
  if (/Germany|Italy|Empire of Japan|Spain|Portugal/.test(n)) return 'fascist';
  if (/USSR|Mongolia/.test(n)) return 'communist';
  if (/United Kingdom|United States|France|Netherlands|Belgium|Denmark|Sweden|Norway|Australia|Canada|New Zealand|Finland|Czechoslovakia|Yugoslavia|Greece|Turkey|Switzerland|Ireland/.test(n)) return 'democratic';
  if (/Saudi|Yemen|Oman|Afghanistan|Nepal|Bhutan|Tibet|Ethiopia|Siam|Iran|Iraq/.test(n)) return 'neutral';
  return 'monarchy';
}

// ---------------- 世界初始化 ----------------
export function initWorld(data) {
  const S = {
    v: 3, day: 0, date: { y: 1936, m: 1, d: 1 },
    prov: {}, country: {}, divs: {}, battles: {}, tpl: {},
    wars: [], log: [], playerTag: null, nextId: 1,
    speed: 1, ended: false,
  };
  for (const c of data.countries) {
    const terr = terrainOf(c);
    S.prov[c.id] = {
      id: c.id, name: c.name, owner: c.id, ctrl: c.id,
      terrain: terr, area: c.area, pop: c.pop, ind: c.ind,
      res: { oil: c.oil, steel: c.steel },
      vp: Math.round(c.ind * 3 + c.pop * 0.6 + 5),
      adj: c.adj.slice(), cx: c.cx, cy: c.cy,
    };
  }
  for (const c of data.countries) S.country[c.id] = makeCountry(c, S);
  // 模板与初始师
  for (const c of data.countries) seedArmy(S, S.country[c.id], c);
  return S;
}

function makeCountry(c, S) {
  const ind = c.ind, pop = c.pop;
  const ideo = ideologyOf(c);
  const civ = Math.max(1, Math.round(ind * 1.15));
  const mil = Math.max(1, Math.round(ind * 0.5));
  const k = {
    tag: c.id, name: c.name, color: hashColor(c.id), ideo,
    ai: true, aiAggr: ideo === 'fascist' ? 0.75 : ideo === 'communist' ? 0.55 : ideo === 'democratic' ? 0.2 : 0.35,
    civ, mil, dock: Math.max(0, Math.round(ind * 0.12)),
    res: { oil: c.oil, steel: c.steel, alu: Math.max(0, ind * 0.15), rubber: c.cy < 20 && c.cx > 90 && c.cx < 130 ? ind * 0.2 : 0 },
    pp: 20, stab: 55, ws: 40,
    laws: { cons: ideo === 'fascist' ? 2 : 1, eco: 0, trade: 0 },
    manpower: Math.round(pop * 1e6 * 0.05), maxMp: 0,
    stock: {}, prod: [], build: [], research: { slots: 3, cur: [], done: [] },
    focus: { cur: null, prog: 0, done: [] },
    templates: [], divs: [], mods: {},
    justify: null, faction: null, capitulated: false,
    advisors: [], lastAi: 0,
    capital: c.id, homeProvs: [c.id],
  };
  // 资源
  k.maxMp = Math.round(pop * 1e6 * CONSCRIPTION[k.laws.cons].mp);
  // 初始库存
  for (const e of Object.keys(EQUIP)) k.stock[e] = 0;
  k.stock.inf = Math.round(pop * 120 + ind * 400);
  k.stock.art = Math.round(pop * 6 + ind * 24);
  k.stock.sup = Math.round(ind * 15);
  // 生产线
  if (mil > 0) k.prod = [{ eq: 'inf', fac: Math.max(1, Math.round(mil * 0.55)) }, { eq: 'art', fac: Math.max(0, Math.round(mil * 0.25)) }];
  const used = k.prod.reduce((s, p) => s + p.fac, 0);
  if (used < mil) k.prod.push({ eq: 'sup', fac: mil - used });
  // 科技
  const pool = TECHS.filter((t) => t.year <= 1936);
  const n = Math.min(pool.length, Math.round(1 + ind * 0.18));
  k.research.done = pool.slice(0, n).map((t) => t.id);
  recomputeMods(k);
  return k;
}

function seedArmy(S, k, c) {
  const nDiv = Math.max(2, Math.round(c.ind * 1.1 + c.pop * 0.05));
  const tplId = 'inf';
  k.templates = [
    { id: 'inf', name: '步兵师', bat: { inf: 9, art: 3 }, sup: ['eng'] },
    { id: 'gar', name: '守备师', bat: { inf: 6 }, sup: [] },
  ];
  if (c.ind > 12) k.templates.push({ id: 'arm', name: '装甲师', bat: { marm: 4, mot: 5 }, sup: ['rec', 'log'] });
  refreshTemplates(S, k);
  const prov = S.prov[k.tag];
  for (let i = 0; i < nDiv; i++) {
    const useArm = k.templates.some((t) => t.id === 'arm') && i % 8 === 7;
    spawnDiv(S, k, useArm ? 'arm' : 'inf', prov.id, 1);
  }
  // 补满库存
  const need = {};
  for (const d of k.divs) {
    const st = S.tpl[`${k.tag}:${d.tpl}`];
    if (!st) continue;
    for (const [e, q] of Object.entries(st.eq)) need[e] = (need[e] || 0) + q;
  }
  for (const [e, q] of Object.entries(need)) k.stock[e] = Math.max(k.stock[e] || 0, Math.round(q * 0.92));
}

function hashColor(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return `hsl(${h} 42% 55%)`;
}

// ---------------- 模板 ----------------
export function refreshTemplates(S, k) {
  for (const t of k.templates) {
    const st = divStats(t, k.mods);
    S.tpl[`${k.tag}:${t.id}`] = st;
  }
}

export function recomputeMods(k) {
  const m = { equip: {}, factoryOut: 0, buildSpeed: 0, researchSpeed: 0, org: 0, brk: 0, def: 0, airPower: 0, casBonus: 0, planning: 0, manpower: 0, justify: 0, navalCap: 0 };
  const apply = (eff) => {
    if (!eff) return;
    for (const [key, val] of Object.entries(eff)) {
      if (key === 'equip') {
        for (const [e, sub] of Object.entries(val)) {
          m.equip[e] = m.equip[e] || {};
          for (const [s, v] of Object.entries(sub)) m.equip[e][s] = (m.equip[e][s] || 0) + v;
        }
      } else if (typeof val === 'number' && key in m) m[key] += val;
    }
  };
  for (const id of k.research.done) { const t = TECHS.find((x) => x.id === id); if (t) apply(t.eff); }
  for (const id of k.focus.done) { const f = FOCUS.find((x) => x.id === id); if (f) apply(f.eff); }
  for (const a of k.advisors || []) { const ad = ADVISORS.find((x) => x.id === a); if (ad) apply(ad.eff); }
  k.mods = m;
}

export function spawnDiv(S, k, tplId, provId, fill = 1) {
  const st = S.tpl[`${k.tag}:${tplId}`];
  if (!st) return null;
  const d = {
    id: nid(), owner: k.tag, tpl: tplId, prov: provId,
    org: st.org * fill, maxOrg: st.org, hp: st.hp * fill, maxHp: st.hp,
    exp: 0, mv: null, battle: null,
  };
  S.divs[d.id] = d;
  k.divs.push(d.id);
  return d;
}

// ---------------- 日期 ----------------
const DIM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function nextDate(dt) {
  dt.d++;
  const leap = (dt.y % 4 === 0 && dt.y % 100 !== 0) || dt.y % 400 === 0;
  const dim = dt.m === 2 && leap ? 29 : DIM[dt.m - 1];
  if (dt.d > dim) { dt.d = 1; dt.m++; if (dt.m > 12) { dt.m = 1; dt.y++; } }
}
export const fmtDate = (dt) => `${dt.y}.${String(dt.m).padStart(2, '0')}.${String(dt.d).padStart(2, '0')}`;

export function pushLog(S, text, kind = 'info') {
  S.log.unshift({ d: fmtDate(S.date), text, kind });
  if (S.log.length > 200) S.log.pop();
}

// ---------------- 主推进 ----------------
export function advance(S, days = 1) {
  const out = { events: [], battles: 0 };
  for (let i = 0; i < days; i++) {
    S.day++; nextDate(S.date);
    for (const tag in S.country) {
      const k = S.country[tag];
      if (k.capitulated) continue;
      tickCountry(S, k);
    }
    tickBattles(S);
    tickMoves(S);
    if (S.day % 7 === 0) { for (const tag in S.country) { const k = S.country[tag]; if (k.ai && !k.capitulated) aiWeekly(S, k); } }
    checkCapitulation(S);
    // 随机事件：只对玩家，约每 8–10 天一次
    if (S.playerTag && S.day % 3 === 0 && !S.ended) {
      const k = S.country[S.playerTag];
      if (k && !k.capitulated) {
        const ev = rollEvent(S, k);
        if (ev) out.events.push(ev);
      }
    }
  }
  return out;
}

export function rollEvent(S, k) {
  if (S.day < 24) return null;
  if (Math.random() > 0.34) return null;
  const last = k.lastEv || {};
  const pool = EVENTS.filter((e) => e.cond(k, S) && !(last.id === e.id && S.day - last.day < 70));
  if (!pool.length) return null;
  const total = pool.reduce((a, e) => a + e.w, 0);
  let x = Math.random() * total;
  for (const e of pool) {
    x -= e.w;
    if (x <= 0) { k.lastEv = { id: e.id, day: S.day }; return e; }
  }
  const first = pool[0];
  k.lastEv = { id: first.id, day: S.day };
  return first;
}

function tickCountry(S, k) {
  const home = (k.homeProvs || [k.tag]).map((id) => S.prov[id]).filter(Boolean);
  if (!home.length) return;
  const p = home[0];
  const popTotal = home.reduce((s, x) => s + x.pop, 0);

  // 资源产出
  const occupied = Object.values(S.prov).filter((x) => x.ctrl === k.tag && x.owner !== k.tag).length;
  const eff = 1 - Math.min(0.5, occupied * 0.06);
  const trade = TRADE[k.laws.trade];
  const steelOut = home.reduce((s, x) => s + (x.res.steel || 0), 0) * trade.res * eff;
  const oilOut = home.reduce((s, x) => s + (x.res.oil || 0), 0) * trade.res * eff;
  const synth = (k.mods.synthOil || 0) * 2;

  // 工厂
  const eco = ECONOMY[k.laws.eco];
  const civTotal = k.civ + Math.floor(k.civ * eco.civToMil * 0.0);
  const consumerNeed = k.civ * eco.consumer;
  const civFree = Math.max(0, k.civ - consumerNeed);
  const milOut = (k.mil + Math.floor(k.civ * eco.civToMil)) * 4.5 * (1 + k.mods.factoryOut) * eff;

  // 生产
  const facSum = k.prod.reduce((s, x) => s + x.fac, 0) || 1;
  const scale = Math.min(1, (k.mil + Math.floor(k.civ * eco.civToMil)) / facSum);
  for (const line of k.prod) {
    const e = EQUIP[line.eq];
    if (!e) continue;
    line.eff = Math.min(1, (line.eff || 0.1) + 0.0035);
    const ic = line.fac * scale * 4.5 * (1 + k.mods.factoryOut) * line.eff;
    const units = ic / e.ic;
    k.stock[line.eq] = (k.stock[line.eq] || 0) + units;
  }

  // 建造
  if (k.build.length) {
    const b = k.build[0];
    const bp = civFree * 4.5 * (1 + k.mods.buildSpeed) * (1 + k.mods.factoryOut);
    b.prog += bp;
    if (b.prog >= b.cost) {
      if (b.type === 'civ') k.civ++;
      else if (b.type === 'mil') k.mil++;
      else if (b.type === 'dock') k.dock++;
      k.build.shift();
      if (k.tag === S.playerTag) pushLog(S, `【建成】${b.type === 'civ' ? '民用工厂' : b.type === 'mil' ? '军用工厂' : '船坞'}投产。`, 'good');
    }
  }

  // 消费品不足 → 稳定下降
  if (k.civ < consumerNeed) k.stab = clamp(k.stab - 0.06, 0, 100);

  // 人力
  const mpCap = Math.round(popTotal * 1e6 * (CONSCRIPTION[k.laws.cons].mp + (k.mods.manpower || 0)));
  k.maxMp = mpCap;
  const growth = popTotal * 1e6 * 0.00035 * (0.5 + k.stab / 200);
  k.manpower = Math.min(mpCap, k.manpower + growth);

  // 政治点数
  k.pp += 1 + (k.mods.ppRate || 0);

  // 研究
  const rs = 1 + (k.mods.researchSpeed || 0);
  for (const r of k.research.cur) {
    const t = TECHS.find((x) => x.id === r.id);
    if (!t) continue;
    r.prog += rs * (0.85 + 0.15 * (k.stab / 100));
    if (r.prog >= t.cost) {
      k.research.done.push(t.id);
      k.research.cur = k.research.cur.filter((x) => x.id !== r.id);
      recomputeMods(k); refreshTemplates(S, k);
      if (k.tag === S.playerTag) pushLog(S, `【研究完成】${t.name}`, 'good');
    }
  }

  // 国策
  if (k.focus.cur) {
    const f = FOCUS.find((x) => x.id === k.focus.cur);
    if (f) {
      k.focus.prog += 1;
      if (k.focus.prog >= f.days) {
        k.focus.done.push(f.id);
        k.focus.cur = null; k.focus.prog = 0;
        applyFocus(S, k, f);
        recomputeMods(k); refreshTemplates(S, k);
      }
    }
  }

  // 延迟项目
  if (k.pending && k.pending.length) {
    for (const p of k.pending) {
      if (p.day > S.day) continue;
      if (p.mil) k.mil += p.mil;
      if (p.civ) k.civ += p.civ;
    }
    k.pending = k.pending.filter((p) => p.day > S.day);
  }

  // 造宣称
  tickJustify(S, k);

  // 补员
  refit(S, k);

  // 稳定度漂移
  const war = isAtWar(S, k.tag);
  let ds = (55 - k.stab) * 0.004;
  if (war) ds -= 0.012;
  if (k.stab < 30) ds -= 0.01;
  k.stab = clamp(k.stab + ds, 0, 100);
  k.ws = clamp(k.ws + (war ? -0.02 : (45 - k.ws) * 0.006), 0, 100);
}

function applyFocus(S, k, f) {
  if (f.eff.civ) k.civ += f.eff.civ;
  if (f.eff.mil) k.mil += f.eff.mil;
  if (f.eff.pp) k.pp += f.eff.pp;
  if (f.eff.stab) k.stab = clamp(k.stab + f.eff.stab, 0, 100);
  if (f.eff.ws) k.ws = clamp(k.ws + f.eff.ws, 0, 100);
  if (f.tag === S.playerTag) pushLog(S, `【国策完成】${f.name}：${f.eff.note || ''}`, 'good');
}

// 补员：用库存装备恢复 HP / 组织度
function refit(S, k) {
  for (const id of k.divs) {
    const d = S.divs[id];
    if (!d) continue;
    const st = S.tpl[`${k.tag}:${d.tpl}`];
    if (!st) continue;
    const hpGap = d.maxHp - d.hp;
    if (hpGap > 0.5 && d.org > 0) {
      const ratio = hpGap / d.maxHp;
      let can = 1;
      for (const [e, q] of Object.entries(st.eq)) {
        const need = q * ratio * 0.08;
        if ((k.stock[e] || 0) < need) { can = Math.min(can, (k.stock[e] || 0) / Math.max(0.001, need)); }
      }
      if (can > 0.01) {
        const add = hpGap * Math.min(1, can * 0.5);
        d.hp = Math.min(d.maxHp, d.hp + add);
        for (const [e, q] of Object.entries(st.eq)) k.stock[e] = Math.max(0, (k.stock[e] || 0) - q * (add / d.maxHp) * 0.08);
      }
    }
    // 组织度恢复
    const rec = (d.battle ? 0.3 : 3.2) * (1 + (k.mods.org || 0) * 0.02);
    if (d.org < d.maxOrg) d.org = Math.min(d.maxOrg, d.org + rec);
    d.exp = Math.min(100, d.exp + 0.002);
  }
}

// ---------------- 战斗 ----------------
export function isAtWar(S, tag) {
  return S.wars.some((w) => !w.done && (w.a === tag || w.b === tag));
}
export function enemyOf(S, tag) {
  const out = [];
  for (const w of S.wars) {
    if (w.done) continue;
    if (w.a === tag) out.push(w.b);
    else if (w.b === tag) out.push(w.a);
  }
  return out;
}

function bkey(atk, def, prov) { return `${atk}>${def}@${prov}`; }

export function startBattle(S, atkTag, defTag, provId, atkIds) {
  const key = bkey(atkTag, defTag, provId);
  if (S.battles[key]) return S.battles[key];
  const atk = (atkIds ? atkIds.map((id) => S.divs[id]) : Object.values(S.divs).filter((d) => d.owner === atkTag && d.prov === provId))
    .filter((d) => d && d.org > 0).slice(0, 28);
  const def = Object.values(S.divs).filter((d) => d.owner === defTag && d.prov === provId && d.org > 0).slice(0, 28);
  if (!atk.length) return null;
  // 兵力太少不开战，等后续部队到齐，避免添油
  if (atk.length < Math.min(6, def.length)) return null;
  const b = { key, prov: provId, atk: atk.map((d) => d.id), def: def.map((d) => d.id), atkTag, defTag, days: 0, airA: 0, airD: 0 };
  S.battles[key] = b;
  for (const d of atk) d.battle = key;
  for (const d of def) d.battle = key;
  return b;
}

function tickBattles(S) {
  for (const key of Object.keys(S.battles)) {
    const b = S.battles[key];
    if (!S.battles[key]) continue;
    // 组织度归零的师退出战斗，释放位置给预备队
    for (const id of [...b.atk, ...b.def]) {
      const d = S.divs[id];
      if (d && d.org <= 0) d.battle = null;
    }
    b.atk = b.atk.filter((id) => S.divs[id] && S.divs[id].org > 0);
    b.def = b.def.filter((id) => S.divs[id] && S.divs[id].org > 0);

    // 增援：从同省预备队补充
    reinforce(S, b, 'atk');
    reinforce(S, b, 'def');

    const res = resolveBattle(b, S);
    if (res === 'atk') {
      winBattle(S, b, 'atk');
    } else if (res === 'def') {
      winBattle(S, b, 'def');
    }
  }
}

function reinforce(S, b, side) {
  const tag = side === 'atk' ? b.atkTag : b.defTag;
  const prov = S.prov[b.prov];
  const terr = TERRAIN[prov.terrain] || TERRAIN.plains;
  const popOf = (t) => {
    const c = S.country[t];
    if (!c) return 20;
    return (c.homeProvs || [t]).reduce((s, id) => s + (S.prov[id] ? S.prov[id].pop : 0), 0);
  };
  const widthCap = Math.min(1400, terr.w + Math.max(popOf(b.atkTag), popOf(b.defTag)) * 6);
  const cap = Math.max(3, Math.floor(widthCap / 27));
  const pool = Object.values(S.divs).filter((d) => d.owner === tag && d.prov === b.prov && !d.battle && d.org > d.maxOrg * 0.45);
  for (const d of pool) {
    if (b[side].length >= cap) break;
    b[side].push(d.id); d.battle = b.key;
  }
}

function winBattle(S, b, side) {
  const winner = side === 'atk' ? b.atkTag : b.defTag;
  const loser = side === 'atk' ? b.defTag : b.atkTag;
  delete S.battles[b.key];

  for (const id of [...b.atk, ...b.def]) {
    const d = S.divs[id];
    if (!d) continue;
    d.battle = null;
    if (d.org <= 0) { d.org = d.maxOrg * 0.12; d.hp = Math.max(1, d.hp * 0.92); }
  }

  if (side === 'atk') {
    const prov = S.prov[b.prov];
    prov.ctrl = b.atkTag;
    // 胜利者进入
    for (const id of b.atk) { const d = S.divs[id]; if (d) { d.prov = b.prov; } }
    // 败者撤退
    const retreatTo = Object.values(S.prov).find((p) => p.ctrl === loser && p.id !== b.prov);
    const lk = S.country[loser];
    for (const id of b.def) {
      const d = S.divs[id];
      if (!d) continue;
      if (d.hp < d.maxHp * 0.22 || !retreatTo) {
        delete S.divs[id];
        if (lk) lk.divs = lk.divs.filter((x) => x !== id);
        continue;
      }
      d.prov = retreatTo.id;
    }
    if (S.playerTag === b.atkTag) pushLog(S, `【攻克】${prov.name}（${TERRAIN[prov.terrain].name}）`, 'good');
    else if (S.playerTag === loser) pushLog(S, `【失守】${prov.name} 被 ${S.country[b.atkTag].name} 占领。`, 'bad');
    checkCapitulation(S);
  } else {
    const home = Object.values(S.prov).find((p) => p.ctrl === b.atkTag && p.id !== b.prov);
    for (const id in S.divs) {
      const d = S.divs[id];
      if (d.owner !== b.atkTag || d.prov !== b.prov) continue;
      d.battle = null;
      if (home) d.prov = home.id;
      d.org = Math.max(0, d.org * 0.45);
    }
    if (S.playerTag === b.defTag) pushLog(S, `【守住】${S.prov[b.prov].name}，敌军攻势被击退。`, 'good');
    else if (S.playerTag === b.atkTag) pushLog(S, `【受挫】对 ${S.prov[b.prov].name} 的进攻失败。`, 'bad');
  }
}

// ---------------- 移动 ----------------
export function orderMove(S, divIds, toProv) {
  for (const id of divIds) {
    const d = S.divs[id];
    if (!d || d.battle) continue;
    const from = S.prov[d.prov];
    if (!from || !from.adj.includes(toProv)) continue;
    d.mv = { to: toProv, prog: 0 };
  }
}

function tickMoves(S) {
  for (const id in S.divs) {
    const d = S.divs[id];
    if (!d.mv) continue;
    const st = S.tpl[`${d.owner}:${d.tpl}`];
    if (!st) { d.mv = null; continue; }
    const dest = S.prov[d.mv.to];
    if (!dest) { d.mv = null; continue; }
    const terr = TERRAIN[dest.terrain] || TERRAIN.plains;
    const hostile = dest.ctrl !== d.owner && isAtWar(S, d.owner) && enemyOf(S, d.owner).includes(dest.ctrl);
    const speed = st.spd * terr.spd * 10;
    d.mv.prog += speed;
    if (d.mv.prog >= 100) {
      const to = d.mv.to;
      d.mv = null;
      if (hostile) {
        d.prov = to; // 进入目标省（尚未占领），便于增援
        startBattle(S, d.owner, dest.ctrl, to);
      } else {
        d.prov = to;
      }
    }
  }
}

// ---------------- 投降 ----------------
function checkCapitulation(S) {
  for (const tag in S.country) {
    const k = S.country[tag];
    if (k.capitulated) continue;
    const provs = (k.homeProvs || [tag]).map((id) => S.prov[id]).filter(Boolean);
    if (!provs.length) continue;
    const home = provs[0];
    if (provs.every((x) => x.ctrl !== tag)) {
      k.capitulated = true;
      const victor = home.ctrl;
      pushLog(S, `【投降】${k.name} 全境陷落，被 ${S.country[victor] ? S.country[victor].name : victor} 吞并。`, 'bad');
      // 吞并：清理它占领的其它省份
      for (const x of Object.values(S.prov)) if (x.ctrl === tag) x.ctrl = victor;
      for (const x of provs) x.owner = victor;
      const vk = S.country[victor];
      if (vk) {
        vk.homeProvs = vk.homeProvs || [];
        for (const x of provs) if (!vk.homeProvs.includes(x.id)) vk.homeProvs.push(x.id);
        vk.civ += Math.round(S.country[tag].civ * 0.3);
        vk.mil += Math.round(S.country[tag].mil * 0.3);
      }
      for (const id of k.divs) { const d = S.divs[id]; if (d) delete S.divs[id]; }
      k.divs = [];
      for (const w of S.wars) if (!w.done && (w.a === tag || w.b === tag)) w.done = true;
      if (tag === S.playerTag) S.ended = 'lost';
    }
  }
}

// ---------------- 外交 ----------------
export function declareWar(S, aTag, bTag) {
  if (S.wars.some((w) => !w.done && ((w.a === aTag && w.b === bTag) || (w.a === bTag && w.b === aTag)))) return 'already';
  const a = S.country[aTag], b = S.country[bTag];
  if (!a || !b) return 'no';
  if (a.capitulated) return '我方已亡国';
  if (b.capitulated) return '目标已不存在';
  S.wars.push({ a: aTag, b: bTag, start: S.day, done: false });
  a.ws = clamp(a.ws + 5, 0, 100);
  if (aTag === S.playerTag) pushLog(S, `【宣战】对 ${b.name} 宣战。`, 'bad');
  if (bTag === S.playerTag) pushLog(S, `【被宣战】${a.name} 向我们宣战！`, 'bad');
  return null;
}

export function canJustify(S, k, target) {
  if (k.justify && k.justify.target === target) return '正在造宣称';
  if (S.wars.some((w) => !w.done && ((w.a === k.tag && w.b === target) || (w.b === k.tag && w.a === target)))) return '已在交战';
  return null;
}

export function startJustify(S, k, target) {
  const err = canJustify(S, k, target);
  if (err) return err;
  const adj = (k.homeProvs || [k.tag]).flatMap((id) => (S.prov[id] ? S.prov[id].adj : []));
  if (!adj.includes(target)) return '不相邻';
  const cost = 25;
  if (k.pp < cost) return `政治点数不足（需 ${cost}）`;
  k.pp -= cost;
  k.justify = { target, prog: 0, need: Math.round(30 / (1 + (k.mods.justify || 0))) };
  return null;
}

function tickJustify(S, k) {
  if (!k.justify) return;
  k.justify.prog += 1;
  if (k.justify.prog >= k.justify.need) {
    k.warGoal = k.justify.target;
    if (k.tag === S.playerTag) pushLog(S, `【宣称就绪】对 ${S.country[k.justify.target].name} 的战争目标已备好，可以宣战。`, 'good');
    k.justify = null;
  }
}

// ---------------- AI ----------------
function aiWeekly(S, k) {
  if (k.capitulated) return;
  // 研究
  while (k.research.cur.length < k.research.slots) {
    const cand = TECHS.filter((t) => !k.research.done.includes(t.id) && !k.research.cur.some((r) => r.id === t.id)
      && t.req.every((r) => k.research.done.includes(r))
      && !(t.excl || []).some((e) => k.research.done.includes(e))
      && t.year <= S.date.y + 1);
    if (!cand.length) break;
    cand.sort((a, b) => a.cost - b.cost);
    k.research.cur.push({ id: cand[0].id, prog: 0 });
  }
  // 国策
  if (!k.focus.cur) {
    const cand = FOCUS.filter((f) => !k.focus.done.includes(f.id) && f.req.every((r) => k.focus.done.includes(r)));
    if (cand.length) { k.focus.cur = cand[Math.floor(Math.random() * cand.length)].id; k.focus.prog = 0; }
  }
  // 法律
  if (k.pp > 180 && k.laws.cons < 4 && isAtWar(S, k.tag)) { k.pp -= CONSCRIPTION[k.laws.cons + 1].cost; k.laws.cons++; }
  // 建造
  if (k.build.length === 0) {
    const type = Math.random() < (isAtWar(S, k.tag) ? 0.6 : 0.45) ? 'mil' : 'civ';
    k.build.push({ type, prog: 0, cost: type === 'civ' ? 10800 : 7200 });
  }
  // 造兵
  if (k.stock.inf > 1500 && k.manpower > 20000 && k.divs.length < 90) {
    const need = {};
    const st = S.tpl[`${k.tag}:inf`];
    let ok = true;
    for (const [e, q] of Object.entries(st.eq)) { need[e] = q; if ((k.stock[e] || 0) < q) ok = false; }
    if (ok) {
      for (const [e, q] of Object.entries(need)) k.stock[e] -= q;
      k.manpower -= st.mp;
      spawnDiv(S, k, 'inf', k.tag, 1);
    }
  }
  // 交战中的进攻
  if (isAtWar(S, k.tag)) {
    const enemies = enemyOf(S, k.tag);
    for (const e of enemies) {
      const ep = S.prov[e];
      const home = S.prov[k.capital || k.tag];
      if (!ep || !home || !home.adj.includes(e)) continue;
      const idle = k.divs.filter((id) => S.divs[id] && !S.divs[id].battle && !S.divs[id].mv && S.divs[id].org > S.divs[id].maxOrg * 0.6);
      const keep = Math.max(2, Math.floor(k.divs.length * 0.35));
      const spare = idle.length - keep;
      if (spare >= 2) orderMove(S, idle.slice(0, Math.min(10, spare)), e);
    }
    return;
  }
  // 宣战：1938 年前基本不打，之后逐年放开；同一国家每年最多一次
  if (k.ws < 40) return;
  const yearF = Math.max(0, (S.date.y - 1938) / 2);
  if (yearF <= 0) return;
  if (k.lastWarYear === S.date.y) return;
  if (Math.random() > k.aiAggr * 0.3 * yearF) return;
  const p = S.prov[k.tag];
  const targets = p.adj.map((id) => S.country[id]).filter((x) => x && !x.capitulated && !isAtWar(S, x.tag));
  if (!targets.length) return;
  const myPow = armyPower(S, k.tag);
  for (const t of targets) {
    const tp = armyPower(S, t.tag);
    if (myPow > tp * 2.2 && Math.random() < k.aiAggr) {
      const err = declareWar(S, k.tag, t.tag);
      if (!err) { k.lastWarYear = S.date.y; return; }
    }
  }
}

export function armyPower(S, tag) {
  let p = 0;
  for (const id of S.country[tag].divs) {
    const d = S.divs[id];
    if (!d) continue;
    const st = S.tpl[`${tag}:${d.tpl}`];
    if (!st) continue;
    p += st.sa * 1.0 + st.def * 0.6 + (d.org / Math.max(1, d.maxOrg)) * 40;
  }
  return p;
}

export { clamp, r1 };
