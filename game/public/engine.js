// engine.js — 纯逻辑，无 DOM 依赖，可在浏览器与 Worker 中共用
// 1936：厄瑞西亚 · 单人原型 v0.1

export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const GOVS = {
  republic: {
    name: '议会共和',
    slots: { parliament: 0.40, public: 0.30, army: 0.15, capital: 0.15 },
    labels: { parliament: '议会', public: '公众', army: '军队', capital: '资本/工会' },
    init: { parliament: 55, public: 55, army: 55, capital: 50 },
    conscript: 0.80,
    desc: '法案需议会通过，战争动员慢，但换政府不伤国本。',
  },
  monarchy: {
    name: '绝对君主制',
    slots: { crown: 0.35, court: 0.30, army: 0.20, people: 0.15 },
    labels: { crown: '王室威望', court: '宫廷派系', army: '军队', people: '民众' },
    init: { crown: 60, court: 55, army: 55, people: 50 },
    conscript: 1.00,
    desc: '没有议会。威望不可逆，跌破 20 就可能被废立。',
  },
  oneparty: {
    name: '一党制',
    slots: { party: 0.45, leader: 0.25, army: 0.20, people: 0.10 },
    labels: { party: '党机器', leader: '领袖', army: '军队', people: '民众' },
    init: { party: 60, leader: 60, army: 55, people: 50 },
    conscript: 1.15,
    desc: '动员极快，但领袖威望随在位时间衰减，需要胜利续命。',
  },
  junta: {
    name: '军政府',
    slots: { army: 0.50, tech: 0.25, people: 0.15, foreign: 0.10 },
    labels: { army: '军队', tech: '技术官僚', people: '民众', foreign: '外国赞助' },
    init: { army: 65, tech: 50, people: 45, foreign: 40 },
    conscript: 1.30,
    desc: '军费不可削减，经济长期低迷，但战争动员最快。',
  },
};

export const POLICIES = {
  assimilate: { name: '同化', stab: -8, efi: -0.15, note: '20 年后视为单一民族，但抵抗 +2/年' },
  federal: { name: '联邦', stab: 0, efi: 0, conscript: -0.12, note: '永久征兵 −12%，行政效率 −10%' },
  autonomy: { name: '自治', stab: 5, efi: 0, risk: 0.08, note: '每败一仗分离风险 +8' },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (v) => Math.round(v * 10) / 10;

export function computeEfi(picks) {
  const total = picks.reduce((s, p) => s + p.pop, 0) || 1;
  let h = 0;
  for (const p of picks) { const s = p.pop / total; h += s * s; }
  return clamp(1 - h, 0, 1);
}

export function newGame(world, picks, opts) {
  const seed = opts.seed || (Date.now() % 2147483647);
  const area = picks.reduce((s, p) => s + p.area, 0);
  const pop = picks.reduce((s, p) => s + p.pop, 0);
  const ind = picks.reduce((s, p) => s + p.ind, 0);
  const oil = picks.reduce((s, p) => s + p.oil, 0);
  const steel = picks.reduce((s, p) => s + p.steel, 0);
  const water = picks.length ? picks.reduce((s, p) => s + p.water, 0) / picks.length : 2;
  const efi = computeEfi(picks);
  const gov = GOVS[opts.gov];
  const pol = POLICIES[opts.policy];

  const slots = {};
  for (const k of Object.keys(gov.slots)) slots[k] = gov.init[k];
  if (opts.gov === 'monarchy') slots.crown += 0;

  const civ = Math.max(2, Math.round(ind * 1.9));
  const mil = Math.max(1, Math.round(ind * 0.95));
  const divisions = Math.max(2, Math.round(ind * 1.6 + pop * 0.08));

  const s = {
    v: 1, seed, turn: 1, year: 1938, week: 1,
    nation: {
      name: opts.name || '无名之国',
      gov: opts.gov, policy: opts.policy,
      color: opts.color || '#b03a2e',
      provinces: picks.map((p) => p.id),
      area: Math.round(area), pop: r1(pop), ind: r1(ind),
      oil: r1(oil), steel: r1(steel), water: r1(water),
      efi: r1(efi),
    },
    eco: {
      civ, mil,
      treasury: Math.round(pop * 70),
      manpower: Math.round(pop * 1000 * 0.12 * 0.5),
      steelPool: r1(steel * 12), oilPool: r1(oil * 12),
      food: r1(pop * 1.2), equip: Math.round(divisions * 1100 * 0.8),
      build: 0, buildTarget: 0,
      alloc: { consumer: 0.2, build: 0.4, mil: 0.4 },
    },
    pol: {
      stab: clamp(58 + (pol.stab || 0), 5, 100),
      ws: 45, legit: 0, slots,
      efiPenalty: efi > 0.7 ? 18 : efi > 0.5 ? 12 : efi > 0.3 ? 5 : 0,
    },
    army: { divisions, org: 60, morale: 65 },
    wars: [],
    log: [],
    flags: { annexed: [], events: 0 },
  };
  s.pol.legit = legitimacy(s);
  pushLog(s, `【${s.nation.name}】宣告成立。领土 ${fmtNum(s.nation.area)} km²，人口 ${r1(pop)} 百万，工业指数 ${r1(ind)}。`, 'good');
  if (efi > 0.5) pushLog(s, `民族碎片化指数 ${r1(efi)}：多个民族并存，分离主义风险显著上升。`, 'bad');
  return s;
}

export function legitimacy(s) {
  const gov = GOVS[s.nation.gov];
  let v = 0;
  for (const k in gov.slots) v += gov.slots[k] * (s.pol.slots[k] ?? 50);
  return Math.round(v - s.pol.efiPenalty * 0.5);
}

export function pushLog(s, text, kind = 'info') {
  s.log.unshift({ turn: s.turn, text, kind });
  if (s.log.length > 120) s.log.pop();
}

export function pi(s) {
  return Math.round(s.army.divisions * 12 + s.nation.ind * 2 + s.army.morale * 0.2);
}

export function enemyPi(world, id) {
  const c = world[id];
  if (!c) return 50;
  return Math.round(c.ind * 2 + c.pop * 0.45 + (c.area / 100000) * 8);
}

// ---------------- 回合结算 ----------------
export function tick(s, world) {
  const R = rng(s.seed + s.turn * 7919);
  s.turn += 1;
  s.week += 1;
  if (s.week > 52) { s.week = 1; s.year += 1; }
  const eco = s.eco, pol = s.pol, nat = s.nation;

  // 1. 人口
  nat.pop = r1(nat.pop * (1 + 0.0016));

  // 2. 工业产出
  const stabFactor = 0.5 + 0.5 * pol.stab / 100;
  const cp = eco.civ * 5 * stabFactor;
  const need = nat.pop * 0.55;
  let consumerGap = 0;
  if (cp < need) { consumerGap = (need - cp) / need; pol.stab = clamp(pol.stab - consumerGap * 3, 0, 100); }
  const surplus = Math.max(0, cp - need);
  const buildPts = surplus * (eco.alloc.build / Math.max(0.01, eco.alloc.build + eco.alloc.mil));
  const milPts = surplus * (eco.alloc.mil / Math.max(0.01, eco.alloc.build + eco.alloc.mil));

  // 3. 建厂
  if (eco.buildTarget > eco.build) {
    eco.build += buildPts;
    if (eco.build >= 6000) { eco.civ += 1; eco.build -= 6000; eco.buildTarget -= 1; pushLog(s, '一座新的民用工厂投产。', 'good'); }
  } else { eco.build = Math.min(eco.build, 6000); }

  // 4. 军工
  const steelSat = clamp(eco.steelPool / Math.max(1, nat.steel * 12 * 1.2), 0.2, 1);
  const ep = milPts * 4.5 * (0.6 + 0.4 * steelSat);
  eco.equip += Math.round(ep);
  eco.steelPool = r1(Math.max(0, eco.steelPool + nat.steel * 1.0 - eco.mil * 0.35));
  eco.oilPool = r1(Math.max(0, eco.oilPool + nat.oil * 1.0 - s.army.divisions * 0.06));

  // 5. 财政
  const income = (nat.pop * 0.9 + nat.ind * 14 + 15) * (0.7 + 0.3 * pol.stab / 100);
  const upkeep = s.army.divisions * 2.5 + eco.civ * 0.3 + eco.mil * 0.5 + nat.pop * 0.5;
  eco.treasury = Math.round(eco.treasury + income - upkeep);
  if (eco.treasury < 0) { pol.stab = clamp(pol.stab - 1.5, 0, 100); pushLog(s, '国库见底，公务员欠薪，稳定度下降。', 'bad'); eco.treasury = 0; }

  // 6. 人力
  eco.manpower = Math.round(eco.manpower + nat.pop * 1000 * 0.0012);

  // 7. 支持度漂移
  driftSupport(s, R);

  // 8. 战争
  resolveWars(s, world, R);

  // 9. 事件
  const ev = rollEvent(s, R);
  return ev;
}

function driftSupport(s, R) {
  const pol = s.pol, nat = s.nation, gov = GOVS[nat.gov];

  // 稳定度：向合法性回归，战争与民族问题持续施压
  let dStab = (pol.legit - pol.stab) * 0.10;
  if (s.wars.length) dStab -= 0.35;
  if (nat.efi > 0.5) dStab -= 0.25;
  pol.stab = clamp(pol.stab + dStab + (R() - 0.5) * 0.8, 0, 100);

  // 战争支持：和平回归 50，战时缓慢消耗
  const dWs = s.wars.length ? -0.45 : (50 - pol.ws) * 0.05;
  pol.ws = clamp(pol.ws + dWs + (R() - 0.5) * 0.9, 0, 100);

  // 各槽位缓慢向 50 回归，避免极端值锁死
  const pull = (k, rate) => { pol.slots[k] = clamp(pol.slots[k] + (50 - pol.slots[k]) * rate + (R() - 0.5) * 0.9, 0, 100); };

  const pubKey = gov.slots.public ? 'public' : 'people';
  pull(pubKey, 0.04);
  pull('army', 0.03);

  if (nat.gov === 'monarchy') {
    pol.slots.crown = clamp(pol.slots.crown + 0.12 - (s.wars.length ? 0.3 : 0) + (R() - 0.5) * 0.7, 0, 100);
    pull('court', 0.05);
  } else if (nat.gov === 'republic') {
    pull('parliament', 0.04);
    pull('capital', 0.05);
  } else if (nat.gov === 'oneparty') {
    pol.slots.party = clamp(pol.slots.party + (50 - pol.slots.party) * 0.04 + (R() - 0.5) * 0.8, 0, 100);
    pol.slots.leader = clamp(pol.slots.leader - 0.10 + (R() - 0.5) * 0.7, 0, 100);
  } else {
    pull('tech', 0.03);
    pull('foreign', 0.04);
  }

  pol.legit = legitimacy(s);
}

function resolveWars(s, world, R) {
  if (!s.wars.length) return;
  for (const w of s.wars) {
    const my = pi(s), en = w.enemyPow;
    const ratio = my / Math.max(20, en);
    const push = (ratio - 1) * 9 + (R() - 0.5) * 4;
    w.front = clamp(w.front + push, 0, 100);
    w.weeks += 1;

    const loss = Math.round(s.army.divisions * 0.012 * (en / Math.max(20, my)));
    s.army.divisions = Math.max(1, s.army.divisions - loss);
    s.eco.manpower = Math.max(0, s.eco.manpower - loss * 9);
    s.pol.ws = clamp(s.pol.ws - 0.6, 0, 100);

    if (w.front >= 100) {
      // 吞并
      const c = world[w.enemy];
      if (c) {
        s.nation.provinces.push(w.enemy);
        s.nation.area += c.area;
        s.nation.pop = r1(s.nation.pop + c.pop * 0.9);
        s.nation.ind = r1(s.nation.ind + c.ind * 0.35);
        s.nation.steel = r1(s.nation.steel + c.steel * 0.35);
        s.nation.oil = r1(s.nation.oil + c.oil * 0.35);
        s.eco.civ += Math.round(c.ind * 1.9 * 0.35);
        s.eco.mil += Math.round(c.ind * 0.95 * 0.35);
        s.flags.annexed.push(w.enemy);
      }
      pushLog(s, `【${w.enemy}】全境陷落，已被吞并。占领区产能按 35% 计入。`, 'good');
      s.pol.ws = clamp(s.pol.ws + 8, 0, 100);
      w.done = true;
    } else if (w.front <= 0) {
      pushLog(s, `对【${w.enemy}】的战争失败，被迫停战。`, 'bad');
      s.pol.ws = clamp(s.pol.ws - 15, 0, 100);
      s.pol.stab = clamp(s.pol.stab - 8, 0, 100);
      w.done = true;
    }
  }
  s.wars = s.wars.filter((w) => !w.done);
}

// ---------------- 事件 ----------------
const EVENTS = [
  {
    id: 'strike', w: 12, cond: (s) => s.pol.stab < 60 && s.eco.civ > 10,
    title: '工厂罢工',
    text: '军工城市的工人要求提高配给。厂主说再闹下去，这个月的炮管就交不出来。',
    opts: [
      { label: '提高工资', desc: '国库 −800，稳定 +4，资本派系 −4', apply: (s) => { s.eco.treasury = Math.max(0, s.eco.treasury - 800); s.pol.stab = clamp(s.pol.stab + 4, 0, 100); s.pol.slots.capital && (s.pol.slots.capital -= 4); return '你签了字。工人们回到车间，报纸骂你软弱。'; } },
      { label: '派兵镇压', desc: '稳定 −5，军队 +3，军工 +5%（4 周）', apply: (s) => { s.pol.stab = clamp(s.pol.stab - 5, 0, 100); s.pol.slots.army = clamp(s.pol.slots.army + 3, 0, 100); s.eco.mil += Math.max(1, Math.round(s.eco.mil * 0.05)); return '罢工被驱散。车间恢复了，仇恨也留下了。'; } },
      { label: '拖延', desc: '无立即成本，8 周后 60% 复发', apply: (s) => { s.flags.strikeDelay = s.turn + 8; return '你什么也没做。代表们在门口等了三个小时。'; } },
    ],
  },
  {
    id: 'conscript', w: 10, cond: (s) => s.army.divisions > 20,
    title: '征兵暴动',
    text: '一个县的适龄青年烧了征兵站。县长电报只有一行字：这里已经没有人愿意去了。',
    opts: [
      { label: '减少征召', desc: '人力 −5%，稳定 +5', apply: (s) => { s.eco.manpower = Math.round(s.eco.manpower * 0.95); s.pol.stab = clamp(s.pol.stab + 5, 0, 100); return '你把名额退了回去。前线少了一个师。'; } },
      { label: '军属补贴', desc: '国库 −1200，稳定 +2，战争支持 +3', apply: (s) => { s.eco.treasury = Math.max(0, s.eco.treasury - 1200); s.pol.stab = clamp(s.pol.stab + 2, 0, 100); s.pol.ws = clamp(s.pol.ws + 3, 0, 100); return '钱发下去了。至少这个月不会有人再烧房子。'; } },
      { label: '强制征召', desc: '人力 +8%，稳定 −7', apply: (s) => { s.eco.manpower = Math.round(s.eco.manpower * 1.08); s.pol.stab = clamp(s.pol.stab - 7, 0, 100); return '宪兵开进了县城。名单上的人一个不少。'; } },
    ],
  },
  {
    id: 'oligarch', w: 9, cond: (s) => s.eco.mil > 30,
    title: '军工寡头要价',
    text: '最大的三家兵工厂要求政府接受新的定价，否则"设备检修"将无限期延长。',
    opts: [
      { label: '接受涨价', desc: '装备产出 −8%（永久）', apply: (s) => { s.eco.mil = Math.max(1, Math.round(s.eco.mil * 0.92)); return '你签了合同。炮还是那些炮，只是更贵了。'; } },
      { label: '国有化', desc: '稳定 −4，装备 +10%，资本派系 −10', apply: (s) => { s.pol.stab = clamp(s.pol.stab - 4, 0, 100); s.eco.mil = Math.round(s.eco.mil * 1.1); s.pol.slots.capital && (s.pol.slots.capital -= 10); return '厂长被请出了办公室。机器还在转。'; } },
      { label: '扶持竞争者', desc: '12 周后装备 +12%', apply: (s) => { s.flags.newArsenal = s.turn + 12; return '你找了几个年轻人，给他们一块地和一笔贷款。'; } },
    ],
  },
  {
    id: 'harvest', w: 11, cond: () => true,
    title: '丰收',
    text: '今年雨水正好。粮仓堆不下，农民第一次没有把儿子藏进地窖。',
    opts: [
      { label: '充实储备', desc: '粮食 +15%，稳定 +3', apply: (s) => { s.eco.food = r1(s.eco.food * 1.15); s.pol.stab = clamp(s.pol.stab + 3, 0, 100); return '粮仓满了。这可能是未来几年最好的消息。'; } },
      { label: '出口换汇', desc: '国库 +1500，稳定 +1', apply: (s) => { s.eco.treasury += 1500; s.pol.stab = clamp(s.pol.stab + 1, 0, 100); return '粮食换成了外汇。有人问，如果明年歉收呢。'; } },
    ],
  },
  {
    id: 'oil', w: 6, cond: (s) => s.nation.oil > 0.2,
    title: '新油田',
    text: '勘探队在荒原上打出了自喷井。泥浆喷了三十米高，工人们站在雨里笑。',
    opts: [
      { label: '全力开发', desc: '石油 +25%，国库 −1000', apply: (s) => { s.nation.oil = r1(s.nation.oil * 1.25); s.eco.treasury = Math.max(0, s.eco.treasury - 1000); return '钻井设备连夜运了进去。'; } },
      { label: '卖给外资', desc: '国库 +2500，石油 +10%', apply: (s) => { s.eco.treasury += 2500; s.nation.oil = r1(s.nation.oil * 1.1); return '合同签了四十年。'; } },
    ],
  },
  {
    id: 'general', w: 8, cond: (s) => s.army.divisions > 30,
    title: '将领的野心',
    text: '最有战功的那位将军，最近在阅兵式上站得比国王还直。',
    opts: [
      { label: '晋升', desc: '军队 +8，政变风险累积', apply: (s) => { s.pol.slots.army = clamp(s.pol.slots.army + 8, 0, 100); s.flags.ambition = (s.flags.ambition || 0) + 1; return '你给了他元帅杖。他敬礼的时候，眼睛看着别处。'; } },
      { label: '调任闲职', desc: '军队 −6，稳定 +2', apply: (s) => { s.pol.slots.army = clamp(s.pol.slots.army - 6, 0, 100); s.pol.stab = clamp(s.pol.stab + 2, 0, 100); return '他被派去"视察边防"，为期一年。'; } },
      { label: '清洗', desc: '军队 −12，政变风险 −40%，稳定 −4', apply: (s) => { s.pol.slots.army = clamp(s.pol.slots.army - 12, 0, 100); s.flags.ambition = 0; s.pol.stab = clamp(s.pol.stab - 4, 0, 100); return '名单上有十一个人。第二天，军营里没人说话。'; } },
    ],
  },
  {
    id: 'plague', w: 5, cond: (s) => s.nation.water < 1.6 || s.pol.stab < 45,
    title: '疫病',
    text: '营地开始死人。军医说是水的问题，但没人知道是哪一口井。',
    opts: [
      { label: '封锁营地', desc: '军队 −5%，稳定 −2', apply: (s) => { s.army.divisions = Math.max(1, Math.round(s.army.divisions * 0.95)); s.pol.stab = clamp(s.pol.stab - 2, 0, 100); return '营地被围了起来。疫情没有扩散，但也没人再愿意去前线。'; } },
      { label: '投入医疗', desc: '国库 −900，稳定 +2', apply: (s) => { s.eco.treasury = Math.max(0, s.eco.treasury - 900); s.pol.stab = clamp(s.pol.stab + 2, 0, 100); return '药品和净水片运到了。死亡人数开始下降。'; } },
    ],
  },
  {
    id: 'border', w: 9, cond: (s) => s.wars.length === 0 && s.turn > 6,
    title: '边境摩擦',
    text: '邻国的巡逻队越过了界碑。你的边防连长请示：要不要开枪。',
    opts: [
      { label: '克制', desc: '战争支持 −3，稳定 +2', apply: (s) => { s.pol.ws = clamp(s.pol.ws - 3, 0, 100); s.pol.stab = clamp(s.pol.stab + 2, 0, 100); return '连长把枪放下了。界碑还在原地。'; } },
      { label: '强硬回应', desc: '战争支持 +6，关系恶化', apply: (s) => { s.pol.ws = clamp(s.pol.ws + 6, 0, 100); s.flags.tension = (s.flags.tension || 0) + 1; return '枪响了。两边都说是对方先开的。'; } },
    ],
  },
  {
    id: 'student', w: 7, cond: (s) => s.pol.stab < 65,
    title: '学生请愿',
    text: '大学停课了。学生们举着的牌子上写着：我们要面包，也要真话。',
    opts: [
      { label: '接见代表', desc: '稳定 +3，战争支持 −2', apply: (s) => { s.pol.stab = clamp(s.pol.stab + 3, 0, 100); s.pol.ws = clamp(s.pol.ws - 2, 0, 100); return '你在台阶上站了二十分钟，听完了他们的每一条要求。'; } },
      { label: '关闭大学', desc: '稳定 −6，研究 −10%', apply: (s) => { s.pol.stab = clamp(s.pol.stab - 6, 0, 100); s.eco.civ = Math.max(1, Math.round(s.eco.civ * 0.98)); return '校门上了锁。有人在墙上写了一行字，第二天被刷掉了。'; } },
    ],
  },
  {
    id: 'ally', w: 6, cond: (s) => s.wars.length > 0,
    title: '盟友求援',
    text: '盟友的电报只有一句话：如果你们不来，我们撑不过这个冬天。',
    opts: [
      { label: '派出远征军', desc: '军队 −8%，战争支持 +5', apply: (s) => { s.army.divisions = Math.max(1, Math.round(s.army.divisions * 0.92)); s.pol.ws = clamp(s.pol.ws + 5, 0, 100); return '两个师登船了。码头上没有人欢呼。'; } },
      { label: '只给物资', desc: '国库 −1500，装备 −8%', apply: (s) => { s.eco.treasury = Math.max(0, s.eco.treasury - 1500); s.eco.equip = Math.round(s.eco.equip * 0.92); return '船装满了弹药。你说这已经是极限。'; } },
      { label: '拒绝', desc: '战争支持 −4，外交孤立', apply: (s) => { s.pol.ws = clamp(s.pol.ws - 4, 0, 100); return '你把电报放在桌上，没有回。'; } },
    ],
  },
];

export function rollEvent(s, R) {
  if (s.turn < 3) return null;
  if (R() > 0.62) return null;
  const last = s.flags.lastEv || {};
  const pool = EVENTS.filter((e) => e.cond(s) && !(last.id === e.id && s.turn - last.turn < 7));
  const total = pool.reduce((a, e) => a + e.w, 0);
  let x = R() * total;
  for (const e of pool) { x -= e.w; if (x <= 0) { s.flags.lastEv = { id: e.id, turn: s.turn }; return e; } }
  const first = pool[0] || null;
  if (first) s.flags.lastEv = { id: first.id, turn: s.turn };
  return first;
}

export function applyOption(s, ev, idx) {
  const res = ev.opts[idx].apply(s);
  s.flags.events = (s.flags.events || 0) + 1;
  pushLog(s, `${ev.title}：${ev.opts[idx].label}。${res}`, 'info');
  return res;
}

export function declareWar(s, world, id) {
  if (s.wars.some((w) => w.enemy === id)) return false;
  const c = world[id];
  if (!c) return false;
  s.wars.push({ enemy: id, front: 50, weeks: 0, enemyPow: enemyPi(world, id) });
  pushLog(s, `对【${id}】宣战。敌军战力指数约 ${enemyPi(world, id)}。`, 'bad');
  s.pol.ws = clamp(s.pol.ws + 4, 0, 100);
  return true;
}

export function conscript(s, n = 2) {
  const needMan = n * 10;
  const needEq = n * 1100;
  if (s.eco.manpower < needMan) return '人力不足';
  if (s.eco.equip < needEq) return '装备不足';
  s.eco.manpower -= needMan;
  s.eco.equip -= needEq;
  s.army.divisions += n;
  pushLog(s, `新编 ${n} 个师。`, 'info');
  return null;
}

export function factoryCost(s, type) {
  return type === 'civ' ? 1500 + s.eco.civ * 30 : 2200 + s.eco.mil * 40;
}

export function buildFactory(s, type) {
  const cost = factoryCost(s, type);
  if (s.eco.treasury < cost) return `国库不足（需 ${cost}）`;
  if (type === 'civ') {
    s.eco.treasury -= cost;
    s.eco.buildTarget += 1;
    pushLog(s, '民用工厂开工，预计 12–20 周投产。', 'info');
    return null;
  }
  s.eco.treasury -= cost;
  s.eco.mil += 1;
  pushLog(s, '一座军用工厂投产。', 'good');
  return null;
}

export function fmtNum(n) {
  if (n >= 10000) return (n / 10000).toFixed(1) + ' 万';
  return Math.round(n).toLocaleString('zh-CN');
}
