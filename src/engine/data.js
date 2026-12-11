// data.js — 静态数据：装备、营、地形、科技、国策、法律
// 所有数值以「天」为时间单位，1 军工厂 = 4.5 IC/天

export const EQUIP = {
  inf:    { name: '步兵装备', short: '步兵', ic: 0.5,  stack: 100 },
  art:    { name: '火炮',     short: '火炮', ic: 4.0,  stack: 12 },
  sup:    { name: '支援装备', short: '支援', ic: 3.0,  stack: 12 },
  mot:    { name: '摩托化装备', short: '摩托', ic: 5.0, stack: 50 },
  larm:   { name: '轻型坦克', short: '轻坦', ic: 8.0,  stack: 20 },
  marm:   { name: '中型坦克', short: '中坦', ic: 14.0, stack: 20 },
  harm:   { name: '重型坦克', short: '重坦', ic: 24.0, stack: 20 },
  fighter:{ name: '战斗机',   short: '战斗', ic: 22.0, stack: 10 },
  cas:    { name: '近距支援机', short: 'CAS', ic: 20.0, stack: 10 },
  nav:    { name: '舰船',     short: '舰船', ic: 40.0, stack: 1 },
};

// 营：宽度 / 组织度 / 生命 / 软攻 / 硬攻 / 防御 / 突破 / 装甲 / 穿甲 / 速度 / 装备 / 人力
export const BAT = {
  inf:  { name: '步兵营',   w: 2, org: 60, hp: 25, sa: 6,  ha: 0.5, def: 22, brk: 3,  arm: 0,  pierce: 4,  spd: 4, eq: { inf: 100 }, mp: 1000, cat: 'inf' },
  art:  { name: '炮兵营',   w: 3, org: 10, hp: 15, sa: 25, ha: 2,   def: 10, brk: 6,  arm: 0,  pierce: 8,  spd: 3, eq: { art: 12, inf: 20 }, mp: 500, cat: 'art' },
  aa:   { name: '防空营',   w: 2, org: 20, hp: 15, sa: 3,  ha: 12,  def: 12, brk: 2,  arm: 0,  pierce: 12, spd: 3, eq: { art: 8, inf: 20 }, mp: 500, cat: 'art' },
  at:   { name: '反坦克营', w: 2, org: 20, hp: 15, sa: 4,  ha: 20,  def: 14, brk: 3,  arm: 0,  pierce: 30, spd: 3, eq: { art: 10, inf: 20 }, mp: 500, cat: 'art' },
  mot:  { name: '摩托化营', w: 2, org: 60, hp: 25, sa: 7,  ha: 0.5, def: 20, brk: 4,  arm: 0,  pierce: 4,  spd: 8, eq: { inf: 100, mot: 50 }, mp: 1000, cat: 'mot' },
  larm: { name: '轻坦营',   w: 2, org: 50, hp: 30, sa: 12, ha: 8,   def: 16, brk: 30, arm: 12, pierce: 18, spd: 8, eq: { larm: 20 }, mp: 500, cat: 'arm' },
  marm: { name: '中坦营',   w: 2, org: 45, hp: 35, sa: 18, ha: 16,  def: 20, brk: 45, arm: 40, pierce: 45, spd: 7, eq: { marm: 20 }, mp: 500, cat: 'arm' },
  harm: { name: '重坦营',   w: 2, org: 40, hp: 45, sa: 20, ha: 22,  def: 26, brk: 40, arm: 65, pierce: 60, spd: 5, eq: { harm: 20 }, mp: 500, cat: 'arm' },
};

export const SUPPORT = {
  eng: { name: '工兵连',   eq: { sup: 12 }, mp: 300, mod: { fort: 0.3, river: 0.5, entrench: 0.2 } },
  rec: { name: '侦察连',   eq: { sup: 12 }, mp: 300, mod: { speed: 0.1, tactic: 0.15 } },
  art: { name: '炮兵支援', eq: { sup: 12, art: 6 }, mp: 300, mod: { sa: 0.1 } },
  med: { name: '野战医院', eq: { sup: 12 }, mp: 300, mod: { recovery: 0.2 } },
  log: { name: '后勤连',   eq: { sup: 12, mot: 20 }, mp: 300, mod: { supply: 0.25 } },
};

export const TERRAIN = {
  plains:  { name: '平原',   w: 90, atk: 1.00, def: 1.00, spd: 1.0 },
  forest:  { name: '森林',   w: 84, atk: 0.85, def: 1.15, spd: 0.7 },
  hills:   { name: '丘陵',   w: 80, atk: 0.80, def: 1.20, spd: 0.65 },
  mountain:{ name: '山地',   w: 60, atk: 0.65, def: 1.45, spd: 0.45 },
  marsh:   { name: '沼泽',   w: 70, atk: 0.60, def: 1.20, spd: 0.40 },
  desert:  { name: '沙漠',   w: 90, atk: 1.00, def: 0.95, spd: 0.85 },
  urban:   { name: '城市',   w: 90, atk: 0.75, def: 1.40, spd: 0.8 },
  jungle:  { name: '丛林',   w: 72, atk: 0.65, def: 1.30, spd: 0.45 },
  arctic:  { name: '冻土',   w: 80, atk: 0.75, def: 1.15, spd: 0.5 },
};

// ---------------- 科技 ----------------
// cost 单位：研究天（1 研究槽 = 1 进度/天，乘研究速度）
export const TECHS = [
  // 步兵
  { id: 'inf1', name: '步兵武器 I',  line: 'inf', year: 1936, cost: 90,  req: [], eff: { equip: { inf: { sa: 0.08, def: 0.05 } } } },
  { id: 'inf2', name: '步兵武器 II', line: 'inf', year: 1939, cost: 120, req: ['inf1'], eff: { equip: { inf: { sa: 0.10, def: 0.06 } } } },
  { id: 'inf3', name: '步兵武器 III',line: 'inf', year: 1942, cost: 160, req: ['inf2'], eff: { equip: { inf: { sa: 0.12, def: 0.08 } } } },
  { id: 'sup1', name: '支援武器',    line: 'inf', year: 1937, cost: 100, req: ['inf1'], eff: { equip: { inf: { ha: 0.5, pierce: 3 } } } },
  { id: 'eng1', name: '工兵装备',    line: 'inf', year: 1938, cost: 110, req: [], eff: { support: { eng: 0.5 }, entrench: 0.2 } },

  // 火炮
  { id: 'art1', name: '火炮 I',   line: 'art', year: 1936, cost: 100, req: [], eff: { equip: { art: { sa: 0.10 } } } },
  { id: 'art2', name: '火炮 II',  line: 'art', year: 1939, cost: 140, req: ['art1'], eff: { equip: { art: { sa: 0.14, pierce: 4 } } } },
  { id: 'art3', name: '火炮 III', line: 'art', year: 1942, cost: 180, req: ['art2'], eff: { equip: { art: { sa: 0.16 } } } },
  { id: 'at1',  name: '反坦克炮',  line: 'art', year: 1938, cost: 120, req: ['art1'], eff: { equip: { art: { ha: 3, pierce: 12 } } } },

  // 装甲（互斥分支）
  { id: 'arm1', name: '轻型坦克', line: 'arm', year: 1936, cost: 110, req: [], eff: { equip: { larm: { sa: 0.1, arm: 3 } } } },
  { id: 'arm2', name: '中型坦克', line: 'arm', year: 1939, cost: 160, req: ['arm1'], eff: { equip: { marm: { sa: 0.1, arm: 5 } } } },
  { id: 'arm3', name: '重型坦克', line: 'arm', year: 1941, cost: 200, req: ['arm1'], excl: ['arm2'], eff: { equip: { harm: { sa: 0.1, arm: 8 } } } },
  { id: 'arm4', name: '改进中型', line: 'arm', year: 1943, cost: 220, req: ['arm2'], eff: { equip: { marm: { sa: 0.15, arm: 6, pierce: 8 } } } },

  // 工业
  { id: 'ind1', name: '机床 I',   line: 'ind', year: 1936, cost: 100, req: [], eff: { factoryOut: 0.10 } },
  { id: 'ind2', name: '机床 II',  line: 'ind', year: 1939, cost: 140, req: ['ind1'], eff: { factoryOut: 0.10 } },
  { id: 'ind3', name: '机床 III', line: 'ind', year: 1942, cost: 180, req: ['ind2'], eff: { factoryOut: 0.10 } },
  { id: 'con1', name: '建筑工法', line: 'ind', year: 1937, cost: 120, req: [], eff: { buildSpeed: 0.15 } },
  { id: 'con2', name: '预制构件', line: 'ind', year: 1940, cost: 160, req: ['con1'], eff: { buildSpeed: 0.15 } },
  { id: 'syn1', name: '合成燃料', line: 'ind', year: 1940, cost: 200, req: ['ind2'], eff: { synthOil: 0.15 } },

  // 电子
  { id: 'ele1', name: '无线电',   line: 'ele', year: 1936, cost: 90,  req: [], eff: { planning: 0.10, researchSpeed: 0.03 } },
  { id: 'ele2', name: '雷达',     line: 'ele', year: 1939, cost: 140, req: ['ele1'], eff: { airPower: 0.10, researchSpeed: 0.03 } },
  { id: 'ele3', name: '机械计算机', line: 'ele', year: 1942, cost: 180, req: ['ele2'], eff: { researchSpeed: 0.08 } },

  // 空军
  { id: 'air1', name: '战斗机 I', line: 'air', year: 1936, cost: 110, req: [], eff: { equip: { fighter: { sa: 0.1 } }, airPower: 0.05 } },
  { id: 'air2', name: '战斗机 II',line: 'air', year: 1940, cost: 160, req: ['air1'], eff: { equip: { fighter: { sa: 0.15 } }, airPower: 0.08 } },
  { id: 'cas1', name: '近距支援', line: 'air', year: 1938, cost: 130, req: ['air1'], eff: { equip: { cas: { sa: 0.15 } }, casBonus: 0.10 } },

  // 海军
  { id: 'nav1', name: '驱逐舰', line: 'nav', year: 1936, cost: 110, req: [], eff: { navalCap: 0.15 } },
  { id: 'nav2', name: '巡洋舰', line: 'nav', year: 1939, cost: 150, req: ['nav1'], eff: { navalCap: 0.2 } },
  { id: 'nav3', name: '潜艇战', line: 'nav', year: 1940, cost: 160, req: ['nav2'], eff: { convoyRaid: 0.25 } },
];

// ---------------- 国策 ----------------
export const FOCUS = [
  // 工业
  { id: 'f_ind1', name: '重整工业',   branch: 'ind', days: 70, req: [], eff: { civ: 2, note: '民用工厂 +2' } },
  { id: 'f_ind2', name: '军工扩张',   branch: 'ind', days: 70, req: ['f_ind1'], eff: { mil: 3, note: '军用工厂 +3' } },
  { id: 'f_ind3', name: '基础建设',   branch: 'ind', days: 70, req: ['f_ind1'], eff: { buildSpeed: 0.15, note: '建造速度 +15%' } },
  { id: 'f_ind4', name: '总体战经济', branch: 'ind', days: 90, req: ['f_ind2'], eff: { factoryOut: 0.10, stab: -5, note: '工厂产出 +10%，稳定 −5' } },
  // 军事
  { id: 'f_arm1', name: '陆军改革',   branch: 'arm', days: 70, req: [], eff: { org: 5, note: '全军组织度 +5' } },
  { id: 'f_arm2', name: '装甲学说',   branch: 'arm', days: 70, req: ['f_arm1'], eff: { brk: 0.15, note: '突破 +15%' } },
  { id: 'f_arm3', name: '步兵学说',   branch: 'arm', days: 70, req: ['f_arm1'], eff: { def: 0.15, note: '防御 +15%' } },
  { id: 'f_arm4', name: '动员令',     branch: 'arm', days: 60, req: ['f_arm1'], eff: { manpower: 0.05, ws: 5, note: '可征召人力 +5%，战争支持 +5' } },
  // 政治
  { id: 'f_pol1', name: '巩固政权',   branch: 'pol', days: 70, req: [], eff: { pp: 60, stab: 8, note: '政治点数 +60，稳定 +8' } },
  { id: 'f_pol2', name: '宣传机器',   branch: 'pol', days: 70, req: ['f_pol1'], eff: { ws: 10, stab: 4, note: '战争支持 +10，稳定 +4' } },
  { id: 'f_pol3', name: '清洗反对派', branch: 'pol', days: 70, req: ['f_pol2'], eff: { stab: 10, pp: 30, researchSpeed: -0.05, note: '稳定 +10，研究 −5%' } },
  // 外交
  { id: 'f_dip1', name: '扩军备战',   branch: 'dip', days: 60, req: [], eff: { ws: 8, justify: 0.25, note: '战争支持 +8，造宣称速度 +25%' } },
  { id: 'f_dip2', name: '边境施压',   branch: 'dip', days: 70, req: ['f_dip1'], eff: { justify: 0.25, pp: 40, note: '造宣称速度 +25%，政治点数 +40' } },
  { id: 'f_dip3', name: '要求领土',   branch: 'dip', days: 90, req: ['f_dip2'], eff: { claim: true, note: '获得一个邻国的战争目标（无需造宣称）' } },
];

// ---------------- 法律 ----------------
export const CONSCRIPTION = [
  { name: '志愿兵役', mp: 0.015, cost: 0,  stab: 5 },
  { name: '有限征兵', mp: 0.025, cost: 50, stab: 0 },
  { name: '义务兵役', mp: 0.05,  cost: 100, stab: -5 },
  { name: '大规模征兵', mp: 0.10, cost: 150, stab: -12 },
  { name: '全民动员', mp: 0.20, cost: 200, stab: -25 },
];

export const ECONOMY = [
  { name: '民用经济', civToMil: 0.0,  consumer: 0.35, build: 1.0, cost: 0 },
  { name: '早期动员', civToMil: 0.1,  consumer: 0.30, build: 1.0, cost: 75 },
  { name: '部分动员', civToMil: 0.2,  consumer: 0.25, build: 1.1, cost: 125 },
  { name: '战时经济', civToMil: 0.3,  consumer: 0.20, build: 1.2, cost: 175 },
  { name: '总体战',   civToMil: 0.4,  consumer: 0.15, build: 1.3, cost: 250 },
];

export const TRADE = [
  { name: '自由贸易', out: 1.0,  res: 1.0, cost: 0 },
  { name: '出口导向', out: 0.9,  res: 1.1, cost: 40 },
  { name: '进口替代', out: 0.8,  res: 0.9, cost: 80 },
  { name: '封闭经济', out: 0.7,  res: 0.7, cost: 120 },
];

export const ADVISORS = [
  { id: 'a_ind', name: '工业部长', cost: 150, eff: { factoryOut: 0.05 }, desc: '工厂产出 +5%' },
  { id: 'a_arm', name: '陆军参谋长', cost: 150, eff: { org: 5 }, desc: '组织度 +5' },
  { id: 'a_for', name: '外交大臣', cost: 100, eff: { justify: 0.25 }, desc: '造宣称速度 +25%' },
  { id: 'a_sci', name: '科学顾问', cost: 150, eff: { researchSpeed: 0.08 }, desc: '研究速度 +8%' },
  { id: 'a_pro', name: '宣传部长', cost: 100, eff: { ws: 8, stab: 4 }, desc: '战争支持 +8，稳定 +4' },
];

export const IDEOLOGY = {
  democratic: { name: '民主',   war: -0.3, mp: 1.0 },
  fascist:    { name: '法西斯', war: 0.3,  mp: 1.1 },
  communist:  { name: '共产',   war: 0.1,  mp: 1.15 },
  monarchy:   { name: '君主',   war: 0.0,  mp: 1.0 },
  neutral:    { name: '中立',   war: -0.5, mp: 0.9 },
};

// ---------------- 事件 ----------------
// cond(k, S) 判断是否可触发；apply(S, k) 执行效果并返回一句结果
export const EVENTS = [
  {
    id: 'strike', w: 12, cond: (k) => k.stab < 62 && k.civ > 8,
    title: '军工城市罢工',
    text: '三个最大的兵工厂同时停工。工人要求八小时工作制与面包配给，厂主说再闹下去这个月的炮管交不出来。',
    opts: [
      { label: '提高工资与配给', desc: '国库 −600，稳定 +6，工厂产出 −3%（12 周）', apply: (S, k) => { k.pp = Math.max(0, k.pp - 0); k.stab = Math.min(100, k.stab + 6); k.mods.factoryOut -= 0.03; return '你签了字。车间重新亮灯，报纸骂你向工会低头。'; } },
      { label: '派宪兵进驻', desc: '稳定 −6，军队忠诚 +4，产出不变', apply: (S, k) => { k.stab = Math.max(0, k.stab - 6); k.ws = Math.min(100, k.ws + 3); return '罢工被驱散。机器转了，仇恨留下了。'; } },
      { label: '拖到发薪日', desc: '无立即成本，20 天后 60% 概率复发', apply: (S, k) => { k.pending = k.pending || []; k.pending.push({ day: S.day + 20, ev: 'strike' }); return '你把代表们请出办公室，说下个月再谈。'; } },
    ],
  },
  {
    id: 'conscript', w: 10, cond: (k) => k.divs.length > 20 && k.laws.cons < 3,
    title: '征兵站被烧',
    text: '一个县的适龄青年烧了征兵站。县长的电报只有一行字：这里已经没有人愿意去了。',
    opts: [
      { label: '暂缓征召', desc: '人力 −3%，稳定 +5', apply: (S, k) => { k.manpower = Math.round(k.manpower * 0.97); k.stab = Math.min(100, k.stab + 5); return '名额退了回去。前线少了一个师。'; } },
      { label: '发放军属补贴', desc: '政治点数 −10，稳定 +3，战争支持 +4', apply: (S, k) => { k.pp = Math.max(0, k.pp - 10); k.stab = Math.min(100, k.stab + 3); k.ws = Math.min(100, k.ws + 4); return '钱发下去了。至少这个月没人再烧房子。'; } },
      { label: '强制征召', desc: '人力 +6%，稳定 −8', apply: (S, k) => { k.manpower = Math.round(k.manpower * 1.06); k.stab = Math.max(0, k.stab - 8); return '宪兵开进县城。名单上的人一个不少。'; } },
    ],
  },
  {
    id: 'arsenal', w: 9, cond: (k) => k.mil > 20,
    title: '军工寡头要价',
    text: '三家兵工厂联合要求重签定价合同，否则「设备检修」将无限期延长。',
    opts: [
      { label: '接受涨价', desc: '工厂产出 −5%（永久）', apply: (S, k) => { k.mods.factoryOut -= 0.05; return '合同签了。炮还是那些炮，只是更贵了。'; } },
      { label: '国有化', desc: '稳定 −5，产出 +6%，政治点数 −20', apply: (S, k) => { k.stab = Math.max(0, k.stab - 5); k.mods.factoryOut += 0.06; k.pp = Math.max(0, k.pp - 20); return '厂长被请出办公室。机器还在转。'; } },
      { label: '扶植新厂', desc: '60 天后军用工厂 +2', apply: (S, k) => { k.pending = k.pending || []; k.pending.push({ day: S.day + 60, mil: 2 }); return '你找了几个年轻人，给他们一块地和一笔贷款。'; } },
    ],
  },
  {
    id: 'harvest', w: 11, cond: () => true,
    title: '丰收',
    text: '今年雨水正好。粮仓堆不下，农民第一次没有把儿子藏进地窖。',
    opts: [
      { label: '充实储备', desc: '稳定 +4，人力 +2%', apply: (S, k) => { k.stab = Math.min(100, k.stab + 4); k.manpower = Math.round(k.manpower * 1.02); return '粮仓满了。这可能是未来几年最好的消息。'; } },
      { label: '出口换汇', desc: '政治点数 +30，稳定 +1', apply: (S, k) => { k.pp += 30; k.stab = Math.min(100, k.stab + 1); return '粮食换成了外汇。有人问，如果明年歉收呢。'; } },
    ],
  },
  {
    id: 'general', w: 8, cond: (k) => k.divs.length > 30,
    title: '将领的野心',
    text: '最有战功的那位将军，最近在阅兵式上站得比国家元首还直。参谋部开始有人称他「未来的领袖」。',
    opts: [
      { label: '晋升元帅', desc: '军队忠诚 +8，政变风险累积', apply: (S, k) => { k.ws = Math.min(100, k.ws + 4); k.ambition = (k.ambition || 0) + 1; return '你给了他元帅杖。他敬礼时，眼睛看着别处。'; } },
      { label: '调任边防守备', desc: '战争支持 −4，稳定 +3', apply: (S, k) => { k.ws = Math.max(0, k.ws - 4); k.stab = Math.min(100, k.stab + 3); return '他被派去「视察边防」，为期一年。'; } },
      { label: '清洗', desc: '军队战力 −8%（30 天），政变风险清零', apply: (S, k) => { k.ambition = 0; k.stab = Math.max(0, k.stab - 4); k.mods.org = Math.max(-15, (k.mods.org || 0) - 5); return '名单上有十一个人。第二天，军营里没人说话。'; } },
    ],
  },
  {
    id: 'oil', w: 6, cond: (k, S) => (k.homeProvs || []).some((id) => (S.prov[id]?.res.oil || 0) > 0.3),
    title: '新油田',
    text: '勘探队在荒原上打出了自喷井。泥浆喷了三十米高，工人们站在雨里笑。',
    opts: [
      { label: '全力开发', desc: '石油 +25%，政治点数 −15', apply: (S, k) => { for (const id of k.homeProvs) if (S.prov[id]) S.prov[id].res.oil *= 1.25; k.pp = Math.max(0, k.pp - 15); return '钻井设备连夜运了进去。'; } },
      { label: '引入外资', desc: '政治点数 +40，石油 +10%', apply: (S, k) => { k.pp += 40; for (const id of k.homeProvs) if (S.prov[id]) S.prov[id].res.oil *= 1.1; return '合同签了四十年。'; } },
    ],
  },
  {
    id: 'plague', w: 5, cond: (k, S) => k.stab < 48 || (k.homeProvs || []).some((id) => (S.prov[id]?.terrain === 'jungle' || S.prov[id]?.terrain === 'marsh')),
    title: '营地疫病',
    text: '营地开始死人。军医说是水的问题，但没人知道是哪一口井。',
    opts: [
      { label: '封锁营地', desc: '军队组织度 −5，稳定 −2', apply: (S, k) => { k.mods.org = Math.max(-20, (k.mods.org || 0) - 5); k.stab = Math.max(0, k.stab - 2); return '营地被围了起来。疫情没扩散，但也没人再愿意去前线。'; } },
      { label: '投入医疗', desc: '政治点数 −20，稳定 +2', apply: (S, k) => { k.pp = Math.max(0, k.pp - 20); k.stab = Math.min(100, k.stab + 2); return '药品和净水片运到了。死亡人数开始下降。'; } },
    ],
  },
  {
    id: 'border', w: 9, cond: (k, S) => S.wars.every((w) => w.done || (w.a !== k.tag && w.b !== k.tag)),
    title: '边境摩擦',
    text: '邻国的巡逻队越过了界碑。你的边防连长请示：要不要开枪。',
    opts: [
      { label: '克制', desc: '战争支持 −3，稳定 +3', apply: (S, k) => { k.ws = Math.max(0, k.ws - 3); k.stab = Math.min(100, k.stab + 3); return '连长把枪放下了。界碑还在原地。'; } },
      { label: '强硬回应', desc: '战争支持 +7，造宣称速度 +15%（永久）', apply: (S, k) => { k.ws = Math.min(100, k.ws + 7); k.mods.justify = (k.mods.justify || 0) + 0.15; return '枪响了。两边都说是对方先开的。'; } },
    ],
  },
  {
    id: 'student', w: 7, cond: (k) => k.stab < 66,
    title: '学生请愿',
    text: '大学停课了。学生们举着的牌子上写着：我们要面包，也要真话。',
    opts: [
      { label: '接见代表', desc: '稳定 +4，战争支持 −2', apply: (S, k) => { k.stab = Math.min(100, k.stab + 4); k.ws = Math.max(0, k.ws - 2); return '你在台阶上站了二十分钟，听完了每一条要求。'; } },
      { label: '关闭大学', desc: '稳定 −7，研究速度 −8%', apply: (S, k) => { k.stab = Math.max(0, k.stab - 7); k.mods.researchSpeed = (k.mods.researchSpeed || 0) - 0.08; return '校门上了锁。有人在墙上写了一行字，第二天被刷掉了。'; } },
    ],
  },
  {
    id: 'ally', w: 6, cond: (k, S) => S.wars.some((w) => !w.done && (w.a === k.tag || w.b === k.tag)),
    title: '盟友求援',
    text: '盟友的电报只有一句话：如果你们不来，我们撑不过这个冬天。',
    opts: [
      { label: '派出远征军', desc: '师 −3，战争支持 +6', apply: (S, k) => { if (k.divs.length > 5) { const id = k.divs.pop(); delete S.divs[id]; } k.ws = Math.min(100, k.ws + 6); return '两个师登船了。码头上没有人欢呼。'; } },
      { label: '只给物资', desc: '步兵装备 −3000，政治点数 +15', apply: (S, k) => { k.stock.inf = Math.max(0, k.stock.inf - 3000); k.pp += 15; return '船装满了弹药。你说这已经是极限。'; } },
      { label: '拒绝', desc: '战争支持 −5，稳定 −3', apply: (S, k) => { k.ws = Math.max(0, k.ws - 5); k.stab = Math.max(0, k.stab - 3); return '你把电报放在桌上，没有回。'; } },
    ],
  },
];
