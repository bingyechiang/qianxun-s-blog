// ui.js — 各标签页面板
import {
  EQUIP, BAT, SUPPORT, TECHS, FOCUS, CONSCRIPTION, ECONOMY, TRADE, ADVISORS, TERRAIN, IDEOLOGY,
} from './engine/data.js';
import { divStats, battleForecast } from './engine/rules.js';
import {
  armyPower, enemyOf, isAtWar, startJustify, declareWar, setLaw, addBuild, cancelBuild,
  setProd, addProd, startResearch, setFocus, addAdvisor, buildDiv, newTemplate, saveTemplate,
  delTemplate, pushLog, fmtDate,
} from './engine/index.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n, d = 0) => Number(n).toFixed(d);
const pct = (v) => Math.round(v * 100) + '%';
const fmtM = (n) => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : Math.round(n);

function bar(v, max, cls = '') {
  const p = Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100));
  return `<div class="bar ${cls}"><i style="width:${p}%"></i></div>`;
}

export function renderTab(S, tab, ctx) {
  const k = S.country[S.playerTag];
  if (!k) return '<p class="hint">无国家。</p>';
  switch (tab) {
    case 'overview': return overview(S, k, ctx);
    case 'prod': return prod(S, k, ctx);
    case 'build': return build(S, k, ctx);
    case 'research': return research(S, k, ctx);
    case 'focus': return focus(S, k, ctx);
    case 'politics': return politics(S, k, ctx);
    case 'diplo': return diplo(S, k, ctx);
    case 'army': return army(S, k, ctx);
    default: return '';
  }
}

export function bindTab(S, tab, ctx) {
  const k = S.country[S.playerTag];
  if (!k) return;
  const q = (s) => document.querySelector(s);
  const qa = (s) => [...document.querySelectorAll(s)];

  if (tab === 'prod') {
    qa('[data-peq]').forEach((sel) => sel.onchange = () => {
      setProd(S, k, +sel.dataset.peq, sel.value, null); ctx.rerender();
    });
    qa('[data-pfac]').forEach((inp) => inp.onchange = () => {
      setProd(S, k, +inp.dataset.pfac, null, +inp.value); ctx.full();
    });
    qa('[data-pdel]').forEach((b) => b.onclick = () => {
      k.prod.splice(+b.dataset.pdel, 1); ctx.full();
    });
    const add = q('#p-add');
    if (add) add.onclick = () => { addProd(S, k, q('#p-neweq').value); ctx.full(); };
  }

  if (tab === 'build') {
    qa('[data-btype]').forEach((b) => b.onclick = () => { addBuild(S, k, b.dataset.btype); ctx.full(); });
    qa('[data-bcancel]').forEach((b) => b.onclick = () => { cancelBuild(S, k, +b.dataset.bcancel); ctx.full(); });
  }

  if (tab === 'research') {
    qa('[data-tech]').forEach((b) => b.onclick = () => {
      const err = startResearch(S, k, b.dataset.tech);
      if (err) return ctx.toast(err);
      ctx.full();
    });
    qa('[data-rcancel]').forEach((b) => b.onclick = () => {
      k.research.cur = k.research.cur.filter((r) => r.id !== b.dataset.rcancel); ctx.full();
    });
  }

  if (tab === 'focus') {
    qa('[data-focus]').forEach((b) => b.onclick = () => {
      const err = setFocus(S, k, b.dataset.focus);
      if (err) return ctx.toast(err);
      ctx.full();
    });
  }

  if (tab === 'politics') {
    qa('[data-law]').forEach((b) => b.onclick = () => {
      const [type, idx] = b.dataset.law.split(':');
      const err = setLaw(S, k, type, +idx);
      if (err) return ctx.toast(err);
      ctx.full();
    });
    qa('[data-adv]').forEach((b) => b.onclick = () => {
      const err = addAdvisor(S, k, b.dataset.adv);
      if (err) return ctx.toast(err);
      ctx.full();
    });
  }

  if (tab === 'diplo') {
    qa('[data-just]').forEach((b) => b.onclick = () => {
      const err = startJustify(S, k, b.dataset.just);
      if (err) return ctx.toast(err);
      ctx.toast('宣称开始制造。');
      ctx.full();
    });
    qa('[data-war]').forEach((b) => b.onclick = () => {
      const target = b.dataset.war;
      const t = S.country[target];
      ctx.modal('宣战', `<p>向 <b>${esc(t.name)}</b> 宣战？</p>
        <p class="hint">对方军力约 ${Math.round(armyPower(S, target))}，我方约 ${Math.round(armyPower(S, S.playerTag))}。战争会持续到一方全境陷落。</p>
        <div class="opts">
          <button data-yes><b>宣战</b><span>战争支持 +5，立即进入交战状态</span></button>
          <button data-no><b>取消</b></button>
        </div>`);
      document.querySelector('[data-yes]').onclick = () => {
        declareWar(S, S.playerTag, target);
        ctx.closeModal(); ctx.full();
      };
      document.querySelector('[data-no]').onclick = () => ctx.closeModal();
    });
  }

  if (tab === 'army') {
    qa('[data-build-div]').forEach((b) => b.onclick = () => {
      const err = buildDiv(S, k, b.dataset.buildDiv);
      if (err) return ctx.toast(err);
      ctx.full();
    });
    qa('[data-tpl]').forEach((b) => b.onclick = () => openTemplate(S, k, b.dataset.tpl, ctx));
    const nt = q('#tpl-new');
    if (nt) nt.onclick = () => openTemplate(S, k, null, ctx);
    qa('[data-selprov]').forEach((b) => b.onclick = () => { ctx.selectProv(b.dataset.selprov); ctx.rerender(); });
  }
}

// ---------------- 总览 ----------------
function overview(S, k, ctx) {
  const p = S.prov[k.capital] || S.prov[k.tag];
  const wars = enemyOf(S, S.playerTag);
  const battles = Object.values(S.battles).filter((b) => b.atkTag === S.playerTag || b.defTag === S.playerTag);
  const mp = Math.round(k.manpower);

  const warRows = wars.map((tag) => {
    const t = S.country[tag];
    if (!t) return '';
    const mine = Math.round(armyPower(S, S.playerTag));
    const theirs = Math.round(armyPower(S, tag));
    const ratio = theirs > 0 ? mine / theirs : 9;
    return `<div class="row">
      <span class="k">对 ${esc(t.name)}</span>
      <span class="v" style="color:${ratio > 1.2 ? '#8fb08c' : ratio < 0.8 ? '#c47a70' : 'inherit'}">${ratio.toFixed(2)} : 1</span>
    </div>`;
  }).join('');

  const battleRows = battles.map((b) => {
    const prov = S.prov[b.prov];
    const f = battleForecast(b, S);
    return `<div class="row">
      <span class="k">${esc(prov.name)} 第 ${b.days} 天</span>
      <span class="v">${f.ratio > 1 ? '优势' : '劣势'} ${f.ratio.toFixed(2)}</span>
    </div>`;
  }).join('');

  return `
    <h3>${esc(k.name)}</h3>
    <div class="grid3">
      <div><span>师</span><b>${k.divs.length}</b></div>
      <div><span>民用工厂</span><b>${k.civ}</b></div>
      <div><span>军用工厂</span><b>${k.mil}</b></div>
      <div><span>人力</span><b>${fmtM(mp)}</b></div>
      <div><span>政治点数</span><b>${Math.round(k.pp)}</b></div>
      <div><span>领土</span><b>${Object.values(S.prov).filter((x) => x.owner === k.tag).length}</b></div>
    </div>

    <h3>民心</h3>
    <div class="row"><span class="k">稳定度</span><span class="v">${k.stab.toFixed(0)}%</span></div>
    ${bar(k.stab, 100, k.stab < 35 ? 'red' : 'green')}
    <div class="row" style="margin-top:6px"><span class="k">战争支持</span><span class="v">${k.ws.toFixed(0)}%</span></div>
    ${bar(k.ws, 100, k.ws < 30 ? 'red' : '')}
    <p class="hint">稳定度影响研究速度与产出；战争支持低于 30 时，AI 不会主动宣战，玩家宣战也会掉稳定。</p>

    <h3>资源</h3>
    <div class="row"><span class="k">钢铁</span><span class="v">${num(resOf(k, S, 'steel'), 1)}</span></div>
    <div class="row"><span class="k">石油</span><span class="v">${num(resOf(k, S, 'oil'), 1)}</span></div>
    <div class="row"><span class="k">铝</span><span class="v">${num(k.res.alu, 1)}</span></div>
    <div class="row"><span class="k">橡胶</span><span class="v">${num(k.res.rubber, 1)}</span></div>
    <p class="hint">资源决定装备生产上限：钢铁不足时，装甲与火炮产量按比例削减。</p>

    ${wars.length ? `<h3>战争</h3>${warRows}${battleRows ? `<h4>进行中的战斗</h4>${battleRows}` : ''}` : ''}

    <h3>地形</h3>
    <div class="row"><span class="k">本土</span><span class="v">${TERRAIN[p.terrain].name}</span></div>
    <p class="hint">${terrainNote(p.terrain)}</p>
  `;
}

function resOf(k, S, key) {
  return (k.homeProvs || []).reduce((s, id) => s + ((S.prov[id] && S.prov[id].res[key]) || 0), 0);
}

function terrainNote(t) {
  const m = {
    plains: '无修正，适合装甲推进。',
    forest: '进攻 −15%，防御 +15%，速度 70%。',
    hills: '进攻 −20%，防御 +20%，速度 65%。',
    mountain: '进攻 −35%，防御 +45%，速度 45%。山地是天然要塞。',
    marsh: '进攻 −40%，速度 40%。重装备几乎无法通过。',
    desert: '无攻防修正，速度 85%，但补给距离长。',
    urban: '进攻 −25%，防御 +40%。巷战消耗极大。',
    jungle: '进攻 −35%，防御 +30%，速度 45%。',
    arctic: '进攻 −25%，防御 +15%，速度 50%。冬季额外减员。',
  };
  return m[t] || '';
}

// ---------------- 生产 ----------------
function prod(S, k, ctx) {
  const totalFac = k.prod.reduce((s, p) => s + p.fac, 0);
  const lines = k.prod.map((line, i) => {
    const e = EQUIP[line.eq];
    const daily = (line.fac * 4.5 * (1 + (k.mods.factoryOut || 0)) * (line.eff || 0.1)) / e.ic;
    return `<div class="prodline">
      <select data-peq="${i}">${Object.entries(EQUIP).map(([id, x]) => `<option value="${id}" ${id === line.eq ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
      <div>
        <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--ink3)">
          <span>${line.fac} 厂 · 效率 ${Math.round((line.eff || 0.1) * 100)}%</span>
          <span>+${daily.toFixed(1)}/天</span>
        </div>
        ${bar(line.eff || 0.1, 1)}
      </div>
      <div style="display:flex;gap:3px">
        <input type="number" data-pfac="${i}" value="${line.fac}" min="0" max="${k.mil}">
        <button data-pdel="${i}" style="padding:0 5px">×</button>
      </div>
    </div>`;
  }).join('');

  const stock = Object.entries(EQUIP).map(([id, e]) => {
    const v = Math.floor(k.stock[id] || 0);
    if (v <= 0 && !['inf', 'art', 'sup'].includes(id)) return '';
    return `<div class="row"><span class="k">${e.name}</span><span class="v">${v.toLocaleString()}</span></div>`;
  }).join('');

  return `
    <h3>军用生产</h3>
    <div class="row"><span class="k">军工厂</span><span class="v">${totalFac} / ${k.mil} 已分配</span></div>
    <p class="hint">每条生产线的效率从 10% 起步，每天 +0.35%，约 9 个月满产。换装备会重置效率。</p>
    ${lines || '<p class="hint">没有生产线。</p>'}
    <div style="display:flex;gap:4px;margin-top:8px">
      <select id="p-neweq" style="flex:1;background:var(--panel2);color:var(--ink);border:1px solid var(--line2);padding:4px;font-family:inherit">
        ${Object.entries(EQUIP).map(([id, e]) => `<option value="${id}">${e.name}</option>`).join('')}
      </select>
      <button id="p-add">新增生产线</button>
    </div>

    <h3>库存</h3>
    ${stock}
    <p class="hint">补员会消耗库存。库存见底时，受损部队无法恢复，只能带着残编制继续打。</p>
  `;
}

// ---------------- 建造 ----------------
function build(S, k, ctx) {
  const eco = ECONOMY[k.laws.eco];
  const consumer = k.civ * eco.consumer;
  const free = Math.max(0, k.civ - consumer);
  const bp = free * 4.5 * (1 + (k.mods.buildSpeed || 0)) * (1 + (k.mods.factoryOut || 0));

  const rows = k.build.map((b, i) => {
    const name = b.type === 'civ' ? '民用工厂' : b.type === 'mil' ? '军用工厂' : '船坞';
    const days = Math.ceil((b.cost - b.prog) / Math.max(1, bp));
    return `<div class="row">
      <span class="k">${name}${i === 0 ? '（在建）' : ''}</span>
      <span class="v">${Math.round((b.prog / b.cost) * 100)}% · ${i === 0 ? days + ' 天' : '排队'}</span>
      <button data-bcancel="${i}" style="padding:0 6px">×</button>
    </div>${i === 0 ? bar(b.prog, b.cost) : ''}`;
  }).join('');

  return `
    <h3>建造</h3>
    <div class="row"><span class="k">民用工厂</span><span class="v">${k.civ}</span></div>
    <div class="row"><span class="k">消费品占用</span><span class="v">${consumer.toFixed(1)}</span></div>
    <div class="row"><span class="k">可用于建造</span><span class="v">${free.toFixed(1)} 厂 · ${Math.round(bp)} IC/天</span></div>
    <p class="hint">经济法案会降低消费品比例。${eco.name}：消费品 ${pct(eco.consumer)}。</p>

    <h4>队列</h4>
    ${rows || '<p class="hint">队列为空。</p>'}

    <div style="display:flex;gap:4px;margin-top:10px">
      <button data-btype="civ" style="flex:1">民用厂<br><small style="color:var(--ink3)">10800 IC</small></button>
      <button data-btype="mil" style="flex:1">军用厂<br><small style="color:var(--ink3)">7200 IC</small></button>
      <button data-btype="dock" style="flex:1">船坞<br><small style="color:var(--ink3)">6400 IC</small></button>
    </div>
    <p class="hint">民用厂扩大建造能力，军用厂扩大装备产能。开战前 2–3 年应该优先铺民用厂。</p>
  `;
}

// ---------------- 研究 ----------------
function research(S, k, ctx) {
  const rs = 1 + (k.mods.researchSpeed || 0);
  const slots = [];
  for (let i = 0; i < k.research.slots; i++) {
    const r = k.research.cur[i];
    if (r) {
      const t = TECHS.find((x) => x.id === r.id);
      const days = Math.ceil((t.cost - r.prog) / rs);
      slots.push(`<div class="row">
        <span class="k">${t.name}</span>
        <span class="v">${Math.round((r.prog / t.cost) * 100)}% · ${days}天</span>
        <button data-rcancel="${t.id}" style="padding:0 6px">×</button>
      </div>${bar(r.prog, t.cost)}`);
    } else {
      slots.push(`<div class="row"><span class="k" style="color:var(--ink3)">空槽位</span><span class="v" style="color:var(--ink3)">—</span></div>`);
    }
  }

  const lines = [...new Set(TECHS.map((t) => t.line))];
  const lineName = { inf: '步兵', art: '火炮', arm: '装甲', ind: '工业', ele: '电子', air: '空军', nav: '海军' };
  const tree = lines.map((ln) => {
    const items = TECHS.filter((t) => t.line === ln).map((t) => {
      const done = k.research.done.includes(t.id);
      const cur = k.research.cur.some((r) => r.id === t.id);
      const lock = !t.req.every((r) => k.research.done.includes(r)) || (t.excl || []).some((e) => k.research.done.includes(e));
      const cls = done ? 'done' : cur ? 'cur' : lock ? 'lock' : '';
      const eff = describeEff(t.eff);
      return `<div class="tcard ${cls}" data-tech="${t.id}" title="${esc(eff)}">
        ${t.name}<small>${t.year} · ${t.cost}天</small>
      </div>`;
    }).join('');
    return `<div class="techline"><div class="lh">${lineName[ln] || ln}</div><div class="techrow">${items}</div></div>`;
  }).join('');

  return `
    <h3>研究</h3>
    <div class="row"><span class="k">研究槽</span><span class="v">${k.research.cur.length} / ${k.research.slots}</span></div>
    <div class="row"><span class="k">研究速度</span><span class="v">${pct(rs)}</span></div>
    ${slots.join('')}
    <p class="hint">提前研究（早于年份）会有额外时间惩罚；互斥分支选了就不能回头。</p>
    <h3>科技树</h3>
    ${tree}
    <p class="hint">悬停查看效果。灰色为前置未满足。</p>
  `;
}

function describeEff(eff) {
  if (!eff) return '';
  const out = [];
  if (eff.equip) for (const [e, sub] of Object.entries(eff.equip)) {
    const nm = EQUIP[e] ? EQUIP[e].name : e;
    const parts = Object.entries(sub).map(([s, v]) => {
      const label = { sa: '软攻', ha: '硬攻', def: '防御', pierce: '穿甲', arm: '装甲' }[s] || s;
      return `${label} ${v > 0 ? '+' : ''}${typeof v === 'number' && v < 1 ? Math.round(v * 100) + '%' : v}`;
    });
    out.push(`${nm}：${parts.join(' ')}`);
  }
  const map = { factoryOut: '工厂产出', buildSpeed: '建造速度', researchSpeed: '研究速度', org: '组织度', brk: '突破', def: '防御', manpower: '可征召人力', justify: '造宣称速度' };
  for (const [key, label] of Object.entries(map)) {
    if (eff[key]) out.push(`${label} +${Math.round(eff[key] * 100)}%`);
  }
  return out.join('；');
}

// ---------------- 国策 ----------------
function focus(S, k, ctx) {
  const branches = [['ind', '工业'], ['arm', '军事'], ['pol', '政治'], ['dip', '外交']];
  const cur = k.focus.cur ? FOCUS.find((f) => f.id === k.focus.cur) : null;
  const grid = branches.map(([b, name]) => {
    const items = FOCUS.filter((f) => f.branch === b).map((f) => {
      const done = k.focus.done.includes(f.id);
      const isCur = k.focus.cur === f.id;
      const lock = !f.req.every((r) => k.focus.done.includes(r));
      const cls = done ? 'done' : isCur ? 'cur' : lock ? 'lock' : '';
      return `<div class="fcard ${cls}" data-focus="${f.id}">
        ${f.name}<small>${f.days} 天</small>
        ${isCur ? `<div class="prog" style="width:${(k.focus.prog / f.days) * 100}%"></div>` : ''}
      </div>`;
    }).join('');
    return `<div style="margin-bottom:10px"><div class="lh" style="font-size:10.5px;color:var(--ink3);margin-bottom:4px">${name}</div><div class="focusgrid">${items}</div></div>`;
  }).join('');

  return `
    <h3>国家焦点</h3>
    ${cur ? `<div class="row"><span class="k">进行中：${cur.name}</span><span class="v">${k.focus.prog} / ${cur.days} 天</span></div>${bar(k.focus.prog, cur.days)}`
      : '<p class="hint">当前没有进行中的国策。选一个开始。</p>'}
    <p class="hint">国策不消耗资源，只消耗时间。一局最多走完 60–70%，选择即放弃。</p>
    <h3>焦点树</h3>
    ${grid}
    <p class="hint">完成后效果永久生效。灰色为前置未满足。</p>
  `;
}

// ---------------- 政治 ----------------
function politics(S, k, ctx) {
  const lawGroup = (label, arr, type, cur) => `
    <h4>${label}</h4>
    ${arr.map((x, i) => `<div class="row">
      <span class="k">${x.name}${i === cur ? ' <span class="chip gold">生效</span>' : ''}</span>
      <span class="v" style="font-size:11px;color:var(--ink3)">${x.cost ? x.cost + ' PP' : '免费'}</span>
      ${i === cur ? '' : `<button data-law="${type}:${i}" style="padding:1px 7px;font-size:10px">采用</button>`}
    </div>`).join('')}
  `;

  const adv = ADVISORS.map((a) => {
    const has = (k.advisors || []).includes(a.id);
    return `<div class="row">
      <span class="k">${a.name}<br><small style="color:var(--ink3)">${a.desc}</small></span>
      ${has ? '<span class="chip green">已聘用</span>' : `<button data-adv="${a.id}" style="padding:1px 7px;font-size:10px">${a.cost} PP</button>`}
    </div>`;
  }).join('');

  return `
    <h3>政治</h3>
    <div class="grid3">
      <div><span>政治点数</span><b>${Math.round(k.pp)}</b></div>
      <div><span>稳定度</span><b>${k.stab.toFixed(0)}%</b></div>
      <div><span>战争支持</span><b>${k.ws.toFixed(0)}%</b></div>
    </div>
    <p class="hint">政治点数每天 +1，用于法律、顾问和造宣称。</p>

    <h3>法律</h3>
    ${lawGroup('征兵法案', CONSCRIPTION, 'cons', k.laws.cons)}
    <p class="hint">当前可征召人力上限：人口 × ${(CONSCRIPTION[k.laws.cons].mp * 100).toFixed(1)}%</p>
    ${lawGroup('经济法案', ECONOMY, 'eco', k.laws.eco)}
    ${lawGroup('贸易法案', TRADE, 'trade', k.laws.trade)}

    <h3>顾问</h3>
    ${adv}
  `;
}

// ---------------- 外交 ----------------
function diplo(S, k, ctx) {
  const p = S.prov[k.capital] || S.prov[k.tag];
  const adj = [...new Set((k.homeProvs || [p.id]).flatMap((id) => (S.prov[id] ? S.prov[id].adj : [])))];
  const neigh = adj.map((id) => S.country[id]).filter((x) => x && x.tag !== k.tag);
  const rows = neigh.map((t) => {
    const war = isAtWar(S, t.tag) && enemyOf(S, S.playerTag).includes(t.tag);
    const my = armyPower(S, S.playerTag), th = armyPower(S, t.tag);
    const ratio = th > 0 ? my / th : 9;
    const canJust = !war && !k.justify;
    return `<div class="row">
      <span class="k">${esc(t.name)}<br><small style="color:var(--ink3)">${IDEOLOGY[t.ideo].name} · 师 ${t.divs.length} · 兵力 ${Math.round(th)}</small></span>
      <span class="v" style="color:${ratio > 1.3 ? '#8fb08c' : ratio < 0.8 ? '#c47a70' : 'inherit'}">${ratio.toFixed(2)}×</span>
      ${war ? '<span class="chip red">交战</span>'
        : k.warGoal === t.tag ? `<button data-war="${t.tag}" style="padding:1px 7px;font-size:10px">宣战</button>`
        : canJust ? `<button data-just="${t.tag}" style="padding:1px 7px;font-size:10px">造宣称</button>`
        : k.justify && k.justify.target === t.tag ? `<span class="chip">${k.justify.prog}/${k.justify.need}天</span>` : ''}
    </div>`;
  }).join('');

  const wars = enemyOf(S, S.playerTag).map((tag) => {
    const t = S.country[tag];
    return `<div class="row"><span class="k">${esc(t.name)}</span><span class="v">${Math.round(armyPower(S, tag))}</span></div>`;
  }).join('');

  return `
    <h3>外交</h3>
    <div class="row"><span class="k">政治点数</span><span class="v">${Math.round(k.pp)}</span></div>
    <p class="hint">造宣称消耗 25 政治点数，需 ${Math.round(30 / (1 + (k.mods.justify || 0)))} 天。完成后才能宣战。</p>

    <h3>邻国</h3>
    ${rows || '<p class="hint">没有邻国。</p>'}

    ${wars ? `<h3>交战中</h3>${wars}` : ''}

    <h3>我方军力</h3>
    <div class="grid3">
      <div><span>师</span><b>${k.divs.length}</b></div>
      <div><span>战力</span><b>${Math.round(armyPower(S, S.playerTag))}</b></div>
      <div><span>人力</span><b>${fmtM(k.manpower)}</b></div>
    </div>
  `;
}

// ---------------- 军队 ----------------
function army(S, k, ctx) {
  const byProv = {};
  for (const id of k.divs) {
    const d = S.divs[id];
    if (!d) continue;
    (byProv[d.prov] = byProv[d.prov] || []).push(d);
  }
  const groups = Object.entries(byProv).map(([provId, ds]) => {
    const prov = S.prov[provId];
    const tpls = {};
    for (const d of ds) tpls[d.tpl] = (tpls[d.tpl] || 0) + 1;
    const label = Object.entries(tpls).map(([t, n]) => {
      const tpl = k.templates.find((x) => x.id === t);
      return `${tpl ? tpl.name : t} ×${n}`;
    }).join(' · ');
    const avgOrg = ds.reduce((s, d) => s + d.org / Math.max(1, d.maxOrg), 0) / ds.length;
    const avgHp = ds.reduce((s, d) => s + d.hp / Math.max(1, d.maxHp), 0) / ds.length;
    return `<div class="divrow">
      <div class="nm">${esc(prov.name)}<small>${ds.length} 个师</small></div>
      <div class="mini org"><i style="width:${avgOrg * 100}%"></i></div>
      <div class="mini hp"><i style="width:${avgHp * 100}%"></i></div>
      <button data-selprov="${provId}" style="padding:1px 5px;font-size:10px">选中</button>
    </div>`;
  }).join('');

  const tpls = k.templates.map((t) => {
    const st = S.tpl[`${k.tag}:${t.id}`];
    return `<div class="row">
      <span class="k">${esc(t.name)}<br><small style="color:var(--ink3)">宽 ${st.w} · 组织 ${st.org} · 软攻 ${st.sa} · 防御 ${st.def}</small></span>
      <div style="display:flex;gap:3px">
        <button data-build-div="${t.id}" style="padding:1px 6px;font-size:10px">+1 师</button>
        <button data-tpl="${t.id}" style="padding:1px 6px;font-size:10px">编辑</button>
      </div>
    </div>`;
  }).join('');

  return `
    <h3>军队</h3>
    <div class="grid3">
      <div><span>师</span><b>${k.divs.length}</b></div>
      <div><span>人力</span><b>${fmtM(k.manpower)}</b></div>
      <div><span>战力</span><b>${Math.round(armyPower(S, S.playerTag))}</b></div>
    </div>
    <p class="hint">在地图上点击我方省份选中部队，再点击相邻省份行军。进入敌国省份即发起进攻。</p>

    <h3>部署</h3>
    ${groups || '<p class="hint">没有部队。</p>'}

    <h3>师模板</h3>
    ${tpls}
    <button id="tpl-new" style="width:100%;margin-top:8px">新建模板</button>

    <h3>生产一个师</h3>
    <p class="hint">需要库存装备与人力。装备不足时先去「生产」补线。</p>
  `;
}

// ---------------- 模板编辑器 ----------------
function openTemplate(S, k, tplId, ctx) {
  const t = tplId ? k.templates.find((x) => x.id === tplId) : { id: null, name: '新模板', bat: { inf: 9 }, sup: [] };
  const st = divStats(t, k.mods);
  const batKeys = Object.keys(BAT);

  const html = `
    <p class="hint">营的数量决定宽度与组织度。宽度超过战场上限的师会在预备队等待。</p>
    <div style="display:flex;gap:6px;margin-bottom:8px">
      <input id="tp-name" value="${esc(t.name)}" style="flex:1;background:var(--panel2);border:1px solid var(--line2);color:var(--ink);padding:5px;font-family:inherit">
    </div>
    <div id="tp-bats" style="display:grid;grid-template-columns:1fr 1fr;gap:4px">
      ${batKeys.map((key) => `<div class="row" style="border:1px solid var(--line);padding:4px 7px">
        <span class="k">${BAT[key].name}</span>
        <input type="number" data-bat="${key}" value="${t.bat[key] || 0}" min="0" max="12" style="width:46px;background:var(--panel2);border:1px solid var(--line2);color:var(--ink);padding:2px;text-align:right">
      </div>`).join('')}
    </div>
    <h4 style="margin-top:10px">支援连</h4>
    <div style="display:flex;flex-wrap:wrap;gap:4px">
      ${Object.entries(SUPPORT).map(([id, s]) => `<label style="font-size:11px;display:flex;align-items:center;gap:4px">
        <input type="checkbox" data-sup="${id}" ${(t.sup || []).includes(id) ? 'checked' : ''}>${s.name}
      </label>`).join('')}
    </div>
    <div id="tp-stats" style="margin-top:12px"></div>
    <div class="opts" style="margin-top:12px">
      <button data-save><b>保存</b></button>
      ${tplId ? '<button data-del><b>删除模板</b></button>' : ''}
    </div>`;

  ctx.modal(tplId ? '编辑师模板' : '新建师模板', html);

  const refresh = () => {
    const bat = {};
    document.querySelectorAll('[data-bat]').forEach((i) => { if (+i.value > 0) bat[i.dataset.bat] = +i.value; });
    const sup = [...document.querySelectorAll('[data-sup]')].filter((x) => x.checked).map((x) => x.dataset.sup);
    const s2 = divStats({ bat, sup }, k.mods);
    document.getElementById('tp-stats').innerHTML = `
      <div class="grid3">
        <div><span>宽度</span><b>${s2.w}</b></div>
        <div><span>组织度</span><b>${s2.org}</b></div>
        <div><span>生命</span><b>${s2.hp}</b></div>
        <div><span>软攻</span><b>${s2.sa}</b></div>
        <div><span>防御</span><b>${s2.def}</b></div>
        <div><span>突破</span><b>${s2.brk}</b></div>
        <div><span>装甲</span><b>${s2.arm}</b></div>
        <div><span>穿甲</span><b>${s2.pierce}</b></div>
        <div><span>人力</span><b>${s2.mp}</b></div>
      </div>
      <p class="hint">装备需求：${Object.entries(s2.eq).map(([e, q]) => `${EQUIP[e] ? EQUIP[e].name : e} ${Math.round(q)}`).join('，') || '无'}</p>`;
  };
  refresh();
  document.querySelectorAll('[data-bat],[data-sup]').forEach((el) => el.oninput = refresh);

  document.querySelector('[data-save]').onclick = () => {
    const bat = {};
    document.querySelectorAll('[data-bat]').forEach((i) => { if (+i.value > 0) bat[i.dataset.bat] = +i.value; });
    const sup = [...document.querySelectorAll('[data-sup]')].filter((x) => x.checked).map((x) => x.dataset.sup);
    const name = document.getElementById('tp-name').value.trim() || '新模板';
    if (!Object.keys(bat).length) return ctx.toast('至少放一个营。');
    if (tplId) saveTemplate(S, k, tplId, bat, sup);
    else newTemplate(S, k, name, bat, sup);
    ctx.closeModal(); ctx.full();
  };
  const del = document.querySelector('[data-del]');
  if (del) del.onclick = () => {
    const err = delTemplate(S, k, tplId);
    if (err) return ctx.toast(err);
    ctx.closeModal(); ctx.full();
  };
}
