// rules.js — 师属性计算、战斗解算
import { BAT, SUPPORT, TERRAIN, EQUIP } from './data.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 由营组成计算师属性；mods 为国家修正
export function divStats(tpl, mods = {}) {
  const eq = {};
  let w = 0, orgSum = 0, hp = 0, sa = 0, ha = 0, def = 0, brk = 0, armSum = 0, pierceSum = 0, mp = 0, spd = 99, n = 0;

  for (const [k, cnt] of Object.entries(tpl.bat || {})) {
    const b = BAT[k];
    if (!b || !cnt) continue;
    const m = (mods.equip && mods.equip[k]) || {};
    const f = (key) => 1 + (m[key] || 0);
    n += cnt;
    w += b.w * cnt;
    orgSum += b.org * cnt;
    hp += b.hp * cnt;
    sa += b.sa * f('sa') * cnt;
    ha += b.ha * f('ha') * cnt;
    def += b.def * f('def') * cnt;
    brk += b.brk * cnt;
    armSum += b.arm * cnt;
    pierceSum += b.pierce * f('pierce') * cnt;
    mp += b.mp * cnt;
    spd = Math.min(spd, b.spd);
    for (const [e, q] of Object.entries(b.eq)) eq[e] = (eq[e] || 0) + q * cnt;
  }

  // 支援连
  for (const sid of tpl.sup || []) {
    const s = SUPPORT[sid];
    if (!s) continue;
    mp += s.mp;
    for (const [e, q] of Object.entries(s.eq)) eq[e] = (eq[e] || 0) + q;
    if (s.mod.sa) sa *= 1 + s.mod.sa;
    if (s.mod.speed) spd *= 1 + s.mod.speed;
  }

  const org = n ? orgSum / n : 0;
  return {
    w: Math.round(w * 10) / 10,
    org: Math.round(org + (mods.org || 0)),
    hp: Math.round(hp),
    sa: Math.round(sa * 10) / 10,
    ha: Math.round(ha * 10) / 10,
    def: Math.round(def * 10) / 10,
    brk: Math.round(brk * 10) / 10,
    arm: n ? Math.round((armSum / n) * 10) / 10 : 0,
    pierce: n ? Math.round((pierceSum / n) * 10) / 10 : 0,
    spd: spd === 99 ? 4 : spd,
    eq, mp: Math.round(mp),
    n,
  };
}

// 每日战斗解算。返回 'atk' | 'def' | null
export function resolveBattle(b, S) {
  const prov = S.prov[b.prov];
  const terr = TERRAIN[prov.terrain] || TERRAIN.plains;

  const atkDivs = b.atk.map((id) => S.divs[id]).filter((d) => d && d.org > 0);
  const defDivs = b.def.map((id) => S.divs[id]).filter((d) => d && d.org > 0);

  if (!atkDivs.length) return 'def';
  if (!defDivs.length) return 'atk';

  // 战略正面宽度：按参战国家的总人口放大（人口越多，可展开的战线越宽）
  const popOf = (tag) => {
    const k = S.country[tag];
    if (!k) return 20;
    return (k.homeProvs || [tag]).reduce((s, id) => s + (S.prov[id] ? S.prov[id].pop : 0), 0);
  };
  const widthCap = Math.min(1400, terr.w + Math.max(popOf(b.atkTag), popOf(b.defTag)) * 6);
  const pick = (list) => {
    const out = []; let w = 0;
    const sorted = [...list].sort((x, y) => (y.org / Math.max(1, y.maxOrg)) - (x.org / Math.max(1, x.maxOrg)));
    for (const d of sorted) {
      const st = S.tpl[`${d.owner}:${d.tpl}`];
      if (!st) continue;
      if (w + st.w > widthCap && out.length) continue;
      out.push(d); w += st.w;
    }
    return out;
  };
  const A = pick(atkDivs), D = pick(defDivs);

  let aSA = 0, aDEF = 0, aARM = 0, aPIERCE = 0, aBRK = 0;
  for (const d of A) {
    const st = S.tpl[`${d.owner}:${d.tpl}`];
    const ef = 0.72 + 0.28 * (d.org / Math.max(1, d.maxOrg));
    aSA += st.sa * ef; aDEF += st.def * ef;
    aARM += st.arm; aPIERCE += st.pierce; aBRK += st.brk * ef;
  }
  let dSA = 0, dDEF = 0, dARM = 0, dPIERCE = 0;
  for (const d of D) {
    const st = S.tpl[`${d.owner}:${d.tpl}`];
    const ef = 0.72 + 0.28 * (d.org / Math.max(1, d.maxOrg));
    dSA += st.sa * ef; dDEF += st.def * ef;
    dARM += st.arm; dPIERCE += st.pierce;
  }
  const nA = Math.max(1, A.length), nD = Math.max(1, D.length);
  const avgArmA = aARM / nA, avgArmD = dARM / nD;
  const avgPierceA = aPIERCE / nA, avgPierceD = dPIERCE / nD;

  // 装甲优势
  let armA = 1, armD = 1;
  if (avgArmA > avgPierceD + 2) armA = 1.45;
  else if (avgArmA < avgPierceD - 2) armA = 0.7;
  if (avgArmD > avgPierceA + 2) armD = 1.45;
  else if (avgArmD < avgPierceA - 2) armD = 0.7;

  // 将领
  const genA = 1 + (b.genA || 0) * 0.03;
  const genD = 1 + (b.genD || 0) * 0.03;

  // 制空权
  const airA = 1 + (b.airA || 0);
  const airD = 1 + (b.airD || 0);

  // 突破降低对方防御
  const brkFactor = 1 + Math.min(0.35, (aBRK / Math.max(1, dDEF)) * 0.5);

  const K = 0.26;
  const dmgToD = aSA * K * terr.atk * armA * genA * airA * brkFactor / (1 + (dDEF * 0.0015) / terr.def);
  const dmgToA = dSA * K * terr.def * armD * genD * airD / (1 + (aDEF * 0.0015) / terr.atk);

  const spread = (list, total) => {
    // 均匀分摊到参战师
    const n = Math.max(1, list.length);
    list.forEach((d) => {
      const share = total / n;
      d.org = Math.max(0, d.org - share);
      d.hp = Math.max(0, d.hp - share * 0.5);
    });
  };
  spread(D, dmgToD);
  spread(A, dmgToA);

  // 经验
  for (const d of A) d.exp = Math.min(100, d.exp + 0.06);
  for (const d of D) d.exp = Math.min(100, d.exp + 0.05);

  b.days = (b.days || 0) + 1;
  b.lastDmg = { atk: Math.round(dmgToA * 10) / 10, def: Math.round(dmgToD * 10) / 10 };

  const aAlive = A.some((d) => d.org > 0);
  const dAlive = D.some((d) => d.org > 0);
  if (!dAlive) return 'atk';
  if (!aAlive) return 'def';
  return null;
}

// 战斗预测（用于 UI 显示）
export function battleForecast(b, S) {
  const prov = S.prov[b.prov];
  const terr = TERRAIN[prov.terrain] || TERRAIN.plains;
  const sum = (ids) => {
    let sa = 0, def = 0, org = 0, hp = 0, n = 0;
    for (const id of ids) {
      const d = S.divs[id];
      if (!d || d.org <= 0) continue;
      const st = S.tpl[`${d.owner}:${d.tpl}`];
      if (!st) continue;
      sa += st.sa; def += st.def; org += d.org; hp += d.hp; n++;
    }
    return { sa, def, org, hp, n };
  };
  const A = sum(b.atk), D = sum(b.def);
  const aPow = A.sa * terr.atk * (1 + Math.min(0.35, (A.sa / Math.max(1, D.def)) * 0.3));
  const dPow = D.sa * terr.def;
  return {
    atk: A, def: D,
    ratio: dPow > 0 ? aPow / dPow : 99,
    days: b.days || 0,
  };
}

export { clamp };
