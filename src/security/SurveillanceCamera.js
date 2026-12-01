import * as THREE from 'three';

/**
 * 可复用安防摄像头组件（点位 Marker + 3D 视锥 Frustum + 地面覆盖投影 Footprint + 可选立杆/壁挂硬件 + 画中画取景相机）
 *
 * 新增摄像头只需一份 spec 即可复用整套组件：
 *   const cam = createSurveillanceCamera({
 *     id: 'CAM-13', name: '北大门主出入口枪机', type: 'bullet',
 *     floor: 'outdoor', isIndoor: false,
 *     position: [x, y, z],     // 镜头光心世界坐标（米）
 *     groundY: 0.07,           // 立杆落地标高 / 视锥地面投影平面
 *     yaw: -2.8, pitch: -0.32, // yaw 0 朝 +Z（南），PI/2 朝 +X（东）；pitch 负值俯视
 *     fovDeg: 62,              // 水平视场角
 *     aspect: 16 / 9, range: 36,
 *     mount: 'pole' | 'wall' | 'ceiling' | 'none',
 *     state: 'online',
 *   });
 *
 * 组件对外只暴露 Object3D 与少量方法，由 SurveillanceSystem 统一编排（爆炸分层、剖切、选中、状态联动）。
 */

export const CAMERA_STATE_STYLES = {
  // 与 HUD 设计令牌一致：中性石墨底 + 电光蓝品牌色，异常态才使用语义色
  online: { color: '#3a3530', label: '在线', fov: '#c8ec34', fovOpacity: 0.15, pulse: false },
  offline: { color: '#8b93a1', label: '离线', fov: '#8b93a1', fovOpacity: 0.06, pulse: false },
  muted: { color: '#aab2bf', label: '静默', fov: '#aab2bf', fovOpacity: 0.08, pulse: false },
  alarm_critical: { color: '#e11d48', label: '紧急告警', fov: '#ff6b6b', fovOpacity: 0.22, pulse: true, speed: 1.6 },
  alarm_order: { color: '#facc15', label: '工单告警', fov: '#facc15', fovOpacity: 0.2, pulse: true, speed: 1.2 },
  tamper: { color: '#a78bfa', label: '遮挡/篡改', fov: '#a78bfa', fovOpacity: 0.2, pulse: true, speed: 2.0 },
};

const STATE_ALIASES = { normal: 'online', alarm: 'alarm_critical' };

export function normalizeCameraState(state) {
  const s = STATE_ALIASES[state] || state;
  return CAMERA_STATE_STYLES[s] ? s : null;
}

/* ------------------------------------------------------------------ */
/* 共享资源（所有实例复用同一批几何体、材质与点位贴图）                */
/* ------------------------------------------------------------------ */

let sharedAssets = null;

function drawPinTexture(color, selected) {
  // 高分辨率水滴形定位钉：石墨玻璃底 + 状态色描边/图标 + 底部尖角，sprite 中心对齐尖角
  const W = 160;
  const H = 200;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const cx = W / 2;
  const r = selected ? 50 : 44;
  const cy = H - 12 - r * 1.62;

  // 柔和投影
  g.save();
  g.shadowColor = 'rgba(0, 0, 0, 0.45)';
  g.shadowBlur = 18;
  g.shadowOffsetY = 6;
  pinPath(g, cx, cy, r);
  g.fillStyle = '#f7f9fc';
  g.fill();
  g.restore();

  // 玻璃高光
  const sheen = g.createLinearGradient(0, cy - r, 0, cy + r);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  sheen.addColorStop(1, 'rgba(208, 218, 232, 0.9)');
  pinPath(g, cx, cy, r);
  g.fillStyle = sheen;
  g.fill();

  g.lineWidth = selected ? 5 : 2;
  g.strokeStyle = selected ? color : 'rgba(255, 255, 255, 0.95)';
  pinPath(g, cx, cy, r);
  g.stroke();

  // 内圈状态色实心圆 + 摄像头图标
  // 内圈：状态色发光圆片（参考亚克力内嵌发光图标）
  g.save();
  g.shadowColor = color;
  g.shadowBlur = 14;
  g.beginPath();
  g.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
  const core = g.createLinearGradient(0, cy - r * 0.62, 0, cy + r * 0.62);
  core.addColorStop(0, color);
  core.addColorStop(1, color);
  g.fillStyle = core;
  g.fill();
  g.restore();
  g.beginPath();
  g.arc(cx, cy - r * 0.18, r * 0.5, Math.PI * 1.1, Math.PI * 1.9);
  g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  g.lineWidth = 3;
  g.stroke();

  const s = r / 44;
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  g.fillStyle = '#ffffff';
  roundRect(g, -14, -8, 19, 16, 3.5);
  g.fill();
  g.beginPath();
  g.moveTo(6, -2.5);
  g.lineTo(14, -7);
  g.lineTo(14, 7);
  g.lineTo(6, 2.5);
  g.closePath();
  g.fill();
  g.restore();

  // 尖角地面锚点
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function pinPath(g, cx, cy, r) {
  const tipY = cy + r * 1.62;
  const a = Math.asin(r / (tipY - cy));
  g.beginPath();
  g.moveTo(cx, tipY);
  g.arc(cx, cy, r, Math.PI / 2 + a, Math.PI / 2 - a + Math.PI * 2, false);
  g.closePath();
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function hexA(hex, a) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${a})`;
}

function getSharedAssets() {
  if (sharedAssets) return sharedAssets;
  const pinTextures = new Map();
  const getPinTexture = (state, selected) => {
    const key = `${state}|${selected ? 1 : 0}`;
    if (!pinTextures.has(key)) {
      // 在线点位用中性炭灰，选中时换品牌橙；告警态保留各自状态色
      const color = selected && state === 'online' ? '#d4f53c' : CAMERA_STATE_STYLES[state].color;
      pinTextures.set(key, drawPinTexture(color, selected));
    }
    return pinTextures.get(key);
  };

  sharedAssets = {
    getPinTexture,
    poleGeo: new THREE.CylinderGeometry(0.11, 0.15, 1, 12),
    flangeGeo: new THREE.CylinderGeometry(0.34, 0.38, 0.12, 16),
    armGeo: new THREE.BoxGeometry(0.09, 0.09, 1),
    bulletBodyGeo: new THREE.CylinderGeometry(0.15, 0.15, 0.62, 18).rotateX(Math.PI / 2),
    bulletShadeGeo: new THREE.BoxGeometry(0.38, 0.05, 0.78),
    lensGeo: new THREE.CircleGeometry(0.11, 18),
    domeGeo: new THREE.SphereGeometry(0.26, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    domeBaseGeo: new THREE.CylinderGeometry(0.3, 0.3, 0.1, 20),
    ringGeo: new THREE.RingGeometry(0.85, 1.0, 40),
    bodyMat: new THREE.MeshStandardMaterial({ color: '#d9d6ce', roughness: 0.45, metalness: 0.15 }),
    darkMat: new THREE.MeshStandardMaterial({ color: '#2b2f2a', roughness: 0.4, metalness: 0.6 }),
    lensMat: new THREE.MeshStandardMaterial({
      color: '#0b1016',
      roughness: 0.08,
      metalness: 0.9,
      emissive: '#1c3b2a',
      emissiveIntensity: 0.6,
    }),
    domeMat: new THREE.MeshStandardMaterial({
      color: '#1a1f1c',
      roughness: 0.1,
      metalness: 0.4,
      transparent: true,
      opacity: 0.85,
    }),
  };
  return sharedAssets;
}

/* ------------------------------------------------------------------ */
/* 视锥：半透明渐变锥体 + 发光棱线 + 地面覆盖投影                        */
/* ------------------------------------------------------------------ */

const FRUSTUM_VERT = /* glsl */ `
  attribute float aDepth;
  varying float vDepth;
  void main() {
    vDepth = aDepth;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRUSTUM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying float vDepth;
  void main() {
    // 近端浓、远端淡，叠加向外推进的扫描光带
    float base = mix(1.0, 0.28, vDepth);
    float band = exp(-pow((fract(uTime * 0.32) - vDepth) * 9.0, 2.0)) * 0.9;
    gl_FragColor = vec4(uColor, uOpacity * (base + band));
  }
`;

function buildFrustum(spec) {
  const range = spec.range;
  const hw = Math.tan(THREE.MathUtils.degToRad(spec.fovDeg) / 2) * range;
  const hh = hw / spec.aspect;

  // 4 个侧面三角（apex + 远端两角），本地 +Z 为光轴
  const corners = [
    [-hw, hh, range],
    [hw, hh, range],
    [hw, -hh, range],
    [-hw, -hh, range],
  ];
  const pos = [];
  const depth = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    pos.push(0, 0, 0, ...a, ...b);
    depth.push(0, 1, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: FRUSTUM_VERT,
    fragmentShader: FRUSTUM_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color('#c8ec34') },
      uOpacity: { value: 0.16 },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const volume = new THREE.Mesh(geo, mat);
  volume.name = 'FrustumVolume';
  volume.renderOrder = 20;

  const edgePts = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    edgePts.push(0, 0, 0, ...a, ...a, ...b);
  }
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePts, 3));
  const edgeMat = new THREE.LineBasicMaterial({ color: '#c8ec34', transparent: true, opacity: 0.75, depthWrite: false });
  const edges = new THREE.LineSegments(edgeGeo, edgeMat);
  edges.name = 'FrustumEdges';
  edges.renderOrder = 21;

  return { volume, edges, mat, edgeMat, corners };
}

/* ------------------------------------------------------------------ */
/* 硬件：立杆 / 壁挂 / 吊顶 + 枪机 / 球机                              */
/* ------------------------------------------------------------------ */

function buildHardware(spec, assets) {
  const grp = new THREE.Group();
  grp.name = `CamHardware_${spec.id}`;
  const mount = spec.mount || 'pole';
  const [x, y, z] = spec.position;

  const head = new THREE.Group();
  head.position.set(x, y, z);
  head.rotation.order = 'YXZ';
  head.rotation.set(-spec.pitch, spec.yaw, 0);

  if (spec.type === 'dome') {
    const base = new THREE.Mesh(assets.domeBaseGeo, assets.bodyMat);
    base.position.set(x, y + 0.12, z);
    const dome = new THREE.Mesh(assets.domeGeo, assets.domeMat);
    dome.position.set(x, y + 0.08, z);
    grp.add(base, dome);
  } else {
    const body = new THREE.Mesh(assets.bulletBodyGeo, assets.bodyMat);
    const shade = new THREE.Mesh(assets.bulletShadeGeo, assets.darkMat);
    shade.position.set(0, 0.17, 0.05);
    const lens = new THREE.Mesh(assets.lensGeo, assets.lensMat);
    lens.position.z = 0.315;
    head.add(body, shade, lens);
    for (const m of [body, shade]) m.castShadow = true;
  }
  grp.add(head);

  if (mount === 'pole') {
    const groundY = spec.groundY ?? 0;
    const topY = y + 0.32;
    const h = Math.max(0.5, topY - groundY);
    const pole = new THREE.Mesh(assets.poleGeo, assets.darkMat);
    // 立杆偏离镜头 0.7m（反光轴方向），通过水平悬臂连接
    const back = new THREE.Vector3(-Math.sin(spec.yaw), 0, -Math.cos(spec.yaw)).multiplyScalar(0.7);
    pole.scale.y = h;
    pole.position.set(x + back.x, groundY + h / 2, z + back.z);
    pole.castShadow = true;
    const flange = new THREE.Mesh(assets.flangeGeo, assets.darkMat);
    flange.position.set(x + back.x, groundY + 0.02, z + back.z);
    const arm = new THREE.Mesh(assets.armGeo, assets.darkMat);
    arm.scale.z = 0.75;
    arm.position.set(x + back.x / 2, topY, z + back.z / 2);
    arm.rotation.y = spec.yaw;
    grp.add(pole, flange, arm);
  } else if (mount === 'wall') {
    const arm = new THREE.Mesh(assets.armGeo, assets.darkMat);
    arm.scale.z = 0.8;
    const back = new THREE.Vector3(-Math.sin(spec.yaw), 0, -Math.cos(spec.yaw)).multiplyScalar(0.4);
    arm.position.set(x + back.x, y + 0.3, z + back.z);
    arm.rotation.y = spec.yaw;
    grp.add(arm);
  } else if (mount === 'ceiling') {
    const drop = Math.max(0.2, (spec.ceilingY ?? y + 0.6) - (y + 0.2));
    const rod = new THREE.Mesh(assets.poleGeo, assets.darkMat);
    rod.scale.set(0.5, drop, 0.5);
    rod.position.set(x, y + 0.2 + drop / 2, z);
    grp.add(rod);
  }
  return grp;
}

/* ------------------------------------------------------------------ */
/* 组件工厂                                                           */
/* ------------------------------------------------------------------ */

const PIN_SIZE = 0.036;

const DEFAULT_SPEC = {
  type: 'bullet',
  floor: 'outdoor',
  isIndoor: false,
  yaw: 0,
  pitch: -0.3,
  fovDeg: 60,
  aspect: 16 / 9,
  range: 30,
  mount: 'pole',
  state: 'online',
  markerHeight: 5.5,
};

/**
 * @param {object} rawSpec 摄像头元数据（见文件头注释）
 * @param {{ withHardware?: boolean }} [opts] 已有建模硬件的存量摄像头传 withHardware:false，只挂载点位/视锥
 */
export function createSurveillanceCamera(rawSpec, opts = {}) {
  const spec = { ...DEFAULT_SPEC, ...rawSpec };
  spec.position = [...spec.position];
  if (typeof spec.groundY !== 'number') spec.groundY = spec.isIndoor ? spec.position[1] - 4 : 0;
  const assets = getSharedAssets();
  const withHardware = opts.withHardware !== false;

  // 随爆炸分层整体平移的根节点（硬件 + 点位 + 视锥），世界坐标直接写在子节点上
  const root = new THREE.Group();
  root.name = `SurveillanceCamera_${spec.id}`;

  const hardware = withHardware ? buildHardware(spec, assets) : null;
  if (hardware) root.add(hardware);

  // ---- 视锥 ----
  const fovPivot = new THREE.Group();
  fovPivot.name = `CamFov_${spec.id}`;
  fovPivot.position.set(...spec.position);
  fovPivot.rotation.order = 'YXZ';
  fovPivot.rotation.set(-spec.pitch, spec.yaw, 0);
  const frustum = buildFrustum(spec);
  fovPivot.add(frustum.volume, frustum.edges);

  // 地面覆盖投影（四角光线与地面求交，得到实际监控覆盖区）
  const footprintGeo = new THREE.BufferGeometry();
  footprintGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6 * 3), 3));
  const footprintMat = new THREE.MeshBasicMaterial({
    color: '#c8ec34',
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  const footprint = new THREE.Mesh(footprintGeo, footprintMat);
  footprint.name = `CamFootprint_${spec.id}`;
  footprint.renderOrder = 19;
  footprint.frustumCulled = false;
  const footprintLineGeo = new THREE.BufferGeometry();
  footprintLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(5 * 3), 3));
  const footprintLine = new THREE.Line(
    footprintLineGeo,
    new THREE.LineBasicMaterial({ color: '#c8ec34', transparent: true, opacity: 0.9, depthWrite: false })
  );
  footprintLine.frustumCulled = false;
  footprintLine.renderOrder = 19;

  const fovGroup = new THREE.Group();
  fovGroup.name = `CamFovGroup_${spec.id}`;
  fovGroup.add(fovPivot, footprint, footprintLine);
  fovGroup.visible = false;
  root.add(fovGroup);

  // ---- 点位 Marker：屏幕恒定尺寸图钉 + 引线 + 地面脉冲环 ----
  const markerGroup = new THREE.Group();
  markerGroup.name = `CamMarker_${spec.id}`;
  const pinMat = new THREE.SpriteMaterial({
    map: assets.getPinTexture(normalizeCameraState(spec.state) || 'online', false),
    sizeAttenuation: false,
    depthTest: false,
    transparent: true,
  });
  const pin = new THREE.Sprite(pinMat);
  pin.center.set(0.5, 0.06); // 水滴尖角对准引线顶端
  pin.scale.set(PIN_SIZE * 0.8, PIN_SIZE, 1);
  pin.position.set(spec.position[0], spec.position[1] + spec.markerHeight, spec.position[2]);
  pin.renderOrder = 40;
  pin.userData.cameraId = spec.id;

  const leaderGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(spec.position[0], spec.position[1] + 0.4, spec.position[2]),
    new THREE.Vector3(spec.position[0], spec.position[1] + spec.markerHeight, spec.position[2]),
  ]);
  const leaderMat = new THREE.LineDashedMaterial({
    color: '#c8ec34',
    dashSize: 0.5,
    gapSize: 0.35,
    transparent: true,
    opacity: 0.85,
    depthTest: false,
  });
  const leader = new THREE.Line(leaderGeo, leaderMat);
  leader.computeLineDistances();
  leader.renderOrder = 39;

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#c8ec34',
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(assets.ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(spec.position[0], spec.groundY + 0.12, spec.position[2]);
  ring.renderOrder = 18;
  markerGroup.add(pin, leader, ring);
  root.add(markerGroup);

  // ---- 画中画取景相机（与真实镜头同位同姿态）----
  const vfov = THREE.MathUtils.radToDeg(
    2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(spec.fovDeg) / 2) / spec.aspect)
  );
  const previewCamera = new THREE.PerspectiveCamera(vfov, spec.aspect, 0.25, 1600);
  previewCamera.rotation.order = 'YXZ';

  let state = normalizeCameraState(spec.state) || 'online';
  let selected = false;
  let floorOffset = 0;

  const tmpV = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  function refreshFootprint() {
    fovPivot.updateMatrixWorld(true);
    const apex = fovPivot.getWorldPosition(new THREE.Vector3());
    const groundY = spec.groundY + floorOffset + 0.1;
    const pts = frustum.corners.map((c) => {
      tmpV.set(...c).applyMatrix4(fovPivot.matrixWorld);
      tmpDir.copy(tmpV).sub(apex);
      if (tmpDir.y < -1e-3) {
        const t = (groundY - apex.y) / tmpDir.y;
        if (t > 0 && t <= 1.6) return apex.clone().addScaledVector(tmpDir, t);
      }
      return new THREE.Vector3(tmpV.x, groundY, tmpV.z);
    });
    // 下边两角光线落地为近端；上边光线若射向天空，则以远端平面投影收口，得到贴地梯形覆盖区
    const [tl, tr, br, bl] = pts;
    const arr = footprintGeo.attributes.position.array;
    const poly = [bl, br, tr, tl];
    const quad = [poly[0], poly[1], poly[2], poly[0], poly[2], poly[3]];
    quad.forEach((p, i) => {
      arr[i * 3] = p.x;
      arr[i * 3 + 1] = p.y;
      arr[i * 3 + 2] = p.z;
    });
    footprintGeo.attributes.position.needsUpdate = true;
    footprintGeo.computeBoundingSphere();
    const la = footprintLineGeo.attributes.position.array;
    [...poly, poly[0]].forEach((p, i) => {
      la[i * 3] = p.x;
      la[i * 3 + 1] = p.y;
      la[i * 3 + 2] = p.z;
    });
    footprintLineGeo.attributes.position.needsUpdate = true;
    footprintLineGeo.computeBoundingSphere();
  }

  // 点位可见性由多方共同决定：用户图层开关 / 屏幕聚合 / 图例筛选
  const vis = { user: true, cluster: false, filter: false };
  let dim = 0; // 夜间常规点位压暗系数 0..1
  const pinGrey = new THREE.Color();
  function applyMarkerVisibility() {
    markerGroup.visible = vis.user && !vis.cluster && !vis.filter;
  }
  const isQuiet = () => !selected && (state === 'online' || state === 'offline' || state === 'muted');

  function applyDim() {
    // 告警与选中点位保持全亮；常规点位夜间降亮、降不透明度，避免喧宾夺主
    const d = isQuiet() ? dim : 0;
    pinGrey.setRGB(1 - 0.5 * d, 1 - 0.48 * d, 1 - 0.44 * d);
    pinMat.color.copy(pinGrey);
    pinMat.opacity = 1 - 0.42 * d;
    leaderMat.opacity = 0.85 * (1 - 0.7 * d);
  }

  function applyVisuals() {
    const style = CAMERA_STATE_STYLES[state];
    pinMat.map = assets.getPinTexture(state, selected);
    pinMat.needsUpdate = true;
    // 层级：选中 1.3 > 告警 1.12 > 常规 0.86（常规点位缩小、不发光）
    const k = selected ? 1.3 : style.pulse ? 1.12 : 0.86;
    pin.scale.set(PIN_SIZE * 0.8 * k, PIN_SIZE * k, 1);
    const lineColor = selected && state === 'online' ? '#d4f53c' : style.color;
    leaderMat.color.set(lineColor);
    ringMat.color.set(lineColor);
    frustum.mat.uniforms.uColor.value.set(style.fov);
    frustum.mat.uniforms.uOpacity.value = style.fovOpacity * (selected ? 1.35 : 1);
    frustum.edgeMat.color.set(style.fov);
    frustum.edgeMat.opacity = selected ? 0.95 : 0.6;
    footprintMat.color.set(style.fov);
    footprintMat.opacity = selected ? 0.26 : 0.14;
    footprintLine.material.color.set(style.fov);
    applyDim();
  }

  applyVisuals();
  refreshFootprint();

  return {
    id: spec.id,
    spec,
    root,
    pin,
    fovGroup,
    markerGroup,
    hardware,
    previewCamera,
    getState: () => state,
    setState(next) {
      const s = normalizeCameraState(next);
      if (!s) return false;
      state = s;
      applyVisuals();
      return true;
    },
    setSelected(flag) {
      selected = Boolean(flag);
      applyVisuals();
    },
    isSelected: () => selected,
    setFovVisible(flag) {
      fovGroup.visible = Boolean(flag);
    },
    setMarkerVisible(flag) {
      vis.user = Boolean(flag);
      applyMarkerVisibility();
    },
    /** 屏幕聚合时隐藏单个图钉（由聚合气泡代替） */
    setClustered(flag) {
      vis.cluster = Boolean(flag);
      applyMarkerVisibility();
    },
    /** 图例筛选隐藏 */
    setFiltered(flag) {
      vis.filter = Boolean(flag);
      applyMarkerVisibility();
    },
    isMarkerShown: () => vis.user && !vis.filter,
    setNightDim(f) {
      const v = Math.max(0, Math.min(1, f));
      if (Math.abs(v - dim) < 0.005) return;
      dim = v;
      applyDim();
    },
    /** 爆炸分层时整体随所属楼层平移 */
    setFloorOffset(dy) {
      if (Math.abs(dy - floorOffset) < 1e-4) return;
      floorOffset = dy;
      root.position.y = dy;
      refreshFootprint();
    },
    getWorldPosition(target = new THREE.Vector3()) {
      return target.set(spec.position[0], spec.position[1] + floorOffset, spec.position[2]);
    },
    getMarkerWorldPosition(target = new THREE.Vector3()) {
      return target.set(spec.position[0], spec.position[1] + floorOffset + spec.markerHeight, spec.position[2]);
    },
    /** 同步画中画相机到镜头当前位姿 */
    syncPreviewCamera() {
      // 沿光轴前移 0.5m，避开自身机身与遮阳罩
      const cp = Math.cos(spec.pitch);
      previewCamera.position.set(
        spec.position[0] + Math.sin(spec.yaw) * cp * 0.5,
        spec.position[1] + floorOffset + Math.sin(spec.pitch) * 0.5,
        spec.position[2] + Math.cos(spec.yaw) * cp * 0.5
      );
      // PerspectiveCamera 朝 -Z，镜头朝本地 +Z：yaw 加 PI，俯仰取反
      previewCamera.rotation.set(spec.pitch, spec.yaw + Math.PI, 0);
      previewCamera.updateMatrixWorld(true);
      return previewCamera;
    },
    update(time) {
      const style = CAMERA_STATE_STYLES[state];
      frustum.mat.uniforms.uTime.value = time;
      if (style.pulse || selected) {
        const speed = style.speed || 0.8;
        const cycle = (time * speed) % 1;
        const s = 1.2 + cycle * (selected ? 5.5 : 7);
        ring.scale.set(s, s, 1);
        ringMat.opacity = (1 - cycle) * (style.pulse ? 0.85 : 0.6);
      } else if (ringMat.opacity !== 0) {
        ringMat.opacity = 0;
      }
    },
    dispose() {
      frustum.volume.geometry.dispose();
      frustum.mat.dispose();
      frustum.edges.geometry.dispose();
      frustum.edgeMat.dispose();
      footprintGeo.dispose();
      footprintMat.dispose();
      footprintLineGeo.dispose();
      footprintLine.material.dispose();
      leaderGeo.dispose();
      leaderMat.dispose();
      ringMat.dispose();
      pinMat.dispose();
      root.removeFromParent();
    },
  };
}
