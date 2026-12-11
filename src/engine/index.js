// index.js — 对外接口
export * from './data.js';
export * from './rules.js';
export * from './game.js';

import { TECHS, FOCUS, CONSCRIPTION, ECONOMY, TRADE, ADVISORS, EQUIP } from './data.js';
import { divStats } from './rules.js';
import { recomputeMods, refreshTemplates, spawnDiv, pushLog, clamp, fmtDate, armyPower } from './game.js';

// ---------------- 玩家建国 ----------------
export function newGame(S, picks, opts) {
  const tag = 'PLAYER';
  const ps = picks.map((id) => S.prov[id]).filter(Boolean);
  if (!ps.length) return null;
  const src = ps.map((p) => S.country[p.owner]).filter(Boolean);

  const sum = (f) => src.reduce((s, k) => s + (f(k) || 0), 0);
  const pop = ps.reduce((s, p) => s + p.pop, 0);
  const ind = ps.reduce((s, p) => s + p.ind, 0);

  const k = {
    tag, name: opts.name || '新国家', color: opts.color || '#b03a2e',
    ideo: opts.gov || 'monarchy', ai: false, aiAggr: 0,
    civ: Math.round(sum((x) => x.civ)), mil: Math.round(sum((x) => x.mil)), dock: Math.round(sum((x) => x.dock)),
    res: {
      oil: ps.reduce((s, p) => s + (p.res.oil || 0), 0),
      steel: ps.reduce((s, p) => s + (p.res.steel || 0), 0),
      alu: sum((x) => x.res.alu), rubber: sum((x) => x.res.rubber),
    },
    pp: 30, stab: opts.stab ?? 55, ws: 40,
    laws: { cons: 1, eco: 0, trade: 0 },
    manpower: Math.round(pop * 1e6 * 0.05), maxMp: 0,
    stock: {}, prod: [], build: [], research: { slots: 3, cur: [], done: [] },
    focus: { cur: null, prog: 0, done: [] },
    templates: [], divs: [], mods: {}, advisors: [],
    justify: null, faction: null, capitulated: false, warGoal: null,
    capital: ps[0].id, homeProvs: ps.map((x) => x.id),
  };

  // 合并库存
  for (const e of Object.keys(EQUIP)) k.stock[e] = Math.round(sum((x) => x.stock[e] || 0));
  // 合并模板
  const seen = new Set();
  for (const x of src) for (const t of x.templates) {
    const key = JSON.stringify(t.bat) + (t.sup || []).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    k.templates.push({ id: t.id + '_' + k.templates.length, name: t.name, bat: { ...t.bat }, sup: [...(t.sup || [])] });
  }
  if (!k.templates.length) k.templates.push({ id: 'inf', name: '步兵师', bat: { inf: 9, art: 3 }, sup: ['eng'] });

  // 接收部队
  for (const x of src) {
    for (const id of x.divs) {
      const d = S.divs[id];
      if (!d) continue;
      d.owner = tag;
      // 映射模板
      const t = k.templates.find((z) => z.name === (x.templates.find((q) => q.id === d.tpl) || {}).name) || k.templates[0];
      d.tpl = t.id;
      k.divs.push(id);
    }
    x.divs = [];
  }

  // 省份归属
  for (const p of ps) { p.owner = tag; p.ctrl = tag; }
  // 清理原国家
  for (const x of src) {
    x.capitulated = true;
    delete S.country[x.tag];
    for (const w of S.wars) if (!w.done && (w.a === x.tag || w.b === x.tag)) w.done = true;
  }

  S.country[tag] = k;
  S.playerTag = tag;
  refreshTemplates(S, k);
  recomputeMods(k);

  // 生产线
  const mil = k.mil;
  k.prod = [
    { eq: 'inf', fac: Math.max(1, Math.round(mil * 0.5)), eff: 0.3 },
    { eq: 'art', fac: Math.max(1, Math.round(mil * 0.28)), eff: 0.2 },
  ];
  const used = k.prod.reduce((s, p) => s + p.fac, 0);
  if (used < mil) k.prod.push({ eq: 'sup', fac: mil - used, eff: 0.1 });

  // 继承被合并国家的既有科技
  k.research.done = [...new Set(src.flatMap((x) => x.research.done))];
  recomputeMods(k);
  refreshTemplates(S, k);
  // 初始研究：补满空槽
  const pool = TECHS.filter((t) => t.year <= 1937 && t.req.every((r) => k.research.done.includes(r)) && !k.research.done.includes(t.id));
  for (const t of pool.slice(0, k.research.slots)) k.research.cur.push({ id: t.id, prog: 0 });

  // 初始建造
  k.build.push({ type: 'civ', prog: 0, cost: 10800 });

  k.maxMp = Math.round(pop * 1e6 * CONSCRIPTION[k.laws.cons].mp);
  pushLog(S, `【${k.name}】宣告成立。领土 ${ps.length} 省，人口 ${Math.round(pop)} 百万，民用工厂 ${k.civ}，军用工厂 ${k.mil}。`, 'good');
  return k;
}

// ---------------- 操作 ----------------
export function setLaw(S, k, type, idx) {
  const arr = type === 'cons' ? CONSCRIPTION : type === 'eco' ? ECONOMY : TRADE;
  if (idx < 0 || idx >= arr.length) return '无效';
  if (idx === k.laws[type]) return '已生效';
  const cost = arr[idx].cost || 0;
  if (k.pp < cost) return `政治点数不足（需 ${cost}）`;
  k.pp -= cost;
  k.laws[type] = idx;
  if (type === 'cons') k.maxMp = Math.round(S.prov[k.capital].pop * 1e6 * CONSCRIPTION[idx].mp);
  return null;
}

export function addBuild(S, k, type) {
  const cost = type === 'civ' ? 10800 : type === 'mil' ? 7200 : 6400;
  k.build.push({ type, prog: 0, cost });
  return null;
}
export function cancelBuild(S, k, i) { k.build.splice(i, 1); }

export function setProd(S, k, idx, eq, fac) {
  const line = k.prod[idx];
  if (!line) return;
  if (eq) line.eq = eq;
  if (fac != null) line.fac = Math.max(0, Math.round(fac));
  // 限制总工厂
  const total = k.prod.reduce((s, p) => s + p.fac, 0);
  if (total > k.mil) {
    let over = total - k.mil;
    for (let i = k.prod.length - 1; i >= 0 && over > 0; i--) {
      const cut = Math.min(k.prod[i].fac, over);
      k.prod[i].fac -= cut; over -= cut;
    }
  }
  k.prod = k.prod.filter((p) => p.fac > 0);
}
export function addProd(S, k, eq) {
  k.prod.push({ eq, fac: 1, eff: 0.1 });
  setProd(S, k, k.prod.length - 1, null, 1);
}

export function startResearch(S, k, id) {
  const t = TECHS.find((x) => x.id === id);
  if (!t) return '无此科技';
  if (k.research.done.includes(id)) return '已完成';
  if (k.research.cur.some((r) => r.id === id)) return '研究中';
  if (k.research.cur.length >= k.research.slots) return '研究槽已满';
  if (!t.req.every((r) => k.research.done.includes(r))) return '前置未完成';
  if ((t.excl || []).some((e) => k.research.done.includes(e))) return '与已选分支互斥';
  if (t.year > S.date.y + 2) return `需 ${t.year} 年（有前置惩罚）`;
  k.research.cur.push({ id, prog: 0 });
  return null;
}

export function setFocus(S, k, id) {
  const f = FOCUS.find((x) => x.id === id);
  if (!f) return '无此焦点';
  if (k.focus.done.includes(id)) return '已完成';
  if (!f.req.every((r) => k.focus.done.includes(r))) return '前置未完成';
  if (k.focus.cur === id) return null;
  k.focus.cur = id; k.focus.prog = 0;
  return null;
}

export function addAdvisor(S, k, id) {
  const a = ADVISORS.find((x) => x.id === id);
  if (!a) return '无';
  if ((k.advisors || []).includes(id)) return '已聘用';
  if (k.pp < a.cost) return `政治点数不足（需 ${a.cost}）`;
  k.pp -= a.cost;
  k.advisors = k.advisors || [];
  k.advisors.push(id);
  recomputeMods(k); refreshTemplates(S, k);
  return null;
}

export function buildDiv(S, k, tplId) {
  const st = S.tpl[`${k.tag}:${tplId}`];
  if (!st) return '无此模板';
  for (const [e, q] of Object.entries(st.eq)) {
    if ((k.stock[e] || 0) < q) return `${EQUIP[e].name}不足（需 ${Math.round(q)}）`;
  }
  if (k.manpower < st.mp) return `人力不足（需 ${st.mp}）`;
  for (const [e, q] of Object.entries(st.eq)) k.stock[e] -= q;
  k.manpower -= st.mp;
  spawnDiv(S, k, tplId, k.tag, 1);
  return null;
}

export function newTemplate(S, k, name, bat, sup) {
  const id = 't' + Date.now().toString(36).slice(-4);
  k.templates.push({ id, name, bat: { ...bat }, sup: [...(sup || [])] });
  refreshTemplates(S, k);
  return id;
}

export function saveTemplate(S, k, tplId, bat, sup) {
  const t = k.templates.find((x) => x.id === tplId);
  if (!t) return '无';
  t.bat = { ...bat }; t.sup = [...(sup || [])];
  refreshTemplates(S, k);
  return null;
}

export function delTemplate(S, k, tplId) {
  if (k.divs.some((id) => S.divs[id] && S.divs[id].tpl === tplId)) return '仍有部队使用该模板';
  k.templates = k.templates.filter((t) => t.id !== tplId);
  return null;
}

// ---------------- 存档 ----------------
export function serialize(S) {
  const c = { ...S, tpl: {} };
  return JSON.stringify(c);
}
export function deserialize(json) {
  const S = JSON.parse(json);
  S.tpl = {};
  for (const tag in S.country) refreshTemplates(S, S.country[tag]);
  return S;
}
