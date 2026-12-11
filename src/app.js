// app.js — 主控：地图、时间、建国
import { initWorld, newGame, advance, serialize, deserialize, fmtDate, pushLog, armyPower, enemyOf, isAtWar } from './engine/index.js';
import { renderTab, bindTab } from './ui.js';

const $ = (s) => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';

let DATA = null;
let S = null;
let TAB = 'overview';
let SEL = [];              // 建国选区
let SELPROV = null;        // 当前查看的省
let ARMY = [];             // 选中的师
let VB = { x: 0, y: 0, w: 1000, h: 500 };
let BASE = { ...VB };
let CONTENT = null;
let paths = {};
let BBOX = {};
let LABELS = {};
let timer = null;
let speed = 1;
let dirty = true;

const SPEEDS = { 0: 0, 1: 1100, 2: 420, 3: 160, 4: 55 };

// ---------------- 投影 ----------------
function proj(lon, lat) {
  const l = Math.max(-85, Math.min(85, lat));
  const x = ((lon + 180) / 360) * 1000;
  const y = (1 - Math.log(Math.tan(Math.PI / 4 + (l * Math.PI) / 360)) / Math.PI) / 2 * 1000;
  return [x, y];
}

function ringPath(ring) {
  const segs = []; let cur = []; let prevLon = null;
  for (let i = 0; i < ring.length; i++) {
    const lon = ring[i][0], lat = ring[i][1];
    const [x, y] = proj(lon, lat);
    if (prevLon !== null && Math.abs(lon - prevLon) > 180 && cur.length) { segs.push(cur); cur = []; }
    cur.push([x.toFixed(1), y.toFixed(1)]);
    prevLon = lon;
  }
  if (cur.length) segs.push(cur);
  return segs.map((sg) => 'M' + sg.map((p) => p[0] + ' ' + p[1]).join('L') + 'Z').join('');
}
function geomPath(g) {
  if (g.type === 'Polygon') return g.coordinates.map(ringPath).join('');
  if (g.type === 'MultiPolygon') return g.coordinates.map((p) => p.map(ringPath).join('')).join('');
  return '';
}

// ---------------- 启动 ----------------
async function boot() {
  try {
    if (window.__DATA) DATA = window.__DATA;
    else DATA = await (await fetch('./data/countries.json')).json();
  } catch (e) {
    $('#boot .boothint').textContent = '地图数据载入失败：' + e.message;
    return;
  }
  S = initWorld(DATA);
  S.playerTag = null;
  buildMap();
  bindMap();
  bindHeader();
  $('#legend').innerHTML = `
    <div><i style="background:#4a5a3f"></i>我方领土</div>
    <div><i style="background:#6b3a34"></i>交战国</div>
    <div><i style="background:#465a61"></i>中立</div>
    <div><i style="background:#8a6a2a"></i>已占领</div>`;
  $('#boot').classList.add('hidden');
  $('#app').classList.remove('hidden');
  tryLoad();
  renderAll();
  if (S.playerTag && S.country[S.playerTag]) focusOn(S.country[S.playerTag].homeProvs);
  else requestAnimationFrame(() => { fitView(); paint(); });
  setSpeed(S.playerTag ? 1 : 0);
}

function buildMap() {
  const svg = $('#map');
  const g = document.createElementNS(NS, 'g');
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const c of DATA.countries) {
    const p = document.createElementNS(NS, 'path');
    const d = geomPath(c.geom);
    p.setAttribute('d', d);
    p.setAttribute('class', 'country');
    p.dataset.id = c.id;
    p.setAttribute('vector-effect', 'non-scaling-stroke');
    g.appendChild(p);
    paths[c.id] = p;
    const nums = d.match(/-?\d+(\.\d+)?/g) || [];
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    for (let i = 0; i < nums.length; i += 2) {
      const x = +nums[i], y = +nums[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
      if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    BBOX[c.id] = { x0: bx0, y0: by0, x1: bx1, y1: by1 };
  }
  svg.appendChild(g);

  const lg = document.createElementNS(NS, 'g');
  lg.setAttribute('pointer-events', 'none');
  for (const c of DATA.countries) {
    if (!(c.area > 240000 || c.ind > 12)) continue;
    const [x, y] = proj(c.cx, c.cy);
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', x.toFixed(1));
    t.setAttribute('y', y.toFixed(1));
    t.setAttribute('text-anchor', 'middle');
    t.setAttribute('class', 'maplabel');
    t.textContent = c.name.length > 14 ? c.name.slice(0, 13) + '…' : c.name;
    lg.appendChild(t);
    LABELS[c.id] = t;
  }
  svg.appendChild(lg);

  CONTENT = { x: x0 - 6, y: y0 - 6, w: x1 - x0 + 12, h: y1 - y0 + 12 };
  fitView();
}

function fitView() {
  if (!CONTENT) return;
  const svg = $('#map');
  const rect = svg.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  const aspect = rect.width / Math.max(1, rect.height);
  let { x, y, w, h } = CONTENT;
  if (w / h < aspect) { const nw = h * aspect; x -= (nw - w) / 2; w = nw; }
  else { const nh = w / aspect; y -= (nh - h) / 2; h = nh; }
  VB = { x, y, w, h };
  BASE = { x, y, w, h };
  svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
}

// ---------------- 地图绘制 ----------------
function paint() {
  if (!S) return;
  const war = new Set(S.playerTag ? enemyOf(S, S.playerTag) : []);
  const battleProv = new Set(Object.values(S.battles).map((b) => b.prov));
  const selSet = new Set(SEL);
  const armyProv = new Set(ARMY.map((id) => S.divs[id] && S.divs[id].prov).filter(Boolean));

  for (const id in paths) {
    const p = S.prov[id];
    const el = paths[id];
    let cls = 'country';
    if (p) {
      if (p.owner === S.playerTag) cls += ' owned';
      else if (p.ctrl === S.playerTag) cls += ' owned occupied';
      else if (war.has(p.ctrl)) cls += ' enemy';
      else if (p.owner !== p.ctrl) cls += ' occupied';
    }
    if (battleProv.has(id)) cls += ' battle';
    if (selSet.has(id)) cls += ' sel';
    if (ARMY.length && SELPROV && S.prov[SELPROV] && S.prov[SELPROV].adj.includes(id) && !armyProv.has(id)) cls += ' target';
    if (SELPROV === id) cls += ' sel';
    el.setAttribute('class', cls);
    el.style.fill = p && p.owner === S.playerTag ? S.country[S.playerTag].color : '';
  }
  const fs = Math.max(1.3, VB.w * 0.012);
  for (const id in LABELS) {
    const t = LABELS[id];
    t.setAttribute('font-size', fs.toFixed(2));
    const p = S.prov[id];
    const k = S.playerTag && S.country[S.playerTag];
    if (p && p.owner === S.playerTag && k) {
      t.textContent = p.id === k.capital ? k.name : '';
      t.setAttribute('class', 'maplabel mine');
    } else {
      t.setAttribute('class', 'maplabel');
    }
  }
  renderSelBox();
}

function renderSelBox() {
  const box = $('#selbox');
  if (!SELPROV || !S.prov[SELPROV]) { box.classList.remove('on'); return; }
  const p = S.prov[SELPROV];
  const terr = p.terrain;
  const owner = S.country[p.owner];
  const divs = Object.values(S.divs).filter((d) => d.prov === p.id);
  const mine = divs.filter((d) => d.owner === S.playerTag);
  const foes = divs.filter((d) => d.owner !== S.playerTag);
  const b = Object.values(S.battles).find((x) => x.prov === p.id);
  box.innerHTML = `
    <h4>${p.name}</h4>
    <div>${owner ? owner.name : p.owner} · ${TERR[p.terrain]}</div>
    <div>人口 ${p.pop} 百万 · 工业 ${p.ind} · VP ${p.vp}</div>
    <div>驻军 ${divs.length} 个师${mine.length ? `（我方 ${mine.length}）` : ''}${foes.length ? `（敌方 ${foes.length}）` : ''}</div>
    ${b ? `<div style="color:#d0705f">战斗中：第 ${b.days} 天</div>` : ''}
    ${mine.length ? `<button id="sb-select" style="margin-top:6px;width:100%">选中此处 ${mine.length} 个师</button>` : ''}
  `;
  box.classList.add('on');
  const btn = document.getElementById('sb-select');
  if (btn) btn.onclick = (e) => { e.stopPropagation(); ARMY = mine.map((d) => d.id); paint(); toast(`已选中 ${ARMY.length} 个师，点击相邻省份移动。`); };
}

const TERR = { plains: '平原', forest: '森林', hills: '丘陵', mountain: '山地', marsh: '沼泽', desert: '沙漠', urban: '城市', jungle: '丛林', arctic: '冻土' };

// ---------------- 地图交互 ----------------
function bindMap() {
  const svg = $('#map');
  let drag = null;

  svg.addEventListener('mousedown', (e) => {
    drag = { x: e.clientX, y: e.clientY, vx: VB.x, vy: VB.y, moved: false };
    svg.classList.add('dragging');
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    const scale = VB.w / svg.clientWidth;
    VB.x = drag.vx - dx * scale;
    VB.y = drag.vy - dy * scale;
    svg.setAttribute('viewBox', `${VB.x} ${VB.y} ${VB.w} ${VB.h}`);
  });
  window.addEventListener('mouseup', () => {
    svg.classList.remove('dragging');
    setTimeout(() => { drag = null; }, 0);
  });
  window.addEventListener('resize', () => { fitView(); paint(); });

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = svg.getBoundingClientRect();
    const mx = VB.x + ((e.clientX - rect.left) / rect.width) * VB.w;
    const my = VB.y + ((e.clientY - rect.top) / rect.height) * VB.h;
    const k = e.deltaY > 0 ? 1.14 : 1 / 1.14;
    const nw = Math.max(24, Math.min(BASE.w, VB.w * k));
    const nh = nw * (BASE.h / BASE.w);
    VB.x = mx - (mx - VB.x) * (nw / VB.w);
    VB.y = my - (my - VB.y) * (nh / VB.h);
    VB.w = nw; VB.h = nh;
    svg.setAttribute('viewBox', `${VB.x} ${VB.y} ${VB.w} ${VB.h}`);
  }, { passive: false });

  svg.addEventListener('click', (e) => {
    if (drag && drag.moved) return;
    const id = e.target.dataset && e.target.dataset.id;
    if (!id) return;
    onClickProv(id);
  });

  svg.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    ARMY = []; SELPROV = null; paint(); renderAll();
  });

  svg.addEventListener('mousemove', (e) => {
    const id = e.target.dataset && e.target.dataset.id;
    const tip = $('#tip');
    if (!id || !S) { tip.style.display = 'none'; return; }
    const p = S.prov[id];
    const c = S.country[p.owner];
    const divs = Object.values(S.divs).filter((d) => d.prov === id).length;
    tip.style.display = 'block';
    tip.style.left = Math.min(window.innerWidth - 240, e.clientX + 14) + 'px';
    tip.style.top = Math.min(window.innerHeight - 90, e.clientY + 14) + 'px';
    tip.innerHTML = `<b>${p.name}</b>${c ? c.name : ''} · ${TERR[p.terrain]}<br>人口 ${p.pop}M · 工业 ${p.ind} · 驻军 ${divs}`;
  });
}

function onClickProv(id) {
  if (!S.playerTag) { toggleSelect(id); return; }
  const p = S.prov[id];
  const mineHere = Object.values(S.divs).filter((d) => d.prov === id && d.owner === S.playerTag);

  // 有选中部队且点击相邻省 → 移动/进攻
  if (ARMY.length && SELPROV && SELPROV !== id) {
    const from = S.prov[SELPROV];
    if (from && from.adj.includes(id)) {
      moveArmy(ARMY, id);
      return;
    }
  }
  SELPROV = id;
  ARMY = mineHere.map((d) => d.id);
  paint();
  if (mineHere.length) toast(`选中 ${ARMY.length} 个师（${p.name}）。点击相邻省份移动或进攻。`);
}

function moveArmy(ids, to) {
  const dest = S.prov[to];
  const hostile = dest.ctrl !== S.playerTag && isAtWar(S, S.playerTag) && enemyOf(S, S.playerTag).includes(dest.ctrl);
  if (dest.ctrl !== S.playerTag && !hostile) { toast('该地区未与我们交战，无法进入。'); return; }
  import('./engine/game.js').then((m) => {
    m.orderMove(S, ids, to);
    toast(hostile ? `向 ${dest.name} 发起进攻，行军约 ${Math.ceil(100 / 4)} 天。` : `向 ${dest.name} 行军。`);
    ARMY = []; SELPROV = to;
    paint(); renderAll();
  });
}

// ---------------- 建国选择 ----------------
const AREA_CAP = 1200000;
function toggleSelect(id) {
  const i = SEL.indexOf(id);
  if (i >= 0) { SEL.splice(i, 1); paint(); renderAll(); return; }
  const c = DATA.countries.find((x) => x.id === id);
  if (!c) return;
  const err = checkAdd(c);
  if (err) { toast(err); return; }
  SEL.push(id);
  paint(); renderAll();
}

function checkAdd(c) {
  if (SEL.length >= 3) return '最多跨越 3 个国家。';
  if (SEL.length === 0) return c.area > AREA_CAP ? `单块领土不得超过 ${AREA_CAP / 10000} 万 km²。` : null;
  const total = SEL.reduce((s, id) => s + (DATA.countries.find((x) => x.id === id)?.area || 0), 0) + c.area;
  if (total > AREA_CAP) return `面积超限：${Math.round(total / 10000)} 万 > ${AREA_CAP / 10000} 万 km²`;
  const adj = SEL.some((id) => {
    const p = DATA.countries.find((x) => x.id === id);
    return p && p.adj.includes(c.id);
  });
  if (!adj) return `【${c.name}】与已选领土不相邻（陆地不接壤，且海上间距 > 10 海里）。`;
  return null;
}

function createNation() {
  const name = ($('#f-name')?.value || '').trim();
  if (!name) return toast('请给国家起个名字。');
  const gov = $('#f-gov')?.value || 'monarchy';
  const color = $('#f-color')?.value || '#8a4630';
  const k = newGame(S, SEL, { name, gov, color, stab: 55 });
  if (!k) return toast('建国失败。');
  SEL = [];
  SELPROV = null;
  ARMY = [];
  focusOn(k.homeProvs);
  paint();
  TAB = 'overview';
  renderAll();
  save();
  toast(`【${name}】成立。先看「生产」和「研究」，再推进时间。`);
}

// ---------------- 时间 ----------------
function setSpeed(n) {
  speed = n;
  document.querySelectorAll('[data-sp]').forEach((b) => b.classList.toggle('on', +b.dataset.sp === n));
  if (timer) { clearInterval(timer); timer = null; }
  if (n > 0 && S && S.playerTag) {
    timer = setInterval(() => {
      if (!S || !S.playerTag) return;
      const days = n >= 4 ? 2 : 1;
      const out = advance(S, days);
      if (out.events && out.events.length) { setSpeed(0); showEvent(S, out.events[0]); return; }
      tickUI();
      if (S.ended) { setSpeed(0); gameOver(); }
    }, SPEEDS[n]);
  }
}

function tickUI() {
  renderHeader();
  if (dirty || S.day % 3 === 0) { paint(); }
  if (S.day % 7 === 0) { renderTabBody(); }
  renderLog();
}

// ---------------- 渲染 ----------------
function renderAll() {
  renderHeader();
  renderTabs();
  renderTabBody();
  renderLog();
  paint();
}

function renderHeader() {
  const el = $('#hstats');
  if (!S.playerTag) {
    $('#hdr-nation').textContent = '框选建国';
    $('#hdate').textContent = fmtDate(S.date);
    el.innerHTML = `<div class="hstat"><span>提示</span><b>点击地图选择领土</b></div>`;
    return;
  }
  const k = S.country[S.playerTag];
  if (!k) return;
  $('#hdr-nation').textContent = k.name;
  $('#hdate').textContent = fmtDate(S.date);
  const mp = Math.round(k.manpower);
  const wars = enemyOf(S, S.playerTag).length;
  el.innerHTML = `
    <div class="hstat"><span>政治点数</span><b>${Math.round(k.pp)}</b></div>
    <div class="hstat"><span>人力</span><b>${fmtK(mp)}</b></div>
    <div class="hstat"><span>稳定度</span><b class="${k.stab < 35 ? 'bad' : ''}">${k.stab.toFixed(0)}%</b></div>
    <div class="hstat"><span>战争支持</span><b class="${k.ws < 30 ? 'bad' : ''}">${k.ws.toFixed(0)}%</b></div>
    <div class="hstat"><span>工厂</span><b>${k.civ} / ${k.mil}</b></div>
    <div class="hstat"><span>师</span><b>${k.divs.length}</b></div>
    ${wars ? `<div class="hstat"><span>交战</span><b class="bad">${wars} 国</b></div>` : ''}
  `;
}

const TABS = [
  ['overview', '总览'], ['prod', '生产'], ['build', '建造'], ['research', '研究'],
  ['focus', '国策'], ['politics', '政治'], ['diplo', '外交'], ['army', '军队'],
];

function renderTabs() {
  const nav = $('#tabs');
  if (!S.playerTag) { nav.innerHTML = ''; return; }
  nav.innerHTML = TABS.map(([id, name]) => `<button data-tab="${id}" class="${TAB === id ? 'on' : ''}">${name}</button>`).join('');
  nav.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { TAB = b.dataset.tab; renderTabs(); renderTabBody(); });
}

function renderTabBody() {
  const body = $('#tabbody');
  if (!S.playerTag) {
    body.innerHTML = setupHTML();
    bindSetup();
    return;
  }
  body.innerHTML = renderTab(S, TAB, ctx());
  bindTab(S, TAB, ctx());
}

function ctx() {
  return {
    toast, S, DATA,
    rerender: () => { renderTabBody(); renderHeader(); paint(); },
    full: () => { renderAll(); save(); },
    modal, closeModal, ARMY, SELPROV,
    selectProv: (id) => { SELPROV = id; ARMY = Object.values(S.divs).filter((d) => d.prov === id && d.owner === S.playerTag).map((d) => d.id); paint(); },
  };
}

function renderLog() {
  const el = $('#logscroll');
  if (!S) return;
  el.innerHTML = S.log.slice(0, 40).map((l) => `<div class="logline ${l.kind}"><span>${l.d}</span>${l.text}</div>`).join('');
}

// ---------------- 建国面板 ----------------
function setupHTML() {
  const ps = SEL.map((id) => DATA.countries.find((x) => x.id === id)).filter(Boolean);
  const total = ps.reduce((s, c) => s + c.area, 0);
  const pop = ps.reduce((s, c) => s + c.pop, 0);
  const ind = ps.reduce((s, c) => s + c.ind, 0);
  const efi = (() => {
    if (!ps.length) return 0;
    const t = pop || 1;
    return 1 - ps.reduce((s, c) => s + (c.pop / t) ** 2, 0);
  })();
  const list = ps.map((c) => `<li><span>${c.name}</span><em style="color:var(--ink3)">${Math.round(c.area / 10000)} 万 km²</em><button data-rm="${c.id}">×</button></li>`).join('');
  const ok = ps.length > 0;
  return `
  <div class="setup">
    <h3>框选建国</h3>
    <p class="hint">在地图上点击国家。要求：陆地接壤，或海上间距 ≤ 10 海里；最多 3 国；总面积 ≤ 120 万 km²。</p>
    <ul class="sellist">${list || '<li class="empty">尚未选择领土</li>'}</ul>
    <div class="stats">
      <div><span>面积</span><b>${Math.round(total / 10000)} 万 km²</b></div>
      <div><span>人口</span><b>${pop.toFixed(0)} 百万</b></div>
      <div><span>工业</span><b>${ind.toFixed(0)}</b></div>
      <div><span>碎片化</span><b style="color:${efi > 0.5 ? '#c47a70' : 'inherit'}">${efi.toFixed(2)}</b></div>
    </div>
    ${efi > 0.3 ? `<p class="warn">民族碎片化 ${efi.toFixed(2)}：稳定度上限下降，分离主义风险上升。</p>` : ''}
    <label>国名</label>
    <input id="f-name" maxlength="12" placeholder="给你的国家起个名字">
    <label>政体</label>
    <select id="f-gov">
      <option value="monarchy">君主制 —— 王室威望不可逆，但动员稳定</option>
      <option value="democratic">议会制 —— 换政府不伤国本，战争支持低</option>
      <option value="fascist">法西斯 —— 动员最快，外交孤立</option>
      <option value="communist">共产 —— 人力充足，工业起步慢</option>
    </select>
    <label>旗帜色</label>
    <input id="f-color" type="color" value="#8a4630">
    <button id="btn-create" class="primary" style="width:100%;margin-top:14px;padding:9px" ${ok ? '' : 'disabled'}>宣告建国</button>
    <button id="btn-random" style="width:100%;margin-top:6px;padding:7px">随机邻接三块地</button>
  </div>`;
}

function bindSetup() {
  document.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => {
    SEL = SEL.filter((x) => x !== b.dataset.rm); paint(); renderAll();
  });
  const c = $('#btn-create');
  if (c) c.onclick = createNation;
  const r = $('#btn-random');
  if (r) r.onclick = randomStart;
}

function randomStart() {
  const pool = DATA.countries.filter((c) => c.area > 60000 && c.area < 400000 && c.adj.length > 1 && c.ind >= 3);
  if (!pool.length) return toast('没有合适的地块。');
  for (let t = 0; t < 60; t++) {
    const weighted = pool.concat(pool.filter((c) => c.ind >= 8));
    const seed = weighted[Math.floor(Math.random() * weighted.length)];
    const pick = [seed];
    let guard = 0;
    while (pick.length < 3 && guard++ < 50) {
      const cands = [];
      for (const p of pick) for (const a of p.adj) {
        const c = DATA.countries.find((x) => x.id === a);
        if (c && !pick.includes(c) && !cands.includes(c)) cands.push(c);
      }
      if (!cands.length) break;
      const c = cands[Math.floor(Math.random() * cands.length)];
      if (pick.reduce((s, x) => s + x.area, 0) + c.area > AREA_CAP) break;
      pick.push(c);
    }
    if (pick.length >= 2) {
      SEL = pick.map((c) => c.id);
      paint(); renderAll();
      const nm = ['北境联邦', '铁砧共和国', '灰港王国', '上河合众国', '黎明公国'][Math.floor(Math.random() * 5)];
      const el = $('#f-name');
      if (el) el.value = nm;
      return;
    }
  }
  toast('没找到合适的地块，手动选吧。');
}

// ---------------- 弹窗 ----------------
function modal(title, body) {
  closeModal();
  const el = $('#overlay');
  el.innerHTML = `<div class="modal"><h3>${title}</h3>${body}</div>`;
  el.classList.remove('hidden');
  el.onclick = (e) => { if (e.target === el) closeModal(); };
}
function closeModal() { const el = $('#overlay'); el.classList.add('hidden'); el.innerHTML = ''; }

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

function showEvent(S, ev) {
  const k = S.country[S.playerTag];
  if (!k) return;
  modal(ev.title, `<p>${ev.text}</p>
    <div class="opts">${ev.opts.map((o, i) => `<button data-opt="${i}"><b>${o.label}</b><span>${o.desc}</span></button>`).join('')}</div>`);
  document.querySelectorAll('[data-opt]').forEach((b) => b.onclick = () => {
    const i = +b.dataset.opt;
    const res = ev.opts[i].apply(S, k);
    pushLog(S, `【${ev.title}】${ev.opts[i].label}。${res}`, 'info');
    closeModal();
    renderAll();
    save();
  });
}

function gameOver() {
  modal('战争结束', `<p>你的国家已被占领。这一局到此为止。</p>
    <p class="hint">可以重开一局，或导出存档复盘。</p>
    <div class="opts"><button onclick="location.reload()"><b>重新开始</b></button></div>`);
}

// ---------------- 存档 ----------------
function save() {
  if (!S || !S.playerTag) return;
  try { localStorage.setItem('q1936.save.v3', serialize(S)); } catch (e) {}
}
function tryLoad() {
  let raw = null;
  try { raw = localStorage.getItem('q1936.save.v3'); } catch (e) {}
  if (!raw) return;
  try {
    const s = deserialize(raw);
    if (s && s.playerTag && s.country[s.playerTag]) { S = s; }
  } catch (e) { console.warn('存档损坏', e); }
}

function bindHeader() {
  document.querySelectorAll('[data-sp]').forEach((b) => b.onclick = () => setSpeed(+b.dataset.sp));
  $('#btn-reset').onclick = () => {
    if (!confirm('放弃当前存档，重新开局？')) return;
    localStorage.removeItem('q1936.save.v3');
    location.reload();
  };
  $('#btn-export').onclick = () => {
    if (!S || !S.playerTag) return toast('还没有存档。');
    const blob = new Blob([serialize(S)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${S.country[S.playerTag].name}-${fmtDate(S.date)}.json`;
    a.click();
  };
  $('#zoom-in').onclick = () => zoom(0.8);
  $('#zoom-out').onclick = () => zoom(1.25);
  $('#zoom-fit').onclick = () => { fitView(); paint(); };
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); setSpeed(speed === 0 ? 1 : 0); }
    if (e.key === '1') setSpeed(1); if (e.key === '2') setSpeed(2);
    if (e.key === '3') setSpeed(3); if (e.key === '4') setSpeed(4);
    if (e.key === '0') setSpeed(0);
  });
}

function focusOn(provIds) {
  const ps = provIds.map((id) => S.prov[id]).filter(Boolean);
  if (!ps.length) return;
  let sx = 0, sy = 0, area = 0;
  for (const p of ps) {
    const [x, y] = proj(p.cx, p.cy);
    sx += x * p.area; sy += y * p.area; area += p.area;
  }
  const cx = sx / area, cy = sy / area;
  const span = Math.max(26, Math.min(300, (Math.sqrt(area) / 111) * 2.78 * 2.4));
  const svg = $('#map');
  const rect = svg.getBoundingClientRect();
  const aspect = rect.height > 10 ? rect.width / rect.height : 1.7;
  let w = span * Math.max(1, aspect * 0.85), h = w / aspect;
  VB = { x: cx - w / 2, y: cy - h / 2, w, h };
  BASE = { ...VB };
  svg.setAttribute('viewBox', `${VB.x} ${VB.y} ${VB.w} ${VB.h}`);
}

function zoom(k) {
  const svg = $('#map');
  const cx = VB.x + VB.w / 2, cy = VB.y + VB.h / 2;
  const nw = Math.max(24, Math.min(BASE.w, VB.w * k));
  const nh = nw * (BASE.h / BASE.w);
  VB = { x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh };
  svg.setAttribute('viewBox', `${VB.x} ${VB.y} ${VB.w} ${VB.h}`);
}

function fmtK(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1000) return Math.round(n / 1000) + 'k';
  return Math.round(n);
}

window.__G = () => S;
window.__D = { fitView: () => fitView(), vb: () => VB, c: () => CONTENT, sel: () => SELPROV, army: () => ARMY };
window.addEventListener('error', (e) => {
  console.error(e.error || e.message);
  const t = document.getElementById('toast');
  if (t) { t.textContent = '脚本错误：' + (e.message || '').slice(0, 60); t.classList.add('show'); }
});
boot();
