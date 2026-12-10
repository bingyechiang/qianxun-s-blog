# 1936 · 框选建国

二战模拟游戏的**单人原型**。真实 1938 年世界地图，在地图上框选领土建国，然后一周一回合地推演经济、支持度与战争。

当前版本只做通了一条主线：**选地 → 建国 → 内政循环 → 事件 → 宣战 → 吞并**。战斗、将领、科技树、国策树、多人同步都还没接进来。

---

## 三条上线路径

**① 立刻玩（不需要任何账号）**
直接双击 `dist/standalone.html`，单文件，地图和逻辑全在里面，离线可用。

**② Vercel（最快上线，不用密钥）**
新建项目 → 选这个仓库 → Root Directory 填 `game/public` → Framework 选 Other → Deploy。
一分钟出域名，游戏可玩，只是没有云存档。

**③ Cloudflare Workers（本项目的目标形态）**
```bash
cd game
npx wrangler login
npm run deploy
```
或者在 GitHub 仓库设置里加两个 Secrets（`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`），之后 push 到 main 自动部署。没配 Secrets 时工作流会自动跳过，不会报红。

## 本地跑

```bash
npm install
npm run dev
# → http://localhost:8787
```

不需要数据库、不需要登录，存档自动进浏览器 localStorage。

## 部署到 Cloudflare

```bash
npx wrangler login     # 浏览器授权一次
npm run deploy
```

几十秒后会给你一个 `https://qianxun-1936.<你的子域>.workers.dev`。免费版额度对这种周回合游戏是几十倍的富余（16 人局每周约 3 万次请求，免费额度是每天 10 万次）。

### 可选：开启云存档

默认用 localStorage。想让存档跟着账号走（也为以后多人做准备）：

```bash
npm run enable-d1
npm run deploy
```

脚本会自动创建 D1 数据库、把 `database_id` 写回 `wrangler.toml`、远程建表。

### 也可以继续用 Vercel

这个项目是纯静态 + 一个可选 API，`public/` 目录直接扔给 Vercel 也能跑（只是没有云存档）。放在 `game/` 子目录里就是为了不打扰你原来的 Vercel 站点。

---

## 目录

```
game/
├── public/
│   ├── index.html
│   ├── style.css
│   ├── app.js            地图渲染、框选、UI
│   ├── engine.js         纯游戏逻辑（无 DOM，可复用于 Worker）
│   └── data/countries.json   1938 年边界 + 邻接 + 估算国力
├── src/index.js          Cloudflare Worker：静态资源 + /api/save /api/load
├── schema.sql            D1 建表
├── wrangler.toml
└── scripts/enable-d1.mjs
```

## 已经实现的规则

- **框选五约束**：连通、陆地接壤或海上 ≤ 10 海里（18.52 km）、≤ 3 国、≤ 60 万 km²、需有城市
- **民族碎片化**：按所选国家的人口占比算赫芬达尔指数，> 0.3 扣稳定度上限
- **四种政体**：议会共和 / 绝对君主制（无议会，用王室威望 + 宫廷派系）/ 一党制 / 军政府，支持度槽位与权重各不相同
- **经济**：民用工厂 → 产能点 → 消费品/建设/军工；军用工厂 → 装备点；钢铁、石油、粮食、淡水四类资源
- **支持度**：合法性 = 槽位加权，稳定度与战争支持度独立漂移
- **战争**：按战力指数比推进战线，100 吞并（占领区产能 35%），0 战败
- **事件**：10 个带选项的事件，每个选项都有代价

## 地图数据

`public/data/countries.json` 由 [historical-basemaps](https://github.com/aourednik/historical-basemaps) 的 `world_1938.geojson`（CC BY-SA 4.0）处理而来：同名要素归并、中国合并军阀区/西藏/新疆/香港并从日本切回台湾、按 0.06° 简化、用 shapely 计算 18.52 km 邻接。

人口与工业是 1938 年的**估算值**，用于原型平衡，不是精确史料。正式版应换成 Maddison + 各国普查数据。

## 下一步

1. 把 v0.2 文档里的战斗公式接进来（现在战争只是战线进度条）
2. 将领 / 科技树 / 国策树
3. D1 + WEGO 的多人同步
4. 流亡政府三条命
