/**
 * AI 安全巡检工作台 · 磨砂玻璃控制面板（唯一组件库：Shoelace）
 *
 * 设计原则（参考 Dribbble 数字孪生 / Glassmorphism dashboard 研究结论）：
 * - 面板色彩中性：去饱和石墨玻璃，颜色交给三维场景；强调色只用电光蓝一处，语义色只表达状态
 * - 信息分层：小号灰色标签 + 大号等宽数字；卡片内用浅色内瓦片分组
 * - 模式化导航：顶部「总览 / 监控 / 巡航 / 楼层」切换右侧上下文面板，避免所有控件同时铺满屏幕
 *
 * 面板只通过 window.CampusTwin API 驱动三维场景，不直接触碰 three.js 对象。
 */
import '@fontsource-variable/dm-sans';
import '@shoelace-style/shoelace/dist/themes/light.css';
import '@shoelace-style/shoelace/dist/components/button/button.js';
import '@shoelace-style/shoelace/dist/components/icon-button/icon-button.js';
import '@shoelace-style/shoelace/dist/components/icon/icon.js';
import '@shoelace-style/shoelace/dist/components/switch/switch.js';
import '@shoelace-style/shoelace/dist/components/radio-group/radio-group.js';
import '@shoelace-style/shoelace/dist/components/radio-button/radio-button.js';
import '@shoelace-style/shoelace/dist/components/range/range.js';
import '@shoelace-style/shoelace/dist/components/badge/badge.js';
import '@shoelace-style/shoelace/dist/components/tooltip/tooltip.js';
import '@shoelace-style/shoelace/dist/components/input/input.js';
import '@shoelace-style/shoelace/dist/components/avatar/avatar.js';
import './hud.css';
import { registerHudIcons } from './icons.js';

const STATE_META = {
  online: { label: '在线', tone: 'ok' },
  offline: { label: '离线', tone: 'off' },
  muted: { label: '静默', tone: 'off' },
  alarm_critical: { label: '紧急', tone: 'crit' },
  alarm_order: { label: '工单', tone: 'warn' },
  tamper: { label: '遮挡', tone: 'tamper' },
};
const ALARM_STATES = new Set(['alarm_critical', 'alarm_order', 'tamper']);

const FLOOR_LABEL = { outdoor: '室外', '1F': '1F', '2F': '2F', '3F': '3F' };

const FLOOR_STACK = [
  { key: 'roof', name: '屋顶', desc: '光伏 · 冷却塔 · 采光顶' },
  { key: '3F', name: '3F', desc: '办公 · 会议 · 报告厅上层' },
  { key: '2F', name: '2F', desc: '实验室 · 中庭回廊' },
  { key: '1F', name: '1F', desc: '门厅 · 实验室 · 机房' },
  { key: 'all', name: '整楼', desc: '全部楼层 · 室外园区' },
];

const MODES = [
  { key: 'overview', label: '总览', icon: 'grid-1x2' },
  { key: 'monitor', label: '监控', icon: 'camera-video' },
  { key: 'drone', label: '巡航', icon: 'airplane' },
  { key: 'floors', label: '楼层', icon: 'stack' },
];

// ---- 演示数据（接入业务后由后端替换）----
// 告警趋势：values 为总数，crit 为其中紧急告警数
const DEMO_TREND = {
  '24h': {
    unit: '时',
    labels: Array.from({ length: 24 }, (_, i) => `${i}时`),
    tick: (i) => (i % 6 === 0 ? `${String(i).padStart(2, '0')}:00` : ''),
    values: [0, 0, 1, 0, 0, 0, 1, 2, 3, 1, 2, 1, 0, 1, 2, 3, 2, 1, 1, 0, 1, 0, 0, 0],
    crit: [0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],
    delta: -12,
    current: new Date().getHours(),
  },
  '7d': {
    unit: '',
    labels: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
    tick: (i) => ['一', '二', '三', '四', '五', '六', '日'][i],
    values: [6, 4, 9, 5, 12, 3, 7],
    crit: [1, 0, 2, 1, 4, 0, 1],
    delta: 8,
    current: (new Date().getDay() + 6) % 7,
  },
};
// 运营统计（演示）：接入业务后由后端替换
const DEMO_PATROL = { done: 30, total: 48, eta: '16:40' };
const DEMO_KPI = [
  { k: '告警处置率', v: '96.2%', d: 2.1, s: '良好', tone: 'ok' },
  { k: '平均响应时长', v: '3.8 min', d: -12.4, s: '达标', tone: 'ok', lowerBetter: true },
  { k: 'AI 识别事件', v: '1,284', d: 8.2, s: '正常', tone: 'ok' },
  { k: '门禁通行', v: '3,912', d: 5.4, s: '偏高', tone: 'warn' },
];

// 点位状态分组：图例、计数、统计图共用同一口径，保证处处一致
const STATE_GROUPS = [
  { key: 'online', label: '在线', states: ['online'], sw: 'pin', color: '#3a3530' },
  { key: 'crit', label: '紧急', states: ['alarm_critical'], sw: 'crit', color: '#e11d48' },
  { key: 'order', label: '工单', states: ['alarm_order'], sw: 'warn', color: '#eab308' },
  { key: 'tamper', label: '遮挡', states: ['tamper'], sw: 'tamper', color: '#8b5cf6' },
  { key: 'off', label: '离线', states: ['offline', 'muted'], sw: 'off', color: '#94a3b8' },
];
function groupCounts(cams) {
  const c = { total: cams.length };
  for (const g of STATE_GROUPS) c[g.key] = cams.filter((x) => g.states.includes(x.state)).length;
  c.alarm = c.crit + c.order + c.tamper;
  return c;
}
const DEMO_EVENTS = [
  { cam: 'CAM-15', title: '湖滨步道人员越界', level: 'crit', mins: 2 },
  { cam: 'CAM-13', title: '北大门车辆违停 3 分钟', level: 'warn', mins: 9 },
  { cam: 'CAM-01', title: '危化实验室未戴护目镜', level: 'warn', mins: 21 },
  { cam: 'CAM-16', title: '西门访客车辆登记', level: 'info', mins: 34 },
  { cam: 'CAM-14', title: '观景亭夜间巡检打卡', level: 'info', mins: 52 },
  { cam: 'CAM-06', title: '主入口人流密度偏高', level: 'warn', mins: 76 },
  { cam: 'CAM-12', title: 'NVR 机房门禁开启', level: 'info', mins: 98 },
];
const DEMO_WEATHER = { temp: '22°', sky: '晴', wind: '东北 3.2 m/s', humidity: '62%' };

const DIRS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function headingText(h) {
  const d = ((h % 360) + 360) % 360;
  return { dir: DIRS[Math.round(d / 45) % 8], deg: Math.round(d) };
}

/* ---------------- SVG 小组件 ---------------- */

function niceMax(v) {
  if (v <= 4) return 4;
  if (v <= 20) return Math.ceil(v / 2) * 2;
  const step = Math.pow(10, Math.floor(Math.log10(v))) / 2;
  return Math.ceil(v / step) * step;
}

/** 告警趋势：堆叠柱（一般 / 紧急）+ 网格与刻度 + 均值线 + 峰值气泡 + 当前时段高亮 */
function trendSvg(d) {
  const W = 300;
  const H = 104;
  const L = 20; // 左侧刻度
  const T = 16; // 顶部留给峰值气泡
  const B = 2;
  const ph = H - T - B;
  const n = d.values.length;
  const max = niceMax(Math.max(...d.values, 1));
  const slot = (W - L) / n;
  const bw = Math.max(3, Math.min(14, slot * (n > 12 ? 0.56 : 0.42)));
  const y = (v) => T + ph - (v / max) * ph;
  const avg = d.values.reduce((a, b) => a + b, 0) / n;
  const peak = d.values.indexOf(Math.max(...d.values));

  const grid = [0, max / 2, max]
    .map(
      (t) => `<line x1="${L}" x2="${W}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="t-grid ${t === 0 ? 't-grid--base' : ''}"/>
        <text x="${L - 5}" y="${(y(t) + 3.5).toFixed(1)}" class="t-ytick">${t}</text>`
    )
    .join('');

  const bars = d.values
    .map((v, i) => {
      const c = d.crit[i] || 0;
      const x = L + i * slot + (slot - bw) / 2;
      const r = Math.min(bw / 2, 3);
      const hTot = Math.max(v ? 2 : 0, (v / max) * ph);
      const hCrit = v ? (c / v) * hTot : 0;
      const yTop = T + ph - hTot;
      const cur = i === d.current ? ' is-cur' : '';
      return `<g class="t-bar${cur}" data-i="${i}">
          <rect x="${(L + i * slot).toFixed(1)}" y="${T}" width="${slot.toFixed(1)}" height="${ph}" class="t-hit"/>
          ${v ? `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${bw.toFixed(1)}" height="${hTot.toFixed(1)}" rx="${r}" class="t-norm"/>` : `<rect x="${x.toFixed(1)}" y="${(T + ph - 1.5).toFixed(1)}" width="${bw.toFixed(1)}" height="1.5" class="t-zero"/>`}
          ${hCrit > 0 ? `<rect x="${x.toFixed(1)}" y="${(T + ph - hCrit).toFixed(1)}" width="${bw.toFixed(1)}" height="${hCrit.toFixed(1)}" rx="${Math.min(r, hCrit / 2).toFixed(1)}" class="t-crit"/>` : ''}
        </g>`;
    })
    .join('');

  const px = L + peak * slot + slot / 2;
  const pv = d.values[peak];
  const pill = `<g class="t-peak">
      <rect x="${(px - 13).toFixed(1)}" y="${(y(pv) - 15).toFixed(1)}" width="26" height="12" rx="6"/>
      <text x="${px.toFixed(1)}" y="${(y(pv) - 6.5).toFixed(1)}">${pv}</text>
    </g>`;
  const ay = y(avg);
  const avgLine = `<line x1="${L}" x2="${W}" y1="${ay.toFixed(1)}" y2="${ay.toFixed(1)}" class="t-avg"/>
    <text x="${W}" y="${(ay - 3).toFixed(1)}" class="t-avg__txt">均 ${avg.toFixed(1)}</text>`;

  return `<svg viewBox="0 0 ${W} ${H}" class="trend-svg">${grid}${bars}${avgLine}${pill}</svg>`;
}

/** 设备状态环形图 */
function donutSvg(counts) {
  const R = 40;
  const C = 2 * Math.PI * R;
  const total = counts.total || 1;
  const gap = counts.total && STATE_GROUPS.filter((g) => counts[g.key]).length > 1 ? 2.2 : 0;
  let off = 0;
  const segs = STATE_GROUPS.filter((g) => counts[g.key])
    .map((g) => {
      const len = (counts[g.key] / total) * C;
      const seg = `<circle cx="50" cy="50" r="${R}" class="dn-seg dn-seg--${g.key}" stroke-dasharray="${Math.max(0.01, len - gap).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"/>`;
      off += len;
      return seg;
    })
    .join('');
  return `<svg viewBox="0 0 100 100" class="donut-svg">
      <circle cx="50" cy="50" r="${R}" class="dn-track"/>
      <g transform="rotate(-90 50 50)">${segs}</g>
      <text x="50" y="49" class="dn-num">${counts.total}</text>
      <text x="50" y="63" class="dn-sub">路设备</text>
    </svg>`;
}

/** 分段进度条 */
function segBar(done, total, segments = 40) {
  const on = Math.round((done / Math.max(1, total)) * segments);
  return Array.from({ length: segments }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('');
}

function compassSvg() {
  const ticks = [];
  for (let a = 0; a < 360; a += 10) {
    const major = a % 90 === 0;
    const mid = a % 30 === 0;
    const r1 = 84;
    const r2 = major ? 74 : mid ? 77 : 80;
    const rad = ((a - 90) * Math.PI) / 180;
    ticks.push(
      `<line x1="${(100 + Math.cos(rad) * r1).toFixed(1)}" y1="${(100 + Math.sin(rad) * r1).toFixed(1)}" x2="${(100 + Math.cos(rad) * r2).toFixed(1)}" y2="${(100 + Math.sin(rad) * r2).toFixed(1)}" class="tick ${major ? 'tick--major' : ''}"/>`
    );
  }
  const labels = [
    ['N', 0],
    ['E', 90],
    ['S', 180],
    ['W', 270],
  ]
    .map(([t, a]) => {
      const rad = ((a - 90) * Math.PI) / 180;
      return `<text x="${(100 + Math.cos(rad) * 62).toFixed(1)}" y="${(100 + Math.sin(rad) * 62 + 4).toFixed(1)}" class="clabel ${t === 'N' ? 'clabel--n' : ''}">${t}</text>`;
    })
    .join('');
  return `<svg viewBox="0 0 200 200" class="compass-svg">
      <circle cx="100" cy="100" r="92" class="c-ring"/>
      <circle cx="100" cy="100" r="44" class="c-core"/>
      ${ticks.join('')}
      ${labels}
      <circle cx="100" cy="100" r="88" class="c-progress" data-ref="cProgress" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 100 100)"/>
      <g class="c-needle" data-ref="cNeedle">
        <line x1="100" y1="54" x2="100" y2="22" class="c-needle__line"/>
        <circle cx="100" cy="18" r="7" class="c-needle__dot"/>
      </g>
      <text x="100" y="98" class="c-deg" data-ref="cDeg">—</text>
      <text x="100" y="116" class="c-dir" data-ref="cDir">待命</text>
    </svg>`;
}

/* ================================================================== */

export function mountHud(root, api, { setPreviewRectProvider } = {}) {
  if (!root) return { tick() {}, dispose() {} };
  registerHudIcons();
  document.documentElement.classList.add('sl-theme-light');
  document.body.classList.add('hud-on');

  const hud = el(`
    <div class="hud" data-mode="overview">
      <!-- ============ 顶栏 ============ -->
      <div class="brand glass">
        <svg class="brand__mark" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 3l11 6.3v13.4L16 29 5 22.7V9.3z" fill="none" stroke="currentColor" stroke-width="2"/>
          <path d="M16 9l5.6 3.2v6.6L16 22l-5.6-3.2v-6.6z" fill="currentColor"/>
        </svg>
        <div class="brand__text">
          <div class="brand__title">IOPLY 安全巡检</div>
          <div class="brand__sub">溧阳 · 长三角物理研究中心</div>
        </div>
      </div>

      <sl-radio-group class="modes glass" value="overview" data-ref="modes" size="small">
        ${MODES.map((m) => `<sl-radio-button value="${m.key}" pill><sl-icon slot="prefix" name="${m.icon}"></sl-icon>${m.label}</sl-radio-button>`).join('')}
      </sl-radio-group>

      <div class="top-right">
        <div class="weather glass">
          <span class="wx"><sl-icon name="cloud-sun"></sl-icon><b>${DEMO_WEATHER.temp}</b><span>${DEMO_WEATHER.sky}</span></span>
          <span class="wx-sep"></span>
          <span class="wx"><sl-icon name="wind"></sl-icon><span>${DEMO_WEATHER.wind}</span></span>
          <span class="wx-sep"></span>
          <span class="wx"><sl-icon name="droplet"></sl-icon><span>${DEMO_WEATHER.humidity}</span></span>
          <span class="wx-sep"></span>
          <span class="wx wx--clock" data-ref="clock">--:--:--</span>
        </div>
        <div class="account glass">
          <span class="bell">
            <sl-icon-button name="bell" label="告警" data-ref="bell"></sl-icon-button>
            <span class="bell__dot" data-ref="bellDot"></span>
          </span>
          <sl-avatar initials="巡" label="值班员"></sl-avatar>
        </div>
      </div>

      <!-- ============ 左列：状态 → 事件 → 趋势 ============ -->
      <aside class="col-left">
        <section class="card glass status-card" data-ref="statusCard">
          <header class="card__head">
            <span class="eyebrow">园区安防</span>
            <span class="live"><span class="live__dot"></span>实时</span>
          </header>
          <div class="status-line">
            <span class="status-icon" data-ref="statusIcon"><sl-icon name="shield-check"></sl-icon></span>
            <div class="status-text">
              <div class="status-title" data-ref="statusTitle">园区运行正常</div>
              <div class="status-sub"><span data-ref="kTotal">16</span> 路摄像头 · 在线率 <b data-ref="kOnlineRate">100</b>% · NVR 3/3</div>
            </div>
          </div>
          <div class="tiles">
            <div class="tile"><span class="tile__k"><i class="sw sw--ok"></i>在线</span><b data-ref="kOnline">0</b></div>
            <div class="tile tile--alarm" data-ref="tileAlarm"><span class="tile__k"><i class="sw sw--crit"></i>告警</span><b data-ref="kAlarm">0</b></div>
            <div class="tile"><span class="tile__k"><i class="sw sw--off"></i>离线</span><b data-ref="kOff">0</b></div>
          </div>
        </section>

        <section class="card glass card--grow">
          <header class="card__head">
            <span class="eyebrow">实时事件</span>
            <span class="ev-pending" data-ref="evPending"></span>
          </header>
          <ul class="events" data-ref="events"></ul>
        </section>

        <section class="card glass trend-card">
          <header class="card__head">
            <div class="trend-head">
              <span class="eyebrow">告警趋势</span>
              <span class="trend-total" data-ref="tTotal">0</span>
              <span class="delta" data-ref="tDelta"></span>
            </div>
            <sl-radio-group size="small" value="7d" data-ref="trendRange" class="seg">
              <sl-radio-button value="24h">24h</sl-radio-button>
              <sl-radio-button value="7d">7 天</sl-radio-button>
            </sl-radio-group>
          </header>
          <div class="trend" data-ref="trend"></div>
          <div class="trend-axis" data-ref="trendAxis"></div>
          <div class="trend-legend" data-ref="tLegend"></div>
        </section>
      </aside>

      <!-- ============ 右列：上下文面板 ============ -->
      <aside class="col-right">
        <!-- 总览：运行统计 -->
        <section class="card glass panel stats" data-panel="overview">
          <header class="card__head">
            <span class="eyebrow">运行统计</span>
            <span class="stats-head-r">
              <span class="muted small">今日 00:00 起</span>
              <sl-icon-button name="dash-lg" label="收起" class="panel-min" data-ref="statsMin"></sl-icon-button>
            </span>
          </header>

          <div class="st-block">
            <div class="st-title">设备状态分布</div>
            <div class="donut-row">
              <div class="donut" data-ref="donut"></div>
              <ul class="dn-legend" data-ref="dnLegend"></ul>
            </div>
          </div>

          <div class="st-block">
            <div class="st-title">今日巡检完成率<span class="muted small" data-ref="patrolMeta"></span></div>
            <div class="goal"><b data-ref="patrolPct">0</b><small>%</small></div>
            <div class="segbar" data-ref="patrolBar"></div>
            <div class="st-hint" data-ref="patrolHint"></div>
          </div>

          <div class="st-block st-block--table">
            <div class="st-title">核心指标</div>
            <table class="kpi">
              <thead><tr><th>指标</th><th>当前</th><th>环比</th><th>状态</th></tr></thead>
              <tbody data-ref="kpiBody"></tbody>
            </table>
          </div>
        </section>

        <!-- 监控 -->
        <section class="panel panel--monitor" data-panel="monitor">
          <div class="detail" data-ref="detail">
            <div class="detail__bg glass" data-ref="detailBg"></div>
            <header class="detail__head">
              <div class="detail__titles">
                <div class="detail__title" data-ref="dTitle"></div>
                <div class="detail__sub" data-ref="dSub"></div>
              </div>
              <sl-icon-button name="x-lg" label="取消选中" data-ref="dClose"></sl-icon-button>
            </header>
            <div class="preview" data-ref="preview">
              <span class="ov ov--tl"><i class="rec"></i>LIVE</span>
              <span class="ov ov--tr" data-ref="dId"></span>
              <span class="ov ov--bl" data-ref="dFovText"></span>
              <span class="ov ov--br" data-ref="dTime"></span>
              <span class="frame frame--tl"></span><span class="frame frame--tr"></span>
              <span class="frame frame--bl"></span><span class="frame frame--br"></span>
            </div>
            <div class="meta">
              <div><span>状态</span><b data-ref="dState"></b></div>
              <div><span>视场角</span><b data-ref="dFov"></b></div>
              <div><span>可视距离</span><b data-ref="dRange"></b></div>
              <div><span>汇聚 NVR</span><b data-ref="dNvr"></b></div>
            </div>
            <div class="actions">
              <sl-button size="small" variant="primary" pill data-ref="dFly"><sl-icon slot="prefix" name="crosshair"></sl-icon>定位设备</sl-button>
              <sl-button size="small" pill data-ref="dFovBtn"><sl-icon slot="prefix" name="cone-striped"></sl-icon><span data-ref="dFovLabel">隐藏视锥</span></sl-button>
            </div>
          </div>
          <div class="empty card glass" data-ref="empty">
            <sl-icon name="camera-video"></sl-icon>
            <b>未选中摄像头</b>
            <span>点击场景定位钉或下方列表查看实时画面</span>
          </div>

          <div class="listcard card glass">
          <div class="list-tools">
            <sl-input size="small" pill placeholder="搜索名称 / 编号" clearable data-ref="search">
              <sl-icon name="search" slot="prefix"></sl-icon>
            </sl-input>
            <div class="chips" data-ref="chips">
              <button class="chip is-on" data-f="all">全部 <em data-c="all"></em></button>
              <button class="chip" data-f="alarm">告警 <em data-c="alarm"></em></button>
              <button class="chip" data-f="outdoor">室外 <em data-c="outdoor"></em></button>
              <button class="chip" data-f="indoor">室内 <em data-c="indoor"></em></button>
            </div>
          </div>
          <ul class="cams" data-ref="camList"></ul>
          </div>
        </section>

        <!-- 巡航 -->
        <section class="card glass panel" data-panel="drone">
          <header class="card__head">
            <span class="eyebrow">无人机环绕巡航</span>
            <span class="status" data-ref="droneStatus"></span>
          </header>
          <div class="compass">${compassSvg()}</div>
          <div class="drone-stats">
            <div><span>圈数</span><b data-ref="droneLaps">0</b></div>
            <div><span>航高</span><b data-ref="droneAlt">175 m</b></div>
            <div><span>半径</span><b data-ref="droneRad">360 m</b></div>
          </div>
          <sl-button variant="primary" pill class="drone-btn" data-ref="droneBtn"></sl-button>
          <div class="sliders">
            <div class="slider">
              <div class="slider__head"><span>一圈用时</span><b data-ref="vSpeed">60 s</b></div>
              <sl-range min="30" max="120" step="5" value="60" data-ref="rSpeed"></sl-range>
            </div>
            <div class="slider">
              <div class="slider__head"><span>飞行高度</span><b data-ref="vHeight">175 m</b></div>
              <sl-range min="110" max="320" step="10" value="175" data-ref="rHeight"></sl-range>
            </div>
            <div class="slider">
              <div class="slider__head"><span>环绕半径</span><b data-ref="vRadius">360 m</b></div>
              <sl-range min="260" max="520" step="10" value="360" data-ref="rRadius"></sl-range>
            </div>
          </div>
          <div class="seg-row">
            <span class="muted small">方向</span>
            <sl-radio-group size="small" value="ccw" data-ref="droneDir" class="seg">
              <sl-radio-button value="ccw">逆时针</sl-radio-button>
              <sl-radio-button value="cw">顺时针</sl-radio-button>
            </sl-radio-group>
          </div>
          <div class="hint"><sl-icon name="crosshair"></sl-icon>拖拽画面或按 Esc 随时退出巡航</div>
        </section>

        <!-- 楼层 -->
        <section class="card glass panel" data-panel="floors">
          <header class="card__head">
            <span class="eyebrow">楼层分层</span>
            <label class="inline-switch">拆层展开 <sl-switch size="small" data-ref="tgExplode"></sl-switch></label>
          </header>
          <div class="stack" data-ref="stack"></div>
          <div class="hint"><sl-icon name="layers"></sl-icon>选择楼层后，上部楼层剖切隐藏，露出该层室内</div>
        </section>
      </aside>

      <!-- ============ 地图工具 ============ -->
      <nav class="tools glass">
        <sl-tooltip content="复位视角（指北）" placement="left"><button class="north" data-act="reset" aria-label="复位视角"><svg viewBox="0 0 24 24" data-ref="northNeedle"><path d="M12 3l4 9h-8z" class="n-n"/><path d="M12 21l-4-9h8z" class="n-s"/></svg></button></sl-tooltip>
        <i class="tools__sep"></i>
        <sl-tooltip content="放大" placement="left"><sl-icon-button name="plus-lg" label="放大" data-act="zoomIn"></sl-icon-button></sl-tooltip>
        <sl-tooltip content="缩小" placement="left"><sl-icon-button name="dash-lg" label="缩小" data-act="zoomOut"></sl-icon-button></sl-tooltip>
        <i class="tools__sep"></i>
        <sl-tooltip content="图层" placement="left"><sl-icon-button name="layers" label="图层" data-act="layers" data-ref="layersBtn"></sl-icon-button></sl-tooltip>
        <sl-tooltip content="运行统计" placement="left"><sl-icon-button name="bar-chart-line" label="运行统计" data-act="stats" data-ref="statsBtn"></sl-icon-button></sl-tooltip>
        <sl-tooltip content="昼 / 夜（N）" placement="left"><sl-icon-button name="moon-stars" label="昼夜" data-act="daynight"></sl-icon-button></sl-tooltip>
        <sl-tooltip content="专注场景（H）" placement="left"><sl-icon-button name="eye" label="专注场景" data-act="focus"></sl-icon-button></sl-tooltip>
        <sl-tooltip content="全屏" placement="left"><sl-icon-button name="arrows-fullscreen" label="全屏" data-act="fullscreen"></sl-icon-button></sl-tooltip>
      </nav>

      <!-- 图层浮层 -->
      <section class="layers-pop glass" data-ref="layersPop">
        <header class="card__head"><span class="eyebrow">图层</span><sl-icon-button name="x-lg" label="关闭" data-ref="layersClose"></sl-icon-button></header>
        <div class="layers">
          <label class="layer">
            <span class="layer__icon"><sl-icon name="pin-map"></sl-icon></span>
            <span class="layer__text"><b>摄像头点位</b><small>16 路设备定位钉</small></span>
            <sl-switch size="small" checked data-ref="tgMarkers"></sl-switch>
          </label>
          <label class="layer">
            <span class="layer__icon"><sl-icon name="cone-striped"></sl-icon></span>
            <span class="layer__text"><b>全部视锥</b><small>视场范围与地面覆盖区</small></span>
            <sl-switch size="small" data-ref="tgFov"></sl-switch>
          </label>
          <label class="layer">
            <span class="layer__icon"><sl-icon name="bounding-box"></sl-icon></span>
            <span class="layer__text"><b>安全防区</b><small>危化 · 消防 · 临水 · 禁区</small></span>
            <sl-switch size="small" data-ref="tgZones"></sl-switch>
          </label>
        </div>
      </section>

      <!-- ============ 底部：点位筛选（点击切换显示）============ -->
      <footer class="legend-bar glass" data-ref="legend">
        <span class="lg-title">点位</span>
        ${STATE_GROUPS.map((g) => `<button class="lgf" data-g="${g.key}" aria-pressed="true" title="点击隐藏 / 显示${g.label}点位"><i class="sw sw--${g.sw}"></i>${g.label}<em data-c="${g.key}">0</em></button>`).join('')}
        <span class="lg-sep"></span>
        <button class="lgf lgf--cluster is-on" data-ref="clusterBtn" aria-pressed="true" title="相邻点位合并显示"><sl-icon name="bounding-box"></sl-icon>聚合</button>
        <span class="lg-sep"></span>
        <span class="lg lg--floor" data-ref="sbFloor">整楼</span>
        <span class="lg lg--orbit"><i class="live__dot"></i>巡航中</span>
      </footer>

      <div class="clusters" data-ref="clusters"></div>
      <div class="cluster-pop glass" data-ref="clusterPop"></div>

      <button class="focus-exit glass" data-act="focus" data-ref="focusExit"><sl-icon name="eye"></sl-icon>显示面板 · H</button>

      <div class="pin-label" data-ref="pinLabel"><div class="pl"><b></b><span></span></div></div>
      <div class="floor-tags" data-ref="floorTags"></div>
    </div>
  `);
  root.appendChild(hud);

  const ref = {};
  hud.querySelectorAll('[data-ref]').forEach((n) => {
    ref[n.dataset.ref] = n;
  });

  /* ---------------- 模式切换 ---------------- */
  let mode = 'overview';
  function setMode(next) {
    mode = MODES.some((m) => m.key === next) ? next : 'overview';
    hud.dataset.mode = mode;
    if (ref.modes.value !== mode) ref.modes.value = mode;
    syncRightDock();
  }
  ref.modes.addEventListener('sl-change', () => setMode(ref.modes.value));

  /* ---------------- 摄像头数据渲染 ---------------- */
  let filter = 'all';
  let query = '';

  function matchesFilter(c) {
    if (filter === 'alarm') return ALARM_STATES.has(c.state);
    if (filter === 'outdoor') return c.floor === 'outdoor';
    if (filter === 'indoor') return c.floor !== 'outdoor';
    return true;
  }

  function renderAll() {
    const cams = api.listCameras();
    const selected = api.getSelectedCamera();
    const gc = groupCounts(cams);
    camCache = cams;
    const online = gc.online;
    const alarm = gc.alarm;
    const off = gc.off;
    const rate = cams.length ? Math.round(((cams.length - off) / cams.length) * 100) : 0;

    ref.kOnlineRate.textContent = rate;
    const crit = gc.crit;
    const level = crit ? 'crit' : alarm ? 'warn' : off ? 'off' : 'ok';
    ref.statusCard.dataset.level = level;
    ref.statusTitle.textContent = alarm ? `${alarm} 起告警待处置` : off ? `${off} 路设备离线` : '园区运行正常';
    ref.statusIcon.innerHTML = `<sl-icon name="${alarm ? 'exclamation-triangle-fill' : 'shield-check'}"></sl-icon>`;
    ref.tileAlarm.classList.toggle('is-hot', alarm > 0);
    ref.kTotal.textContent = cams.length;
    ref.kOnline.textContent = online;
    ref.kAlarm.textContent = alarm;
    ref.kOff.textContent = off;
    ref.bellDot.style.display = alarm ? '' : 'none';
    ref.legend.querySelectorAll('em[data-c]').forEach((n) => {
      n.textContent = gc[n.dataset.c];
    });
    renderStats(gc);

    const counts = {
      all: cams.length,
      alarm,
      outdoor: cams.filter((c) => c.floor === 'outdoor').length,
      indoor: cams.filter((c) => c.floor !== 'outdoor').length,
    };
    ref.chips.querySelectorAll('em').forEach((n) => {
      n.textContent = counts[n.dataset.c];
    });

    const q = query.trim().toLowerCase();
    const shown = cams
      .filter((c) => matchesFilter(c) && (!q || c.id.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)))
      .sort((a, b) => Number(ALARM_STATES.has(b.state)) - Number(ALARM_STATES.has(a.state)));
    ref.camList.innerHTML = shown.length
      ? shown
          .map((c) => {
            const meta = STATE_META[c.state] || STATE_META.online;
            return `<li class="cam ${c.id === selected ? 'is-active' : ''}" data-id="${c.id}">
              <span class="cam__badge tone-${meta.tone}"><sl-icon name="camera-video"></sl-icon></span>
              <span class="cam__text">
                <span class="cam__name">${esc(c.name)}</span>
                <span class="cam__sub">${c.id} · ${FLOOR_LABEL[c.floor] || c.floor} · ${c.type === 'dome' ? '球机' : '枪机'}${c.source === 'component' ? '<em class="new">新增</em>' : ''}</span>
              </span>
              <span class="state tone-${meta.tone}"><i></i>${meta.label}</span>
            </li>`;
          })
          .join('')
      : '<li class="cams__empty">没有匹配的摄像头</li>';

    requestAnimationFrame(() => {
      const act = ref.camList.querySelector('.cam.is-active');
      if (!act) return;
      const lr = ref.camList.getBoundingClientRect();
      const ar = act.getBoundingClientRect();
      if (ar.top < lr.top) ref.camList.scrollTop += ar.top - lr.top - 4;
      else if (ar.bottom > lr.bottom) ref.camList.scrollTop += ar.bottom - lr.bottom + 4;
    });

    renderEvents(cams);
    renderDetail(cams, selected);
    renderStack(cams);
  }

  ref.camList.addEventListener('click', (e) => {
    const li = e.target.closest('.cam');
    if (li) api.selectCamera(li.dataset.id, { fly: true });
  });
  ref.chips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    filter = b.dataset.f;
    ref.chips.querySelectorAll('.chip').forEach((n) => n.classList.toggle('is-on', n === b));
    renderAll();
  });
  ref.search.addEventListener('sl-input', () => {
    query = ref.search.value || '';
    renderAll();
  });
  ref.search.addEventListener('sl-clear', () => {
    query = '';
    renderAll();
  });

  /* ---------------- 事件流 ---------------- */
  function renderEvents(cams) {
    const byId = new Map(cams.map((c) => [c.id, c]));
    const demoByCam = new Map(DEMO_EVENTS.map((e) => [e.cam, e]));
    const rank = { alarm_critical: 0, alarm_order: 1, tamper: 2 };
    // 待处置 = 当前处于告警态的设备（与状态卡、图例计数同一口径）；其余为已处置历史
    const live = cams
      .filter((c) => ALARM_STATES.has(c.state))
      .sort((a, b) => rank[a.state] - rank[b.state])
      .map((c) => ({
        cam: c.id,
        title: demoByCam.get(c.id)?.title || `${STATE_META[c.state].label}告警 · 设备上报`,
        level: c.state === 'alarm_critical' ? 'crit' : c.state === 'tamper' ? 'tamper' : 'warn',
        tag: STATE_META[c.state].label,
        mins: demoByCam.get(c.id)?.mins ?? 0,
      }));
    const history = DEMO_EVENTS.filter((e) => !live.some((l) => l.cam === e.cam)).map((e) => ({ ...e, level: 'done', tag: '已处置' }));
    const list = [...live, ...history].slice(0, 8);
    ref.evPending.innerHTML = live.length ? `<b>${live.length}</b> 待处置` : '<span class="muted">无待处置</span>';
    ref.evPending.classList.toggle('is-hot', live.length > 0);
    ref.events.innerHTML = list
      .map(
        (e) => `<li class="ev ev--${e.level}" data-id="${e.cam}">
          <i class="ev__bar"></i>
          <span class="ev__text">
            <b>${esc(e.title)}</b>
            <span>${e.cam} · ${esc(byId.get(e.cam)?.name?.slice(0, 12) || '')}</span>
          </span>
          <span class="ev__side">
            <em class="ev__tag">${e.tag}</em>
            <time>${e.mins === 0 ? '刚刚' : e.mins < 60 ? `${e.mins} 分钟前` : `${Math.floor(e.mins / 60)} 小时前`}</time>
          </span>
        </li>`
      )
      .join('');
  }

  /* ---------------- 运行统计 ---------------- */
  function renderStats(gc) {
    ref.donut.innerHTML = donutSvg(gc);
    ref.dnLegend.innerHTML = STATE_GROUPS.map((g) => {
      const pct = gc.total ? Math.round((gc[g.key] / gc.total) * 100) : 0;
      return `<li class="${gc[g.key] ? '' : 'is-zero'}"><i class="sw sw--${g.sw}"></i><span>${g.label}</span><b>${gc[g.key]}</b><em>${pct}%</em></li>`;
    }).join('');
    const p = DEMO_PATROL;
    const pct = Math.round((p.done / p.total) * 100);
    ref.patrolPct.textContent = pct;
    ref.patrolMeta.textContent = `${p.done} / ${p.total} 点位`;
    ref.patrolBar.innerHTML = segBar(p.done, p.total);
    ref.patrolHint.textContent = `还剩 ${p.total - p.done} 个点位，预计 ${p.eta} 完成`;
    ref.kpiBody.innerHTML = DEMO_KPI.map((k) => {
      const good = k.lowerBetter ? k.d < 0 : k.d > 0;
      return `<tr><td>${k.k}</td><td>${k.v}</td><td class="${good ? 'up' : 'down'}">${k.d > 0 ? '+' : ''}${k.d}%</td><td><span class="kst kst--${k.tone}">${k.s}</span></td></tr>`;
    }).join('');
  }

  ref.events.addEventListener('click', (e) => {
    const li = e.target.closest('.ev');
    if (li) api.selectCamera(li.dataset.id, { fly: true });
  });

  /* ---------------- 告警趋势 ---------------- */
  function renderTrend() {
    const key = ref.trendRange.value in DEMO_TREND ? ref.trendRange.value : '7d';
    const d = DEMO_TREND[key];
    const total = d.values.reduce((x, y) => x + y, 0);
    const crit = d.crit.reduce((x, y) => x + y, 0);
    ref.trend.innerHTML = `${trendSvg(d)}<div class="t-tip" data-ref="tTip"></div>`;
    ref.trendAxis.style.gridTemplateColumns = `repeat(${d.values.length}, 1fr)`;
    ref.trendAxis.innerHTML = d.values.map((_, i) => `<span class="${i === d.current ? 'is-cur' : ''}">${d.tick(i)}</span>`).join('');
    ref.tTotal.innerHTML = `${total}<small>起</small>`;
    ref.tDelta.className = `delta ${d.delta > 0 ? 'delta--up' : 'delta--down'}`;
    ref.tDelta.textContent = `${d.delta > 0 ? '↑' : '↓'}${Math.abs(d.delta)}%`;
    ref.tLegend.innerHTML = `<span><i class="tl tl--norm"></i>一般 ${total - crit}</span><span><i class="tl tl--crit"></i>紧急 ${crit}</span><span><i class="tl tl--avg"></i>均值</span>`;
    const tip = ref.trend.querySelector('.t-tip');
    ref.trend.querySelectorAll('.t-bar').forEach((g) => {
      g.addEventListener('mouseenter', () => {
        const i = Number(g.dataset.i);
        const box = ref.trend.getBoundingClientRect();
        const r = g.querySelector('.t-hit').getBoundingClientRect();
        tip.innerHTML = `<b>${d.labels[i]}</b>${d.values[i]} 起<span>紧急 ${d.crit[i]} · 一般 ${d.values[i] - d.crit[i]}</span>`;
        tip.style.left = `${r.left - box.left + r.width / 2}px`;
        tip.classList.add('is-on');
      });
      g.addEventListener('mouseleave', () => tip.classList.remove('is-on'));
    });
  }
  ref.trendRange.addEventListener('sl-change', renderTrend);
  ref.statusCard.addEventListener('click', () => {
    const hot = api.listCameras().find((c) => ALARM_STATES.has(c.state));
    if (hot) api.selectCamera(hot.id, { fly: true });
  });

  /* ---------------- 图层 ---------------- */
  ref.tgMarkers.addEventListener('sl-change', () => api.setMarkersVisible(ref.tgMarkers.checked));
  ref.tgFov.addEventListener('sl-change', () => api.setFovMode(ref.tgFov.checked ? 'all' : 'selected'));
  ref.tgZones.addEventListener('sl-change', () => api.setLayerVisible('safetyZones', ref.tgZones.checked));

  /* ---------------- 详情 + 画中画 ---------------- */
  function renderDetail(cams, selected) {
    const cam = selected && cams.find((c) => c.id === selected);
    ref.detail.hidden = !cam;
    ref.empty.hidden = Boolean(cam);
    if (!cam) return;
    const meta = STATE_META[cam.state] || STATE_META.online;
    ref.dTitle.textContent = cam.name;
    ref.dSub.textContent = `${cam.id} · ${FLOOR_LABEL[cam.floor] || cam.floor} · ${cam.type === 'dome' ? '球机' : '枪机'}`;
    ref.dId.textContent = cam.id;
    ref.dFovText.textContent = `FOV ${cam.fovDeg}° · ${cam.range} m`;
    ref.dState.innerHTML = `<span class="state tone-${meta.tone}"><i></i>${meta.label}</span>`;
    ref.dFov.textContent = `${cam.fovDeg}°`;
    ref.dRange.textContent = `${cam.range} m`;
    ref.dNvr.textContent = cam.nvrId || '—';
    ref.dFovLabel.textContent = api.getCatalog().state.fovMode === 'none' ? '显示视锥' : '隐藏视锥';
  }
  ref.dClose.addEventListener('click', () => api.selectCamera(null));
  ref.dFly.addEventListener('click', () => {
    const id = api.getSelectedCamera();
    if (id) api.flyToCamera(id);
  });
  ref.dFovBtn.addEventListener('click', () => {
    const cur = api.getCatalog().state.fovMode;
    api.setFovMode(cur === 'none' ? 'selected' : 'none');
    ref.tgFov.checked = false;
    renderAll();
  });

  // 磨砂背景在画中画区域挖空，让 WebGL 实时取景透出（backdrop-filter 无法局部豁免，只能遮罩）
  let lastHole = '';
  function syncPreviewHole() {
    const card = ref.detail.getBoundingClientRect();
    const r = ref.preview.getBoundingClientRect();
    const x = r.left - card.left;
    const y = r.top - card.top;
    const key = `${x}|${y}|${r.width}|${r.height}`;
    if (key === lastHole) return;
    lastHole = key;
    const s = ref.detailBg.style;
    const img = 'linear-gradient(#000 0 0), linear-gradient(#000 0 0)';
    s.webkitMaskImage = img;
    s.maskImage = img;
    s.webkitMaskSize = s.maskSize = `100% 100%, ${r.width}px ${r.height}px`;
    s.webkitMaskPosition = s.maskPosition = `0 0, ${x}px ${y}px`;
    s.webkitMaskRepeat = s.maskRepeat = 'no-repeat';
    s.webkitMaskComposite = 'xor';
    s.maskComposite = 'exclude';
  }

  setPreviewRectProvider?.(() => {
    if (mode !== 'monitor' || ref.detail.hidden) return null;
    const r = ref.preview.getBoundingClientRect();
    if (r.width < 8) return null;
    syncPreviewHole();
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  });

  /* ---------------- 巡航 ---------------- */
  let laps = 0;
  let sweep = 0;
  let lastH = null;
  const droneParams = () => ({
    periodSec: Number(ref.rSpeed.value),
    height: Number(ref.rHeight.value),
    radius: Number(ref.rRadius.value),
    clockwise: ref.droneDir.value === 'cw',
  });
  function setDroneUi(active) {
    ref.droneBtn.innerHTML = active
      ? '<sl-icon slot="prefix" name="stop-fill"></sl-icon>结束巡航'
      : '<sl-icon slot="prefix" name="play-fill"></sl-icon>开始环绕巡航';
    ref.droneBtn.variant = active ? 'default' : 'primary';
    ref.droneStatus.innerHTML = active
      ? '<span class="pillstate pillstate--on"><i class="live__dot"></i>巡航中</span>'
      : '<span class="pillstate">待命</span>';
    hud.classList.toggle('is-orbiting', active);
    if (!active) {
      ref.cDir.textContent = '待命';
    }
  }
  function startDrone() {
    laps = 0;
    sweep = 0;
    lastH = null;
    ref.droneLaps.textContent = '0';
    api.startDroneOrbit(droneParams());
  }
  ref.droneBtn.addEventListener('click', () => (api.isDroneOrbiting() ? api.stopDroneOrbit() : startDrone()));
  const onRange = () => {
    const p = droneParams();
    ref.vSpeed.textContent = `${p.periodSec} s`;
    ref.vHeight.textContent = ref.droneAlt.textContent = `${p.height} m`;
    ref.vRadius.textContent = ref.droneRad.textContent = `${p.radius} m`;
    api.setDroneOrbitParams(p);
  };
  ref.rSpeed.tooltipFormatter = (v) => `${v} 秒/圈`;
  ref.rHeight.tooltipFormatter = (v) => `${v} m`;
  ref.rRadius.tooltipFormatter = (v) => `${v} m`;
  [ref.rSpeed, ref.rHeight, ref.rRadius].forEach((r) => r.addEventListener('sl-input', onRange));
  ref.droneDir.addEventListener('sl-change', () => {
    if (api.isDroneOrbiting()) startDrone();
  });

  /* ---------------- 楼层 ---------------- */
  function renderStack(cams) {
    const view = api.getFloorView();
    const count = (k) => (k === 'all' ? cams.length : k === 'roof' ? 0 : cams.filter((c) => c.floor === k).length);
    ref.stack.innerHTML = FLOOR_STACK.map(
      (f) => `<button class="floor ${view === f.key ? 'is-on' : ''} ${f.key === 'all' ? 'floor--all' : ''}" data-k="${f.key}">
        <span class="floor__name">${f.name}</span>
        <span class="floor__desc">${f.desc}</span>
        <span class="floor__cnt"><sl-icon name="camera-video"></sl-icon>${count(f.key)}</span>
      </button>`
    ).join('');
  }
  ref.stack.addEventListener('click', (e) => {
    const b = e.target.closest('.floor');
    if (b) api.setFloorView(b.dataset.k, { fly: true });
  });
  ref.tgExplode.addEventListener('sl-change', () => api.setExploded(ref.tgExplode.checked));

  /* ---------------- 工具 ---------------- */
  function setLayersOpen(open) {
    hud.classList.toggle('layers-open', open);
  }
  function toggleFocus(force) {
    const on = typeof force === 'boolean' ? force : !hud.classList.contains('is-focus');
    hud.classList.toggle('is-focus', on);
    if (on) setLayersOpen(false);
    syncRightDock();
  }
  // 运行统计面板可收起；收起后工具栏自动吸附到右边缘
  function setStatsHidden(hidden) {
    hud.classList.toggle('stats-hidden', hidden);
    ref.statsBtn.classList.toggle('is-active', !hidden);
    try {
      localStorage.setItem('iopl.statsHidden', hidden ? '1' : '0');
    } catch {}
    syncRightDock();
  }
  ref.statsMin.addEventListener('click', () => setStatsHidden(true));
  ref.layersClose.addEventListener('click', () => setLayersOpen(false));
  ref.focusExit.addEventListener('click', () => toggleFocus(false));
  hud.querySelector('.tools').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'layers') return setLayersOpen(!hud.classList.contains('layers-open'));
    if (act === 'focus') return toggleFocus();
    if (act === 'stats') {
      if (mode !== 'overview') setMode('overview');
      return setStatsHidden(!hud.classList.contains('stats-hidden'));
    }
    if (act === 'zoomIn') api.zoomBy(0.72);
    else if (act === 'zoomOut') api.zoomBy(1.38);
    else if (act === 'reset') api.resetView();
    else if (act === 'daynight') api.setLightingMode(api.getLightingMode() === 'night' ? 'day' : 'night');
    else if (act === 'fullscreen') {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.();
    }
  });
  const syncLighting = (m) => {
    const night = m === 'night';
    hud.querySelector('[data-act="daynight"]').name = night ? 'sun' : 'moon-stars';
    hud.dataset.light = night ? 'night' : m === 'dusk' ? 'dusk' : 'day';
  };
  // 面板主题：默认深色玻璃 + 白字（高对比）；?theme=light 恢复乳白玻璃，白天亮色、夜间自动转深
  const themeParam = new URLSearchParams(location.search).get('theme');
  const syncTheme = () => {
    hud.dataset.theme = themeParam === 'light' && hud.dataset.light !== 'night' ? 'light' : 'dark';
  };
  new MutationObserver(syncTheme).observe(hud, { attributes: true, attributeFilter: ['data-light'] });
  syncTheme();
  const onFs = () => {
    const b = hud.querySelector('[data-act="fullscreen"]');
    if (b) b.name = document.fullscreenElement ? 'fullscreen-exit' : 'arrows-fullscreen';
  };
  document.addEventListener('fullscreenchange', onFs);

  const onKey = (e) => {
    const tag = e.target?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable || tag === 'SL-INPUT';
    if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'h' || e.key === 'H')) {
      toggleFocus();
      return;
    }
    if (e.key !== 'Escape') return;
    if (hud.classList.contains('layers-open')) return setLayersOpen(false);
    if (popIdx >= 0) return closeClusterPop();
    if (api.isDroneOrbiting()) api.stopDroneOrbit();
    else if (api.getSelectedCamera()) api.selectCamera(null);
  };
  window.addEventListener('keydown', onKey);

  /* ---------------- 点位筛选（底部图例）---------------- */
  const hiddenGroups = new Set();
  function applyLegendFilter() {
    const states = STATE_GROUPS.filter((g) => hiddenGroups.has(g.key)).flatMap((g) => g.states);
    api.setMarkerStateFilter(states);
    ref.legend.querySelectorAll('.lgf[data-g]').forEach((b) => {
      const off = hiddenGroups.has(b.dataset.g);
      b.classList.toggle('is-off', off);
      b.setAttribute('aria-pressed', String(!off));
    });
    clusterDirty = true;
  }
  ref.legend.addEventListener('click', (e) => {
    const b = e.target.closest('.lgf[data-g]');
    if (!b) return;
    const k = b.dataset.g;
    if (hiddenGroups.has(k)) hiddenGroups.delete(k);
    else hiddenGroups.add(k);
    applyLegendFilter();
  });
  ref.clusterBtn.addEventListener('click', () => {
    clusterOn = !clusterOn;
    ref.clusterBtn.classList.toggle('is-on', clusterOn);
    ref.clusterBtn.setAttribute('aria-pressed', String(clusterOn));
    clusterDirty = true;
  });

  /* ---------------- 右侧停靠：有可见大面板时工具栏让位，否则吸附右边缘 ---------------- */
  function syncRightDock() {
    const colRight = hud.querySelector('.col-right');
    let has = false;
    if (!hud.classList.contains('is-focus')) {
      for (const p of colRight.querySelectorAll(':scope > .panel')) {
        if (getComputedStyle(p).display !== 'none' && p.offsetHeight > 0) {
          has = true;
          break;
        }
      }
    }
    if (hud.classList.contains('has-right') !== has) hud.classList.toggle('has-right', has);
  }

  try {
    if (localStorage.getItem('iopl.statsHidden') === '1') hud.classList.add('stats-hidden');
  } catch {}
  ref.statsBtn.classList.toggle('is-active', !hud.classList.contains('stats-hidden'));

  /* ---------------- 点位屏幕聚合 ---------------- */
  // 常规点位的图钉在屏幕上相互压叠时（水滴图钉偏高，按椭圆判定：横向 2.75rem、纵向 3.75rem）合并为聚合气泡；
  // 告警与选中点位永不聚合
  let camCache = [];
  let clusterOn = true;
  let clusterDirty = true;
  let lastClusterAt = 0;
  let lastClusterKey = '';
  let clusters = [];
  let rootPx = 16;
  const readRootPx = () => {
    rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    clusterDirty = true;
  };
  readRootPx();
  window.addEventListener('resize', readRootPx);

  function computeClusters() {
    const sel = api.getSelectedCamera();
    const RX = 2.75 * rootPx;
    const RY = 3.75 * rootPx;
    const near = (a, bx, by) => ((a.x - bx) / RX) ** 2 + ((a.y - by) / RY) ** 2 < 1;
    const pts = [];
    if (clusterOn && ref.tgMarkers.checked) {
      for (const c of camCache) {
        if (ALARM_STATES.has(c.state) || c.id === sel || !api.isMarkerShown(c.id)) continue;
        const sp = api.getScreenPosition(c.id);
        if (!sp.visible) continue;
        pts.push({ id: c.id, x: sp.x, y: sp.y });
      }
    }
    const used = new Set();
    const groups = [];
    for (const p of pts) {
      if (used.has(p.id)) continue;
      const g = [p];
      used.add(p.id);
      let cx = p.x;
      let cy = p.y;
      for (const q of pts) {
        if (used.has(q.id)) continue;
        if (near(q, cx, cy) || g.some((m) => near(q, m.x, m.y))) {
          g.push(q);
          used.add(q.id);
          cx = g.reduce((s, v) => s + v.x, 0) / g.length;
          cy = g.reduce((s, v) => s + v.y, 0) / g.length;
        }
      }
      if (g.length > 1) groups.push(g.map((v) => v.id));
    }
    const ids = groups.flat().sort();
    const key = groups.map((g) => g.slice().sort().join(',')).sort().join('|');
    if (key !== lastClusterKey) {
      lastClusterKey = key;
      api.setClusteredMarkers(ids);
      clusters = groups;
      while (ref.clusters.children.length < clusters.length) {
        const n = el('<button class="cluster"><b></b></button>');
        ref.clusters.appendChild(n);
      }
      [...ref.clusters.children].forEach((n, i) => {
        const g = clusters[i];
        n.style.display = g ? '' : 'none';
        if (!g) return;
        n.dataset.idx = String(i);
        n.querySelector('b').textContent = g.length;
        const anyOff = g.some((id) => camCache.find((c) => c.id === id)?.state !== 'online');
        n.classList.toggle('cluster--mixed', anyOff);
        n.title = `${g.length} 路摄像头：${g.join('、')}`;
      });
      if (popIdx >= 0 && !clusters[popIdx]) closeClusterPop();
    }
  }

  function positionClusters() {
    clusters.forEach((g, i) => {
      const n = ref.clusters.children[i];
      let x = 0;
      let y = 0;
      for (const id of g) {
        const sp = api.getScreenPosition(id);
        x += sp.x;
        y += sp.y;
      }
      x /= g.length;
      y /= g.length;
      n.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      if (i === popIdx) ref.clusterPop.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
  }

  let popIdx = -1;
  function closeClusterPop() {
    popIdx = -1;
    ref.clusterPop.classList.remove('is-on');
  }
  ref.clusters.addEventListener('click', (e) => {
    const n = e.target.closest('.cluster');
    if (!n) return;
    const i = Number(n.dataset.idx);
    if (popIdx === i) return closeClusterPop();
    popIdx = i;
    const g = clusters[i] || [];
    ref.clusterPop.innerHTML = `<header>${g.length} 路摄像头 · 已聚合</header><ul>${g
      .map((id) => {
        const c = camCache.find((x) => x.id === id);
        const meta = STATE_META[c?.state] || STATE_META.online;
        return `<li data-id="${id}"><span class="state tone-${meta.tone}"><i></i></span><b>${id}</b><span>${esc(c?.name || '')}</span></li>`;
      })
      .join('')}</ul>`;
    ref.clusterPop.classList.add('is-on');
  });
  ref.clusterPop.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-id]');
    if (!li) return;
    closeClusterPop();
    api.selectCamera(li.dataset.id, { fly: true });
  });

  /* ---------------- 事件订阅 ---------------- */
  const offs = [
    api.on('select', (id) => {
      if (id) setMode('monitor');
      renderAll();
    }),
    api.on('state', () => {
      clusterDirty = true;
      renderAll();
    }),
    api.on('add', renderAll),
    api.on('remove', renderAll),
    api.on('orbit', ({ active }) => {
      setDroneUi(active);
      if (active) setMode('drone');
    }),
    api.on('floor', (view) => {
      ref.sbFloor.textContent = FLOOR_STACK.find((f) => f.key === view)?.name || '整楼';
      renderAll();
    }),
    api.on('explode', (v) => {
      ref.tgExplode.checked = v;
    }),
    api.on('fovMode', (m) => {
      ref.tgFov.checked = m === 'all';
    }),
    api.on('lighting', syncLighting),
  ];

  renderTrend();
  renderAll();
  setDroneUi(api.isDroneOrbiting());
  syncLighting(api.getLightingMode());
  setMode('overview');

  /* ---------------- 每帧 ---------------- */
  const tagEls = new Map();
  let lastClock = '';
  let lastHeadingTxt = '';

  function updateFloorTags() {
    const anchors = api.getFloorAnchors();
    const f = anchors.length ? anchors[0].explodeFactor : 0;
    const show = f > 0.25;
    ref.floorTags.style.opacity = show ? String(Math.min(1, (f - 0.25) / 0.5)) : '0';
    if (!show) return;
    const view = api.getFloorView();
    const seen = new Set();
    for (const a of anchors) {
      seen.add(a.key);
      let n = tagEls.get(a.key);
      if (!n) {
        n = el('<button class="floor-tag"><b></b><span></span></button>');
        n.addEventListener('click', () => api.setFloorView(a.key));
        ref.floorTags.appendChild(n);
        tagEls.set(a.key, n);
      }
      const sp = api.getScreenPosition(a.position);
      n.style.transform = `translate(${sp.x + 30}px, ${sp.y}px) translate(0, -50%)`;
      n.style.display = sp.visible ? '' : 'none';
      const [k, t] = a.label.split(' ');
      n.querySelector('b').textContent = k;
      n.querySelector('span').textContent = t || '';
      n.classList.toggle('is-on', view === a.key);
    }
    for (const [k, n] of tagEls) if (!seen.has(k)) n.style.display = 'none';
  }

  function updatePinLabel() {
    const id = api.getSelectedCamera();
    if (!id) {
      ref.pinLabel.classList.remove('is-on');
      return;
    }
    const sp = api.getScreenPosition(id);
    const cam = api.listCameras().find((c) => c.id === id);
    if (!cam || !sp.visible) {
      ref.pinLabel.classList.remove('is-on');
      return;
    }
    ref.pinLabel.classList.add('is-on');
    ref.pinLabel.style.transform = `translate(${sp.x}px, ${sp.y}px)`;
    const b = ref.pinLabel.querySelector('b');
    if (b.textContent !== cam.id) {
      b.textContent = cam.id;
      ref.pinLabel.querySelector('span').textContent = cam.name;
    }
  }

  function tick() {
    const now = new Date();
    const clock = now.toLocaleTimeString('zh-CN', { hour12: false });
    if (clock !== lastClock) {
      lastClock = clock;
      ref.clock.textContent = clock;
      if (!ref.detail.hidden) ref.dTime.textContent = `${now.toLocaleDateString('zh-CN')} ${clock}`;
    }

    const h = api.getViewHeading();
    const ht = headingText(h);
    const txt = `${ht.dir} ${ht.deg}°`;
    if (txt !== lastHeadingTxt) {
      lastHeadingTxt = txt;
      ref.northNeedle.style.transform = `rotate(${-h}deg)`;
    }

    if (api.isDroneOrbiting()) {
      ref.cNeedle.setAttribute('transform', `rotate(${h.toFixed(1)} 100 100)`);
      ref.cDeg.textContent = `${ht.deg}°`;
      ref.cDir.textContent = ht.dir;
      if (lastH !== null) {
        let d = h - lastH;
        if (d > 180) d -= 360;
        if (d < -180) d += 360;
        sweep += Math.abs(d);
        const l = Math.floor(sweep / 360);
        if (l !== laps) {
          laps = l;
          ref.droneLaps.textContent = String(l);
        }
        ref.cProgress.setAttribute('stroke-dasharray', `${((sweep % 360) / 3.6).toFixed(2)} 100`);
      }
      lastH = h;
    }

    const nowMs = performance.now();
    if (clusterDirty || nowMs - lastClusterAt > 120) {
      lastClusterAt = nowMs;
      syncRightDock();
      clusterDirty = false;
      computeClusters();
    }
    positionClusters();

    updatePinLabel();
    updateFloorTags();
  }

  return {
    tick,
    dispose() {
      offs.forEach((off) => off());
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
      hud.remove();
      document.body.classList.remove('hud-on');
    },
  };
}
