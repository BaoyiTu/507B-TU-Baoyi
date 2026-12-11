/**
 * 潮汐号 · 海上垂钓
 * 第一人称海钓：抛竿 → 等待 → 搏鱼（张力管理）→ 收获
 *
 * 结构：
 *  1. 常量与鱼种表
 *  2. 音效（WebAudio 合成，无外部资源）
 *  3. 场景（天空 / 海面 / 船体 / 鱼竿 / 鱼线 / 浮漂 / 水花 / 鱼影）
 *  4. 状态机与输入
 *  5. HUD 同步
 *  6. 主循环
 */

import * as THREE from './three.module.js';

/* ============================================================
   1. 常量
   ============================================================ */

const FISH_TABLE = [
  { name: '蓝鳍金枪鱼', art: 'tuna', photo: 'fish/tuna.webp', note: '远洋洄游的大型鲔鱼，背鳍与鳍条带亮黄色。', rarity: '深海来客', weight: 15, size: [0.8, 1.8], color: '#2f5f8c', accent: '#e6bc52', weather: ['clear', 'cloudy'] },
  { name: '红鲷鱼', art: 'snapper', photo: 'fish/snapper.webp', note: '岩礁底层鱼类，体色鲜红，眼睛很大。', rarity: '常见鱼获', weight: 21, size: [0.25, 0.8], color: '#cf5b4a', accent: '#a8453a', weather: ['cloudy', 'fog'] },
  { name: '黄尾鰤', art: 'yellowtail', photo: 'fish/yellowtail.webp', note: '温带洄游性，尾鳍与体侧线呈明黄色。', rarity: '常见鱼获', weight: 22, size: [0.4, 1.1], color: '#5f7f6e', accent: '#e8c24d', weather: ['clear', 'cloudy'] },
  { name: '银鲭鱼', art: 'mackerel', photo: 'fish/mackerel.webp', note: '集群性上层鱼，背部有波浪状深色斑纹。', rarity: '常见鱼获', weight: 19, size: [0.2, 0.6], color: '#476c76', accent: '#7d9aa0', weather: ['cloudy', 'rain'] },
  { name: '鬼头刀', art: 'dorado', photo: 'fish/dorado.webp', note: '暖水表层鱼，额头方钝，背鳍从头顶连到尾。', rarity: '少见鱼获', weight: 11, size: [0.8, 1.6], color: '#57a98a', accent: '#3f8f74', spot: '#2f6f8f', weather: ['clear'] },
  { name: '蝠鲼', art: 'manta', photo: 'fish/manta.webp', note: '翼展可达七米，滤食浮游生物，性情温和。', rarity: '稀有访客', weight: 5, size: [2.2, 4.5], color: '#405d6b', accent: '#334c58', weather: ['clear', 'fog'] },
  { name: '双髻鲨', art: 'hammerhead', photo: 'fish/hammerhead.webp', note: '头部向两侧延伸成锤状，两眼位于锤端。', rarity: '稀有访客', weight: 3, size: [2.1, 4.2], color: '#5f7d7b', accent: '#4d6a68', weather: ['rain', 'fog'] },
  { name: '大白鲨', art: 'greatwhite', photo: 'fish/greatwhite.webp', note: '大型掠食性鲨鱼，嗅觉与电感受器极灵敏。', rarity: '传奇鱼获', weight: 2.5, size: [3.5, 6.5], color: '#556b74', accent: '#475d66', weather: ['rain', 'cloudy'] },
  { name: '蓝鲸', art: 'whale', photo: 'fish/whale.webp', note: '现存最大的动物，体长可超过三十米。', rarity: '海上传说', weight: 0.5, size: [8, 24], color: '#4a7d8a', accent: '#3d6a76', weather: ['fog', 'rain'] },
];

const SUN_DIR = new THREE.Vector3(-0.48, 0.34, -0.81).normalize();

const PALETTE = {
  skyTop: '#0f6288',
  skyMid: '#74bccd',
  horizon: '#dfe9d9',
  sun: '#fff6e0',
  deep: '#14565f',
  shallow: '#4ea2a4',
  haze: '#c4d9d6',
};

// 四种天气：影响天空、雾、光，也影响鱼种池与咬钩间隔
const WEATHERS = {
  clear: {
    name: '晴',
    top: '#0f6288', mid: '#74bccd', horizon: '#dfe9d9', sun: '#fff6e0',
    deep: '#14565f', shallow: '#4ea2a4', fog: '#c4d9d6',
    cloud: 0.5, near: 120, far: 380, sunI: 2.5, hemiI: 1.55, exp: 1.06,
    bite: [4200, 11000],
    line: '日头很足，海面亮得发白。',
  },
  cloudy: {
    name: '多云',
    top: '#4a6d80', mid: '#9fb7bb', horizon: '#dde2d8', sun: '#f3ecdd',
    deep: '#1b5560', shallow: '#5f9a9c', fog: '#c9d2ce',
    cloud: 1.0, near: 95, far: 320, sunI: 1.5, hemiI: 1.75, exp: 1.02,
    bite: [3800, 9500],
    line: '云压得低，风里有股潮气。',
  },
  rain: {
    name: '雨',
    top: '#33495a', mid: '#7d919a', horizon: '#c2cbc7', sun: '#dfe3df',
    deep: '#25505a', shallow: '#6a8f94', fog: '#b5c2c0',
    cloud: 1.35, near: 70, far: 240, sunI: 0.9, hemiI: 1.9, exp: 0.96,
    bite: [3000, 8000],
    line: '雨点砸在甲板上，鱼反而活跃。',
  },
  fog: {
    name: '雾',
    top: '#8b9a95', mid: '#bcc7c1', horizon: '#dde2da', sun: '#ece7d8',
    deep: '#3a666c', shallow: '#7fa5a5', fog: '#d8ded7',
    cloud: 1.05, near: 22, far: 105, sunI: 1.05, hemiI: 2.05, exp: 1.0,
    bite: [3600, 9500],
    line: '雾贴着水面走，看不见远处。',
  },
};

const WEATHER_DURATION = 80; // 秒

// 搏鱼节奏参数（单位：每秒）
const FIGHT = {
  progressGain: 30,
  progressStruggle: 13,
  progressDecay: 7,
  tensionGain: 52,
  tensionStruggle: 78,
  tensionRelax: 46,
  burst: 7, // 点击一次的额外进度
};

const STORE_KEY = 'tide-runner.records.v1';
const START = performance.now();

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

/* ============================================================
   2. 音效（全部用振荡器与噪声合成，避免额外资源）
   ============================================================ */

class SeaAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.reelTimer = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);
      this.buildAmbience();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.85 : 0;
  }

  /** 海浪底噪：两段噪声 + 缓慢起伏 */
  buildAmbience() {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // 简单低通，得到更接近海浪的褐噪声
      data[i] = last * 3.2;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.6;

    const swell = ctx.createGain();
    swell.gain.value = 0.16;

    // 让浪声缓慢起伏
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.09;
    lfo.connect(lfoGain).connect(swell.gain);
    lfo.start();

    src.connect(filter).connect(swell).connect(this.master);
    src.start();
  }

  noise({ dur = 0.35, freq = 900, q = 1, gain = 0.22, type = 'bandpass', sweepTo = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, ctx.currentTime);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + dur);
    filter.Q.value = q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);

    src.connect(filter).connect(g).connect(this.master);
    src.start();
  }

  tone({ freq = 440, dur = 0.2, type = 'sine', gain = 0.12, slideTo = 0, delay = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  cast() {
    this.noise({ dur: 0.45, freq: 380, q: 0.9, gain: 0.18, sweepTo: 1500 });
    this.tone({ freq: 220, dur: 0.25, type: 'triangle', gain: 0.05, slideTo: 120 });
  }

  splash(strength = 1) {
    this.noise({ dur: 0.5 * strength, freq: 1200, q: 0.7, gain: 0.13 * strength, sweepTo: 400, type: 'lowpass' });
  }

  bite() {
    // 一记闷响 + 一记高音「叮」+ 鱼线被扯走的嘶声 + 水花
    this.tone({ freq: 150, dur: 0.22, type: 'sine', gain: 0.2, slideTo: 78 });
    this.tone({ freq: 900, dur: 0.1, type: 'triangle', gain: 0.14 });
    this.tone({ freq: 1340, dur: 0.18, type: 'sine', gain: 0.1, delay: 0.06 });
    this.noise({ dur: 0.3, freq: 2400, q: 1.8, gain: 0.14, sweepTo: 900 });
    this.splash(0.7);
  }

  reelTick() {
    this.tone({ freq: 1350 + Math.random() * 240, dur: 0.03, type: 'square', gain: 0.03 });
  }

  catch(rarity) {
    const legendary = rarity === '海上传说' || rarity === '传奇鱼获';
    const notes = legendary ? [523, 659, 784, 1046, 1318] : [523, 659, 784];
    notes.forEach((f, i) =>
      this.tone({ freq: f, dur: 0.28, type: 'sine', gain: 0.09, delay: i * 0.085 }),
    );
    this.splash(1.2);
  }

  snap() {
    this.noise({ dur: 0.22, freq: 2400, q: 2, gain: 0.16 });
    this.tone({ freq: 320, dur: 0.35, type: 'sawtooth', gain: 0.06, slideTo: 90 });
  }

  tick(dt, reeling) {
    if (!reeling) {
      this.reelTimer = 0;
      return;
    }
    this.reelTimer -= dt;
    if (this.reelTimer <= 0) {
      this.reelTimer = 0.085;
      this.reelTick();
    }
  }
}

const audio = new SeaAudio();

/* ============================================================
   3. 场景
   ============================================================ */

const canvas = document.querySelector('#ocean');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(PALETTE.haze, 120, 380);

function fovFor(width, height) {
  const aspect = width / height;
  return aspect < 1 ? 74 : 54;
}
const camera = new THREE.PerspectiveCamera(fovFor(window.innerWidth, window.innerHeight), window.innerWidth / window.innerHeight, 0.1, 800);
camera.position.set(0.25, 3.0, 5.9);
scene.add(camera);

const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();

/* ---------- 3.1 天空 ---------- */

const skyUniforms = {
  uTop: { value: lin(PALETTE.skyTop) },
  uMid: { value: lin(PALETTE.skyMid) },
  uHorizon: { value: lin(PALETTE.horizon) },
  uSunColor: { value: lin(PALETTE.sun) },
  uSunDir: { value: SUN_DIR.clone() },
  uTime: { value: 0 },
  uCloud: { value: 0.55 },
};

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(560, 48, 32),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uCloud;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float up = clamp(dir.y, 0.0, 1.0);

        // 天顶 → 中层 → 地平线
        vec3 col = mix(uMid, uTop, pow(up, 0.75));
        col = mix(uHorizon, col, smoothstep(0.0, 0.13, up));

        // 太阳：本体 + 光晕 + 大范围染色
        float sun = max(dot(dir, uSunDir), 0.0);
        col += uSunColor * pow(sun, 1600.0) * 9.0;
        col += uSunColor * pow(sun, 90.0) * 0.7;
        col += uSunColor * pow(sun, 9.0) * 0.14;

        // 稀薄高云
        float y = max(dir.y, 0.0);
        vec2 cp = dir.xz / (y + 0.3) * 1.35 + vec2(uTime * 0.0045, uTime * 0.0012);
        float cloud = fbm(cp * 1.1);
        float lo = 0.44 - clamp(uCloud - 0.55, 0.0, 0.9) * 0.16;
        cloud = smoothstep(lo, lo + 0.34, cloud) * smoothstep(0.02, 0.3, y) * (1.0 - smoothstep(0.45, 0.95, y) * 0.6);
        col = mix(col, mix(vec3(0.97, 0.99, 1.0), uSunColor, 0.35), clamp(cloud * uCloud * 0.9, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }),
);
scene.add(sky);

/* ---------- 3.2 光照 ---------- */

const sunLight = new THREE.DirectionalLight(0xfff2d8, 2.5);
sunLight.position.copy(SUN_DIR).multiplyScalar(70);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -14;
sunLight.shadow.camera.right = 14;
sunLight.shadow.camera.top = 14;
sunLight.shadow.camera.bottom = -14;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 160;
sunLight.shadow.bias = -0.0012;
sunLight.shadow.normalBias = 0.02;
scene.add(sunLight);

const hemi = new THREE.HemisphereLight(0xdceff2, 0x4b6f66, 1.55);
scene.add(hemi);

const fill = new THREE.DirectionalLight(0xbfe4e6, 0.65);
fill.position.set(2, 9, 7);
scene.add(fill);

/* ---------- 3.3 海面 ---------- */

const waterUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: SUN_DIR.clone() },
  uSunColor: { value: lin(PALETTE.sun) },
  uDeep: { value: lin(PALETTE.deep) },
  uShallow: { value: lin(PALETTE.shallow) },
  uHorizon: { value: lin(PALETTE.horizon) },
  uFogColor: { value: lin(PALETTE.haze) },
  uFogNear: { value: 120 },
  uFogFar: { value: 380 },
};

const waterGeo = new THREE.PlaneGeometry(720, 720, 190, 190);
waterGeo.rotateX(-Math.PI / 2);

const water = new THREE.Mesh(
  waterGeo,
  new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vHeight;

      void main() {
        vec2 p = position.xz;
        float dist = distance(cameraPosition.xz, p);
        // 远处收敛波浪，避免高频闪烁
        float att = 1.0 - smoothstep(45.0, 235.0, dist);

        vec2 d1 = normalize(vec2(1.0, 0.34));
        vec2 d2 = normalize(vec2(-0.42, 1.0));
        vec2 d3 = normalize(vec2(0.75, -0.95));
        vec2 d4 = normalize(vec2(-1.0, -0.28));
        vec2 d5 = normalize(vec2(0.3, 1.0));
        vec2 d6 = normalize(vec2(-0.65, 0.72));

        float f1 = 0.26, f2 = 0.55, f3 = 1.05, f4 = 2.2, f5 = 4.6, f6 = 8.3;
        float s1 = 0.66, s2 = 0.95, s3 = 1.55, s4 = 2.4, s5 = 3.6, s6 = 5.2;
        float a1 = 0.14, a2 = 0.115, a3 = 0.06, a4 = 0.032, a5 = 0.015, a6 = 0.008;

        float p1 = dot(p, d1) * f1 + uTime * s1;
        float p2 = dot(p, d2) * f2 + uTime * s2;
        float p3 = dot(p, d3) * f3 + uTime * s3;
        float p4 = dot(p, d4) * f4 + uTime * s4;
        float p5 = dot(p, d5) * f5 + uTime * s5;
        float p6 = dot(p, d6) * f6 + uTime * s6;

        // 细节浪只保留在近处，远处交给雾
        float near = 1.0 - smoothstep(12.0, 70.0, dist);

        float h = (sin(p1) * a1 + sin(p2) * a2 + sin(p3) * a3 + sin(p4) * a4 +
                   sin(p5) * a5 * near + sin(p6) * a6 * near) * att;

        vec2 grad = (
          d1 * cos(p1) * a1 * f1 +
          d2 * cos(p2) * a2 * f2 +
          d3 * cos(p3) * a3 * f3 +
          d4 * cos(p4) * a4 * f4 +
          d5 * cos(p5) * a5 * f5 * near +
          d6 * cos(p6) * a6 * f6 * near
        ) * att;

        vec3 pos = position;
        pos.y += h;

        vNormal = normalize(vec3(-grad.x, 1.0, -grad.y));
        vHeight = h;
        vec4 world = modelMatrix * vec4(pos, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uHorizon;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vHeight;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.4);

        vec3 base = mix(uDeep, uShallow, clamp(vHeight * 1.6 + 0.5, 0.0, 1.0));
        vec3 col = mix(base, mix(uHorizon, uShallow, 0.35), fres * 0.42);

        vec3 H = normalize(uSunDir + V);
        float nh = max(dot(N, H), 0.0);
        col += uSunColor * pow(nh, 900.0) * 3.2;
        col += uSunColor * pow(nh, 120.0) * 0.22;
        col += uSunColor * pow(nh, 24.0) * 0.05;

        float dist = distance(cameraPosition, vWorld);
        float fog = smoothstep(uFogNear, uFogFar, dist);
        col = mix(col, uFogColor, fog);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }),
);
water.position.y = 0;
scene.add(water);

/* ---------- 3.4 船体 ---------- */

const boat = new THREE.Group();
scene.add(boat);

// 船体平面轮廓（+z 为船首方向）
function hullOutline() {
  return [
    [0.0, 4.45],
    [0.5, 4.2],
    [0.92, 3.62],
    [1.17, 2.78],
    [1.29, 1.8],
    [1.32, 0.7],
    [1.29, -0.5],
    [1.2, -1.7],
    [1.12, -2.6],
    [1.0, -2.95],
  ];
}

function closeOutline(right, inset = 0) {
  const pts = [];
  for (const [x, y] of right) pts.push(new THREE.Vector2(x * (1 - inset), y));
  for (let i = right.length - 1; i >= 0; i--) {
    const [x, y] = right[i];
    pts.push(new THREE.Vector2(-x * (1 - inset), y * (1 - inset * 0.6)));
  }
  return pts;
}

const outerPts = closeOutline(hullOutline());
const hullShape = new THREE.Shape(outerPts);

// 内壁：整体内缩，形成船帮厚度
const innerRight = hullOutline().map(([x, y]) => [x * 0.9, y - 0.06]);
const hullHole = new THREE.Path(closeOutline(innerRight).reverse());
hullShape.holes.push(hullHole);

const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
  depth: 0.92,
  bevelEnabled: true,
  bevelSize: 0.04,
  bevelThickness: 0.03,
  bevelSegments: 1,
  steps: 1,
});
hullGeo.rotateX(-Math.PI / 2);
hullGeo.translate(0, -0.6, 0); // 上沿约 0.32

const hullMat = new THREE.MeshStandardMaterial({ color: '#33505c', roughness: 0.68, metalness: 0.06 });
const hull = new THREE.Mesh(hullGeo, hullMat);
hull.castShadow = true;
hull.receiveShadow = true;
boat.add(hull);

// 吃水线漆带（略大于船壳，包住下半部）
const bootGeo = new THREE.ExtrudeGeometry(hullShape, {
  depth: 0.64,
  bevelEnabled: false,
  steps: 1,
});
bootGeo.rotateX(-Math.PI / 2);
bootGeo.translate(0, -0.6, 0);
bootGeo.scale(1.006, 1, 1.006);
const boot = new THREE.Mesh(
  bootGeo,
  new THREE.MeshStandardMaterial({ color: '#9d4632', roughness: 0.8 }),
);
boot.castShadow = true;
boat.add(boot);

// 船帮木条（沿外沿一圈，视觉上压住船帮上沿）
const rimCurve = new THREE.CatmullRomCurve3(
  outerPts.map((p) => new THREE.Vector3(p.x, 0.33, -p.y)),
  true,
);
const rim = new THREE.Mesh(
  new THREE.TubeGeometry(rimCurve, 220, 0.045, 8, true),
  new THREE.MeshStandardMaterial({ color: '#e9d9b6', roughness: 0.55 }),
);
rim.castShadow = true;
boat.add(rim);

// 甲板：程序化木纹
function plankTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#eccfa4';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9; i++) {
    const x = (i / 9) * 512;
    ctx.fillStyle = i % 2 ? 'rgba(150, 110, 70, 0.16)' : 'rgba(255, 245, 220, 0.2)';
    ctx.fillRect(x, 0, 512 / 9, 512);
    ctx.strokeStyle = 'rgba(105, 74, 45, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  // 木纹
  for (let i = 0; i < 220; i++) {
    ctx.strokeStyle = `rgba(120, 84, 50, ${rand(0.03, 0.1)})`;
    ctx.lineWidth = rand(0.5, 1.6);
    const y = Math.random() * 512;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + rand(-8, 8), 340, y + rand(-8, 8), 512, y + rand(-5, 5));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.8, 0.26);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const deckShape = new THREE.Shape(closeOutline(hullOutline().map(([x, y]) => [x * 0.9, y - 0.06])));
const deck = new THREE.Mesh(
  new THREE.ShapeGeometry(deckShape),
  new THREE.MeshStandardMaterial({ map: plankTexture(), color: '#e2cda8', roughness: 0.84 }),
);
deck.rotation.x = -Math.PI / 2;
deck.position.y = 0.25;
deck.receiveShadow = true;
boat.add(deck);

// ---- 渔船甲板：绞盘 / 网堆 / 鱼箱 / 桅杆 ----

const steelMat = new THREE.MeshStandardMaterial({ color: '#6f7f79', roughness: 0.5, metalness: 0.45 });
const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#3b4a4b', roughness: 0.6, metalness: 0.35 });

// 拖网绞盘
const winchDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 18), steelMat);
winchDrum.rotation.z = Math.PI / 2;
winchDrum.position.set(0, 0.45, -0.15);
winchDrum.castShadow = true;
boat.add(winchDrum);

for (const side of [-1, 1]) {
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.26), darkSteelMat);
  plate.position.set(side * 0.28, 0.4, -0.15);
  plate.castShadow = true;
  boat.add(plate);
}

const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.34, 8), darkSteelMat);
crank.rotation.x = Math.PI / 2;
crank.position.set(0.34, 0.5, 0.07);
boat.add(crank);

// 船首渔网堆
const netMat = new THREE.MeshStandardMaterial({ color: '#3f5749', roughness: 0.98 });
const netPile = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), netMat);
netPile.scale.set(0.72, 0.2, 0.5);
netPile.position.set(-0.42, 0.3, -2.5);
netPile.castShadow = true;
boat.add(netPile);

const netRope = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 6, 22), new THREE.MeshStandardMaterial({ color: '#d8c9a4', roughness: 0.9 }));
netRope.rotation.x = -Math.PI / 2;
netRope.scale.set(1, 0.75, 1);
netRope.position.set(-0.42, 0.4, -2.5);
boat.add(netRope);

// 鱼箱
const crateGeo = new THREE.BoxGeometry(0.38, 0.3, 0.3);
const crateColors = ['#b06a44', '#4f6f74', '#b06a44'];
const cratePos = [
  [0.6, 0.4, -1.35, 0.12],
  [0.6, 0.7, -1.35, -0.06],
  [0.24, 0.4, -1.85, 0.5],
];
cratePos.forEach(([x, y, z, ry], i) => {
  const crate = new THREE.Mesh(
    crateGeo,
    new THREE.MeshStandardMaterial({ color: crateColors[i], roughness: 0.72 }),
  );
  crate.position.set(x, y, z);
  crate.rotation.y = ry;
  crate.castShadow = true;
  crate.receiveShadow = true;
  boat.add(crate);
});

// 木桶
const bucket = new THREE.Mesh(
  new THREE.CylinderGeometry(0.13, 0.1, 0.24, 16, 1, true),
  new THREE.MeshStandardMaterial({ color: '#8f6b46', roughness: 0.8, side: THREE.DoubleSide }),
);
bucket.position.set(-0.7, 0.37, -1.35);
bucket.castShadow = true;
boat.add(bucket);

// 缆绳盘
const rope = new THREE.Mesh(
  new THREE.TorusGeometry(0.18, 0.04, 8, 24),
  new THREE.MeshStandardMaterial({ color: '#d9c9a6', roughness: 0.95 }),
);
rope.rotation.x = -Math.PI / 2;
rope.position.set(-0.72, 0.29, -0.55);
rope.castShadow = true;
boat.add(rope);

// 桅杆 + 横桁（渔船的桅杆刷成奶白色，比黑铁杆耐看）
const mastMat = new THREE.MeshStandardMaterial({ color: '#d9cdb4', roughness: 0.72 });
const MAST = new THREE.Vector3(-1.14, 0, 1.15);

const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.038, 3.55, 10), mastMat);
mast.position.set(MAST.x, 2.02, MAST.z);
mast.castShadow = true;
boat.add(mast);

const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.95, 8), mastMat);
yard.rotation.z = Math.PI / 2;
yard.position.set(MAST.x, 2.86, MAST.z);
yard.castShadow = true;
boat.add(yard);

// 拉索：桅顶牵到船首与右舷
for (const end of [new THREE.Vector3(0, 1.05, -4.3), new THREE.Vector3(1.18, 0.85, 2.5)]) {
  const stayGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(MAST.x, 3.7, MAST.z),
    end,
  ]);
  boat.add(new THREE.Line(stayGeo, new THREE.LineBasicMaterial({ color: '#33403f', transparent: true, opacity: 0.5 })));
}

// 救生圈 + 浮球
const lifeRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.2, 0.055, 8, 20),
  new THREE.MeshStandardMaterial({ color: '#c9503a', roughness: 0.7 }),
);
lifeRing.rotation.y = Math.PI / 2;
lifeRing.position.set(1.06, 0.62, 0.95);
lifeRing.castShadow = true;
boat.add(lifeRing);

for (const z of [1.5, -0.2]) {
  const buoy = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#d8853f', roughness: 0.6 }),
  );
  buoy.position.set(-1.16, 0.5, z);
  buoy.castShadow = true;
  boat.add(buoy);
}

/* ---------- 3.5 鱼竿 ---------- */

const rodGroup = new THREE.Group();
boat.add(rodGroup);

const ROD_BUTT = new THREE.Vector3(1.2, 0.55, 2.85);
const ROD_TIP = new THREE.Vector3(0.6, 1.95, -0.6);
const rodDir = ROD_TIP.clone().sub(ROD_BUTT);
const rodLen = rodDir.length();

const rod = new THREE.Mesh(
  new THREE.CylinderGeometry(0.007, 0.032, rodLen, 10),
  new THREE.MeshStandardMaterial({ color: '#2f2a22', roughness: 0.34, metalness: 0.28 }),
);
rod.position.copy(ROD_BUTT).addScaledVector(rodDir, 0.5);
rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rodDir.clone().normalize());
rod.castShadow = true;
rodGroup.add(rod);

// 握把
const grip = new THREE.Mesh(
  new THREE.CylinderGeometry(0.052, 0.052, 0.42, 10),
  new THREE.MeshStandardMaterial({ color: '#6b4b34', roughness: 0.85 }),
);
grip.position.copy(ROD_BUTT).addScaledVector(rodDir, 0.08);
grip.quaternion.copy(rod.quaternion);
rodGroup.add(grip);

// 渔轮（在握把上方）
const reel = new THREE.Mesh(
  new THREE.CylinderGeometry(0.082, 0.082, 0.075, 18),
  new THREE.MeshStandardMaterial({ color: '#c9a05a', roughness: 0.35, metalness: 0.6 }),
);
reel.position.copy(ROD_BUTT).addScaledVector(rodDir, 0.2).add(new THREE.Vector3(0.02, -0.02, 0));
reel.rotation.z = Math.PI / 2;
rodGroup.add(reel);

for (let i = 1; i <= 5; i++) {
  const t = 0.28 + i * 0.12;
  const guide = new THREE.Mesh(
    new THREE.TorusGeometry(0.021 - i * 0.0026, 0.005, 6, 12),
    new THREE.MeshStandardMaterial({ color: '#b8a67c', roughness: 0.4, metalness: 0.5 }),
  );
  guide.position.copy(ROD_BUTT).addScaledVector(rodDir, t);
  guide.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), rodDir.clone().normalize());
  rodGroup.add(guide);
}

/* ---------- 3.6 鱼线 ---------- */

const LINE_SEGMENTS = 26;
const linePositions = new Float32Array(LINE_SEGMENTS * 3);
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
const line = new THREE.Line(
  lineGeo,
  new THREE.LineBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0.9 }),
);
line.frustumCulled = false;
scene.add(line);

/* ---------- 3.7 浮漂 + 涟漪 ---------- */

const bobber = new THREE.Group();
const bobberTop = new THREE.Mesh(
  new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
  new THREE.MeshStandardMaterial({ color: '#e05a3c', roughness: 0.45 }),
);
const bobberBottom = new THREE.Mesh(
  new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45),
  new THREE.MeshStandardMaterial({ color: '#f4ead4', roughness: 0.5 }),
);
const bobberStem = new THREE.Mesh(
  new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6),
  new THREE.MeshStandardMaterial({ color: '#efe0c0', roughness: 0.5 }),
);
bobberStem.position.y = 0.15;
bobber.add(bobberTop, bobberBottom, bobberStem);
scene.add(bobber);

// 涟漪：三个环循环扩散
const ripples = [];
for (let i = 0; i < 3; i++) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1, 64),
    new THREE.MeshBasicMaterial({
      color: '#e9f6ee',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.userData.phase = i / 3;
  scene.add(ring);
  ripples.push(ring);
}

/* ---------- 3.8 水花 ---------- */

const SPLASH_COUNT = 90;
const splashPositions = new Float32Array(SPLASH_COUNT * 3);
const splashVel = new Float32Array(SPLASH_COUNT * 3);
const splashLife = new Float32Array(SPLASH_COUNT);
splashPositions.fill(0);

const splashGeo = new THREE.BufferGeometry();
splashGeo.setAttribute('position', new THREE.BufferAttribute(splashPositions, 3));
const splash = new THREE.Points(
  splashGeo,
  new THREE.PointsMaterial({
    color: '#eaf7f2',
    size: 0.085,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    sizeAttenuation: true,
  }),
);
splash.frustumCulled = false;
scene.add(splash);

function burstSplash(x, z, power = 1, count = SPLASH_COUNT) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 0.35 * power;
    splashPositions[i * 3] = x + Math.cos(a) * r;
    splashPositions[i * 3 + 1] = 0.02;
    splashPositions[i * 3 + 2] = z + Math.sin(a) * r;
    const speed = rand(0.9, 3.4) * power;
    splashVel[i * 3] = Math.cos(a) * speed * 0.42;
    splashVel[i * 3 + 1] = rand(1.4, 3.8) * power;
    splashVel[i * 3 + 2] = Math.sin(a) * speed * 0.42;
    splashLife[i] = rand(0.5, 1.15);
  }
  splashGeo.attributes.position.needsUpdate = true;
}

/* ---------- 3.9 水下鱼影 ---------- */

const shadowGroup = new THREE.Group();
const shadowBody = new THREE.Mesh(
  new THREE.CircleGeometry(1, 32),
  new THREE.MeshBasicMaterial({ color: '#0c2a2c', transparent: true, opacity: 0, depthWrite: false }),
);
shadowBody.scale.set(1.15, 0.34, 1);
const shadowTail = new THREE.Mesh(
  new THREE.CircleGeometry(1, 3),
  new THREE.MeshBasicMaterial({ color: '#0c2a2c', transparent: true, opacity: 0, depthWrite: false }),
);
shadowTail.scale.set(0.42, 0.3, 1);
shadowTail.position.x = -1.1;
shadowGroup.add(shadowBody, shadowTail);
shadowGroup.rotation.x = -Math.PI / 2;
shadowGroup.position.y = 0.21;
shadowGroup.visible = false;
scene.add(shadowGroup);

/* ---------- 3.10 雾与天空跟随相机 ---------- */

sky.position.copy(camera.position);

/* ---------- 3.11 天气 ---------- */

const wState = { key: 'clear', timer: WEATHER_DURATION, cur: null, tgt: null };

function weatherTarget(key) {
  const w = WEATHERS[key];
  return {
    top: lin(w.top),
    mid: lin(w.mid),
    horizon: lin(w.horizon),
    sun: lin(w.sun),
    deep: lin(w.deep),
    shallow: lin(w.shallow),
    fog: lin(w.fog),
    cloud: w.cloud,
    near: w.near,
    far: w.far,
    sunI: w.sunI,
    hemiI: w.hemiI,
    exp: w.exp,
  };
}

let weatherNoteTimer = 0;

function announceWeather(key) {
  const note = document.querySelector('#weather-note');
  if (note) {
    note.textContent = `天气 · ${WEATHERS[key].name}`;
    note.classList.add('visible');
    weatherNoteTimer = 3.2;
  }
}

function setWeather(key, announce = true) {
  wState.key = key;
  wState.timer = WEATHER_DURATION;
  wState.tgt = weatherTarget(key);
  if (!wState.cur) wState.cur = weatherTarget(key);
  const chip = document.querySelector('#weather-chip');
  if (chip) chip.textContent = WEATHERS[key].name;
  if (announce) announceWeather(key);
}

function stepWeather(dt) {
  const cur = wState.cur;
  const tgt = wState.tgt;
  if (!cur || !tgt) return;
  const k = Math.min(1, dt * 0.7);

  cur.top.lerp(tgt.top, k);
  cur.mid.lerp(tgt.mid, k);
  cur.horizon.lerp(tgt.horizon, k);
  cur.sun.lerp(tgt.sun, k);
  cur.deep.lerp(tgt.deep, k);
  cur.shallow.lerp(tgt.shallow, k);
  cur.fog.lerp(tgt.fog, k);
  cur.cloud += (tgt.cloud - cur.cloud) * k;
  cur.near += (tgt.near - cur.near) * k;
  cur.far += (tgt.far - cur.far) * k;
  cur.sunI += (tgt.sunI - cur.sunI) * k;
  cur.hemiI += (tgt.hemiI - cur.hemiI) * k;
  cur.exp += (tgt.exp - cur.exp) * k;

  skyUniforms.uTop.value.copy(cur.top);
  skyUniforms.uMid.value.copy(cur.mid);
  skyUniforms.uHorizon.value.copy(cur.horizon);
  skyUniforms.uSunColor.value.copy(cur.sun);
  skyUniforms.uCloud.value = cur.cloud;

  waterUniforms.uDeep.value.copy(cur.deep);
  waterUniforms.uShallow.value.copy(cur.shallow);
  waterUniforms.uHorizon.value.copy(cur.horizon);
  waterUniforms.uFogColor.value.copy(cur.fog);
  waterUniforms.uFogNear.value = cur.near;
  waterUniforms.uFogFar.value = cur.far;

  scene.fog.color.copy(cur.fog);
  scene.fog.near = cur.near;
  scene.fog.far = cur.far;

  sunLight.intensity = cur.sunI;
  hemi.intensity = cur.hemiI;
  renderer.toneMappingExposure = cur.exp;

  if (weatherNoteTimer > 0) {
    weatherNoteTimer -= dt;
    if (weatherNoteTimer <= 0) {
      const note = document.querySelector('#weather-note');
      if (note) note.classList.remove('visible');
    }
  }

  wState.timer -= dt;
  if (wState.timer <= 0) {
    const others = Object.keys(WEATHERS).filter((k2) => k2 !== wState.key);
    setWeather(pick(others));
  }
}

setWeather('clear', false);

/* ============================================================
   4. 状态机
   ============================================================ */

const state = {
  mode: 'idle', // idle | casting | waiting | fighting | caught
  progress: 0,
  tension: 0,
  castT: 0,
  nextBite: 0,
  struggleT: 0,
  struggleCd: 0,
  catches: 0,
  target: new THREE.Vector3(1.1, 0, -16),
  castFrom: new THREE.Vector3(),
  lastCatch: null,
  caughtT: 0,
  paused: false,
  kick: 0,
  flash: 0,
};

const input = {
  reeling: false,
  pointerReel: false,
  space: false,
  drag: false,
  yaw: 0,
  pitch: 0,
  targetYaw: 0,
  targetPitch: 0,
  lastX: 0,
  lastY: 0,
  moved: 0,
};

const records = loadRecords();

/* ---------- HUD 引用 ---------- */
const el = {
  cast: document.querySelector('#cast-button'),
  label: document.querySelector('#button-label'),
  statusTitle: document.querySelector('#status-title'),
  statusCopy: document.querySelector('#status-copy'),
  tension: document.querySelector('#tension'),
  tensionValue: document.querySelector('#tension-value'),
  bar: document.querySelector('#line-progress'),
  alert: document.querySelector('#bite-alert'),
  toast: document.querySelector('#catch-toast'),
  count: document.querySelector('#catch-count'),
  record: document.querySelector('#record'),
  sound: document.querySelector('#sound-toggle'),
  help: document.querySelector('#help-btn'),
  fightFill: document.querySelector('#fight-fill'),
  fightFish: document.querySelector('#fight-fish'),
};

/* ---------- 记录持久化 ---------- */
function loadRecords() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (err) {
    /* 隐私模式下忽略 */
  }
  return { best: 0, bestName: '', total: 0 };
}

function saveRecords() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(records));
  } catch (err) {
    /* 存储不可用时静默失败 */
  }
}

/* ---------- 状态切换 ---------- */
function setMode(mode) {
  state.mode = mode;
  document.body.classList.toggle('is-fighting', mode === 'fighting');
  syncHud();
}

function castLine() {
  if (state.mode !== 'idle' && state.mode !== 'caught') return;
  audio.unlock();

  state.mode = 'casting';
  state.progress = 0;
  state.tension = 0;
  state.castT = 0;
  state.target.set(rand(-0.3, 1.5), 0, rand(-8.5, -13));
  bobber.position.copy(rodTipWorld()).add(RESTING_OFFSET);
  state.castFrom.copy(bobber.position);
  el.toast.classList.remove('visible', 'legendary');
  audio.cast();
  syncHud();
}

function cancelCast() {
  if (state.mode !== 'waiting') return;
  state.mode = 'idle';
  state.progress = 0;
  state.tension = 0;
  syncHud();
}

function startFight() {
  state.mode = 'fighting';
  state.progress = 6;
  state.tension = 12;
  state.struggleT = 0;
  state.struggleCd = rand(0.9, 1.7);
  state.kick = 1;

  audio.bite();
  burstSplash(bobber.position.x, bobber.position.z, 0.9, 40);

  state.flash = 1;

  syncHud();
}

function landFish() {
  const fish = pickFish();
  const size = rand(fish.size[0], fish.size[1]);
  const isRecord = size > records.best;

  state.catches += 1;
  records.total += 1;
  records.species = records.species || {};
  const stat = records.species[fish.name] || { best: 0, count: 0 };
  stat.count += 1;
  if (size > stat.best) stat.best = size;
  records.species[fish.name] = stat;
  if (isRecord) {
    records.best = size;
    records.bestName = fish.name;
    saveRecords();
  }

  state.lastCatch = fish;
  state.mode = 'caught';
  state.caughtT = 0;

  el.count.textContent = String(state.catches).padStart(2, '0');
  el.toast.innerHTML = `
    <span class="toast-art">${fishArt(fish)}</span>
    <span>
      <small>${fish.rarity}</small>
      <strong>${fish.name}</strong>
      ${isRecord ? '<span class="toast-record">新纪录</span>' : ''}
    </span>
    <span class="toast-size">${size.toFixed(1)}<small> m</small></span>
  `;
  el.toast.classList.add('visible');
  el.toast.classList.toggle('legendary', fish.rarity === '海上传说' || fish.rarity === '传奇鱼获');

  renderRecord();
  burstSplash(bobber.position.x, bobber.position.z, 1.35);
  audio.catch(fish.rarity);
  syncHud();
}

function escapeFish(reason) {
  state.mode = 'idle';
  state.progress = 0;
  state.tension = 0;
  audio.snap();
  burstSplash(bobber.position.x, bobber.position.z, 1.1);

  // 先让 syncHud 回到 idle，再覆盖成"线断了 / 挣脱"的文案
  syncHud();
  el.statusTitle.textContent = reason === 'snap' ? '线断了' : '它挣脱了鱼钩';
  el.statusCopy.textContent =
    reason === 'snap' ? '张力太大，下次记得松手。' : '没关系，耐心等下一次咬钩。';
}

/**
 * 卡通鱼插画：四种体型（普通鱼 / 鲨鱼 / 蝠鲼 / 鲸），按鱼种颜色上色。
 * 统一 viewBox 0 0 72 44，奶油色腹部 + 一只白眼球，和界面同一套画风。
 */
/**
 * 每条鱼单独画的卡通形象：体型、鳍的位置、花纹都按物种特征来，
 * 统一 viewBox 0 0 72 44、朝右、平涂 + 奶油腹白，和界面同一套画风。
 */
const BONE = '#fdf6e8';

function eye(x, y, r = 3, p = 1.6) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${BONE}"/><circle cx="${x + r * 0.35}" cy="${y}" r="${p}" fill="#1d3436"/>`;
}

const ART = {
  // 金枪鱼：鱼雷身、新月尾、背腹两排黄色小鳍
  tuna: (f) => {
    const c = f.color;
    const a = f.accent;
    return `
      <path d="M16 22 4 11c3 6 4 9 4 11s-1 5-4 11z" fill="${c}"/>
      <path d="M15 22c6-8 16-12 30-12 12 0 21 4 25 12-4 8-13 12-25 12-14 0-24-4-30-12z" fill="${c}"/>
      <path d="M22 28c9 3 18 3 26 1-7 3-15 4-21 2-2-1-4-2-5-3z" fill="#fff" stroke="none" opacity=".3"/>
      <path d="M42 10c2-6 7-7 10-3-4 1-7 2-10 3z" fill="${c}"/>
      <path d="M49 9l2-4 2 4zM55 9l2-4 2 4zM61 10l2-4 2 4z" fill="${a}"/>
      <path d="M49 35l2 4 2-4zM55 35l2 4 2-4z" fill="${a}"/>
      <path d="M34 27c-4 3-6 5-9 6 5 0 8-2 10-4z" fill="${c}"/>
      ${eye(56, 19)}`;
  },

  // 红鲷：体高背隆、眼睛大、背鳍带硬棘
  snapper: (f) => {
    const c = f.color;
    const a = f.accent;
    return `
      <path d="M19 22 5 11c3 6 4 9 4 11s-1 5-4 11z" fill="${a}"/>
      <path d="M18 22c3-10 14-14 26-14 10 0 18 5 20 14-2 9-10 14-20 14-12 0-23-4-26-14z" fill="${c}"/>
      <path d="M27 10l3-4 3 4 3-4 3 4 3-4 3 4z" fill="${a}"/>
      <path d="M25 31c9 3 17 3 25 1-7 3-15 4-20 3-2-1-4-2-5-4z" fill="#fff" stroke="none" opacity=".28"/>
      <path d="M58 26c2 1 4 1 5 0" stroke="${a}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".55"/>
      ${eye(53, 19, 4.4, 2.3)}`;
  },

  // 黄尾鰤：细长身、黄色尾鳍、体侧一条黄线
  yellowtail: (f) => {
    const c = f.color;
    const a = f.accent;
    return `
      <path d="M17 22 3 11c3 6 4 9 4 11s-1 5-4 11z" fill="${a}"/>
      <path d="M16 22c6-7 18-10 31-10 11 0 20 4 24 10-4 6-13 10-24 10-13 0-25-3-31-10z" fill="${c}"/>
      <path d="M21 22c9 2 19 2 28 0" stroke="${a}" stroke-width="3" stroke-linecap="round" fill="none" opacity=".9"/>
      <path d="M41 12c2-5 6-6 8-2-3 0-6 1-8 2z" fill="${a}"/>
      <path d="M43 31c3 1 5 3 7 5-3 0-6-1-7-3z" fill="${a}" opacity=".8"/>
      ${eye(55, 18, 2.9, 1.5)}`;
  },

  // 银鲭：纺锤形、背部波浪花纹、尾柄带小鳍
  mackerel: (f) => {
    const c = f.color;
    const a = f.accent;
    return `
      <path d="M18 22 5 12c3 6 4 9 4 10s-1 4-4 10z" fill="${c}"/>
      <path d="M17 22c6-5 18-8 30-8 11 0 19 3 23 8-4 5-12 8-23 8-12 0-24-3-30-8z" fill="${c}"/>
      <path d="M22 26c8 3 17 3 25 1-7 3-15 4-20 3-3-1-4-2-5-4z" fill="#dfe9e6" opacity=".55"/>
      <path d="M30 17c2 2 2 4 0 6M36 16c2 2 2 4 0 6M42 16c2 2 2 3 0 5" stroke="#223d45" stroke-width="2" stroke-linecap="round" fill="none" opacity=".65"/>
      <path d="M48 14l1 4 2-4zM53 14l1 4 2-4z" fill="${a}"/>
      ${eye(52, 19, 2.6, 1.4)}`;
  },

  // 鬼头刀：方头、背鳍从头连到尾、身上蓝点、尾鳍深叉
  dorado: (f) => {
    const c = f.color;
    const a = f.accent;
    const sp = f.spot || '#2f6f8f';
    return `
      <path d="M15 22 3 9c3 7 4 10 4 13s-1 6-4 13z" fill="${a}"/>
      <path d="M14 22c4-8 13-12 24-12 10 0 18 3 22 8 2 2 2 5 0 7-4 5-12 8-22 8-11 0-20-4-24-11z" fill="${c}"/>
      <path d="M22 12c8-4 18-4 26-1 5 2 8 4 10 7-8-3-18-4-26-4-4 0-7-1-10-2z" fill="${a}"/>
      <circle cx="34" cy="24" r="1.7" fill="${sp}" opacity=".5"/>
      <circle cx="40" cy="26" r="1.4" fill="${sp}" opacity=".45"/>
      <circle cx="46" cy="23" r="1.3" fill="${sp}" opacity=".4"/>
      <path d="M22 28c7 3 14 3 20 2-5 2-11 3-15 2-2-1-4-2-5-4z" fill="#fff" stroke="none" opacity=".28"/>
      ${eye(53, 18, 2.8, 1.5)}`;
  },

  // 蝠鲼：宽扁菱形翼、细长鞭尾、小眼睛
  manta: (f) => {
    const c = f.color;
    const a = f.accent;
    return `
      <path d="M36 31c0 5 1 9 2 13" stroke="${a}" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      <path d="M36 7c10 0 22 7 34 18-14-2-24 0-34 6-10-6-20-8-34-6C14 14 26 7 36 7z" fill="${c}"/>
      <path d="M36 7c-3 0-5-2-6-5 4 1 6 3 6 5zM36 7c3 0 5-2 6-5-4 1-6 3-6 5z" fill="${a}"/>
      <path d="M36 26c6-3 12-4 18-3-6 2-12 5-18 9-6-4-12-7-18-9 6-1 12 0 18 3z" fill="#fff" stroke="none" opacity=".14"/>
      ${eye(30, 13, 2.2, 1.1)}
      ${eye(42, 13, 2.2, 1.1)}`;
  },

  // 双髻鲨：头部横向的锤状突起，眼睛长在两端
  hammerhead: (f) => {
    const c = f.color;
    const a = f.accent;
    return `
      <path d="M18 22 6 15c3 4 4 6 4 7s-1 3-4 7z" fill="${a}"/>
      <path d="M17 22c8-6 18-9 28-9v18c-10 0-20-3-28-9z" fill="${c}"/>
      <path d="M57 8c6 0 9 4 9 8v12c0 4-3 8-9 8s-8-4-8-8V16c0-4 2-8 8-8z" fill="${a}"/>
      <path d="M52 20h10" stroke="${c}" stroke-width="2" stroke-linecap="round" opacity=".5"/>
      <path d="M24 18v7M28 17v8" stroke="${a}" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>
      ${eye(60, 12, 2.5, 1.2)}
      ${eye(60, 32, 2.5, 1.2)}`;
  },

  // 大白鲨：吻尖、背鳍高、胸鳍大、腹白分界清楚、五道鳃裂
  greatwhite: (f) => {
    const c = f.color;
    const a = f.accent;
    return `
      <path d="M13 22 0 12c4 6 5 9 5 10s-1 5-5 10z" fill="${a}"/>
      <path d="M12 22c5-7 16-11 30-11 13 0 22 5 26 11-4 6-13 11-26 11-14 0-25-4-30-11z" fill="${c}"/>
      <path d="M38 11c2-7 7-9 11-4-4 1-8 2-11 4z" fill="${a}"/>
      <path d="M33 33c-4 5-5 8-6 10 5-2 9-5 11-9z" fill="${a}" opacity=".85"/>
      <path d="M18 27c10 4 22 4 33 2-8 4-19 5-26 3-4-1-6-3-7-5z" fill="#fff" stroke="none" opacity=".55"/>
      <path d="M24 18v8M28 17v9M32 17v9" stroke="${a}" stroke-width="1.2" stroke-linecap="round" opacity=".6"/>
      ${eye(54, 19, 2.9, 1.5)}`;
  },

  // 蓝鲸：体形巨大、背鳍很小很靠后、尾叶宽、喉腹有褶
  whale: (f) => {
    const c = f.color;
    const a = f.accent;
    return `
      <path d="M10 22 0 12c3 5 4 8 4 10s-1 5-4 10z" fill="${a}"/>
      <path d="M9 22C9 13 20 9 33 9c15 0 27 6 33 13-6 7-18 13-33 13-13 0-24-4-24-13z" fill="${c}"/>
      <path d="M46 10c2-4 6-4 8-1-3 0-6 0-8 1z" fill="${a}"/>
      <path d="M14 29c11 4 23 4 34 1-6 4-14 6-21 5-5-1-10-3-13-6z" fill="#fff" stroke="none" opacity=".24"/>
      <path d="M20 27c4 2 8 3 12 3M21 31c3 1 6 1 9 1" stroke="#fff" stroke-width="1.2" stroke-linecap="round" fill="none" opacity=".3"/>
      ${eye(57, 20, 2.4, 1.2)}`;
  },
};

function fishArt(fish) {
  const draw = ART[fish.art] || ART.snapper;
  return `<svg class="catch-svg" viewBox="0 0 72 44" role="img" aria-label="${fish.name}">${draw(fish)}</svg>`;
}

function pickFish() {
  // 只在当前天气出没的鱼里抽；万一某种天气没有鱼，就退回全表
  const pool = FISH_TABLE.filter((f) => f.weather.includes(wState.key));
  const list = pool.length ? pool : FISH_TABLE;
  const total = list.reduce((sum, f) => sum + f.weight, 0);
  let roll = Math.random() * total;
  for (const f of list) {
    roll -= f.weight;
    if (roll <= 0) return f;
  }
  return list[0];
}

/* ---------- 输入 ---------- */

el.cast.addEventListener('click', () => {
  audio.unlock();
  if (state.mode === 'fighting') return; // 由 pointerdown/up 处理
  if (state.mode === 'waiting') cancelCast();
  else castLine();
});

// 按住收线
el.cast.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'fighting') return;
  e.preventDefault();
  input.pointerReel = true;
});

el.cast.addEventListener('pointerup', () => (input.pointerReel = false));
el.cast.addEventListener('pointerleave', () => (input.pointerReel = false));
el.cast.addEventListener('pointercancel', () => (input.pointerReel = false));

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (!dex.hidden) {
      closeDex();
      return;
    }
    if (!howto.hidden) {
      closeHowto();
      return;
    }
  }
  if (!howto.hidden || !dex.hidden) return; // 弹层打开时不响应游戏按键

  if (e.code === 'Space') {
    if (state.mode === 'fighting') e.preventDefault();
    input.space = true;
  } else if (e.code === 'KeyF') {
    if (state.mode === 'waiting') cancelCast();
    else castLine();
  } else if (e.code === 'KeyM') {
    toggleSound();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') input.space = false;
});

window.addEventListener('blur', () => {
  input.space = false;
  input.pointerReel = false;
});

// 拖动视角
canvas.addEventListener('pointerdown', (e) => {
  input.drag = true;
  input.moved = 0;
  input.lastX = e.clientX;
  input.lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
  if (state.mode === 'fighting') input.pointerReel = true;
});

canvas.addEventListener('pointermove', (e) => {
  if (!input.drag) return;
  const dx = e.clientX - input.lastX;
  const dy = e.clientY - input.lastY;
  input.moved += Math.abs(dx) + Math.abs(dy);
  input.targetYaw = clamp(input.targetYaw - dx * 0.0016, -0.36, 0.36);
  input.targetPitch = clamp(input.targetPitch + dy * 0.0009, -0.05, 0.14);
  input.lastX = e.clientX;
  input.lastY = e.clientY;
});

function endDrag(e) {
  if (!input.drag) return;
  input.drag = false;
  input.pointerReel = false;
  // 轻点（没有拖动）视作一次收线爆发
  if (state.mode === 'fighting' && input.moved < 10) {
    state.progress = clamp(state.progress + FIGHT.burst, 0, 100);
    state.tension = clamp(state.tension + 3, 0, 100);
  }
  if (e) {
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* 指针已释放 */
    }
  }
}

canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });

function toggleSound() {
  audio.unlock();
  audio.setEnabled(!audio.enabled);
  el.sound.setAttribute('aria-pressed', String(audio.enabled));
  el.sound.setAttribute('aria-label', audio.enabled ? '关闭声音' : '打开声音');
}

el.sound.addEventListener('click', toggleSound);

/* ============================================================
   5. HUD
   ============================================================ */

const hudCache = { tension: -1 };

function meterState() {
  if (state.mode !== 'fighting') return 'idle';
  if (state.tension > 82) return 'danger';
  if (state.tension > 58) return 'warn';
  return 'ok';
}

function syncHud() {
  const mode = state.mode;
  document.body.classList.toggle('is-fighting', mode === 'fighting');

  el.cast.classList.toggle('is-reel', mode === 'fighting');
  el.cast.classList.toggle('is-cancel', mode === 'waiting');
  el.cast.disabled = mode === 'casting';
  el.alert.classList.toggle('visible', mode === 'fighting');

  if (mode === 'idle') {
    el.label.textContent = '抛竿';
    setStatus('海面很安静', '把线抛出去，等一场相遇。');
  } else if (mode === 'casting') {
    el.label.textContent = '抛竿';
    setStatus('线飞出去了', '看着浮漂落进浪里。');
  } else if (mode === 'waiting') {
    el.label.textContent = '收回鱼线';
    setStatus('等鱼来', '水面很静，耐心一点。');
  } else if (mode === 'fighting') {
    el.label.textContent = '收线';
    setStatus('有东西在挣扎', '按住收线，张力红了就松手。');
  } else if (mode === 'caught') {
    el.label.textContent = '再抛一次';
    setStatus('上鱼了', '海面又安静下来。');
  }

  updateMeter(true);
}

function setStatus(title, copy) {
  el.statusTitle.textContent = title;
  el.statusCopy.textContent = copy;
}

function updateMeter(force = false) {
  const ms = meterState();
  const value = state.mode === 'fighting' ? state.tension : 0;

  if (force || Math.abs(value - hudCache.tension) > 0.4) {
    el.bar.style.width = `${clamp(value, 0, 100)}%`;
    hudCache.tension = value;
  }

  el.tension.classList.toggle('is-warn', ms === 'warn');
  el.tension.classList.toggle('is-danger', ms === 'danger');
  el.tensionValue.textContent = `${Math.round(value)}%`;

  if (state.mode === 'fighting') {
    const pct = clamp(state.progress, 0, 100);
    el.fightFill.style.width = `${pct}%`;
    el.fightFish.style.left = `${pct}%`;
  }
}

function renderRecord() {
  if (!records.best) {
    el.record.textContent = '还没上过鱼';
    return;
  }
  el.record.textContent = `${records.bestName || '纪录'} ${records.best.toFixed(1)} m`;
}

/* ---------- 鱼谱 ---------- */

const dex = document.querySelector('#dex');
const dexGrid = document.querySelector('#dex-grid');
const dexSub = document.querySelector('#dex-sub');
let creditData = null;

async function loadCredits() {
  if (creditData) return creditData;
  try {
    const res = await fetch('./fish/credits.json');
    creditData = (await res.json()).credits || {};
  } catch (err) {
    creditData = {};
  }
  return creditData;
}

function buildDex() {
  const species = records.species || {};
  dexGrid.innerHTML = FISH_TABLE.map((f) => {
    const stat = species[f.name];
    const best = stat
      ? `<span class="dex-best">最大 ${stat.best.toFixed(1)} m · ${stat.count} 尾</span>`
      : '<span class="dex-best is-empty">还没钓到</span>';
    return `<article class="dex-card">
      <div class="dex-photo"><img src="${f.photo}" alt="${f.name}" loading="lazy" decoding="async"></div>
      <h3>${f.name}</h3>
      <p class="dex-note">${f.note}</p>
      <p class="dex-weather">出没 ${f.weather.map((w) => WEATHERS[w].name).join(' / ')}${
        f.weather.includes(wState.key) ? '<span class="dex-now">此刻</span>' : ''
      }</p>
      <div class="dex-meta"><span class="dex-rarity">${f.rarity}</span>${best}</div>
      <p class="dex-credit" data-art="${f.art}"></p>
    </article>`;
  }).join('');

  const got = Object.keys(species).length;
  dexSub.textContent = `已记录 ${got} / ${FISH_TABLE.length} 种`;

  loadCredits().then((cr) => {
    dexGrid.querySelectorAll('.dex-credit').forEach((node) => {
      const c = cr[node.dataset.art];
      if (!c) return;
      const a = document.createElement('a');
      a.href = c.page;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      const who = (c.author || 'Wikimedia Commons').replace(/(.{6,}?)\1+/g, '$1').trim();
      a.textContent = `${who.length > 26 ? who.slice(0, 26) + '…' : who} · ${c.license}`;
      node.appendChild(a);
    });
  });
}

function openDex() {
  buildDex();
  dex.hidden = false;
  state.paused = true;
}

function closeDex() {
  dex.hidden = true;
  state.paused = false;
}

document.querySelector('#dex-btn').addEventListener('click', openDex);
dex.querySelectorAll('[data-dex-close]').forEach((node) => node.addEventListener('click', closeDex));

/* ---------- 玩法弹窗 ---------- */

const howto = document.querySelector('#howto');
const SEEN_KEY = 'tide-runner.seen-howto.v1';

function openHowto() {
  howto.hidden = false;
  state.paused = true;
}

function closeHowto() {
  howto.hidden = true;
  state.paused = false;
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch (err) {
    /* 隐私模式下忽略 */
  }
}

howto.querySelectorAll('[data-close]').forEach((node) => node.addEventListener('click', closeHowto));
el.help.addEventListener('click', openHowto);

let seenHowto = false;
try {
  seenHowto = localStorage.getItem(SEEN_KEY) === '1';
} catch (err) {
  /* 忽略 */
}
if (!seenHowto) window.setTimeout(openHowto, 900);

/* ============================================================
   6. 主循环
   ============================================================ */

const tmpV = new THREE.Vector3();
const lineStart = new THREE.Vector3();
const bobberPos = new THREE.Vector3();
const RESTING_OFFSET = new THREE.Vector3(0.04, -0.62, -0.06);

function rodTipWorld() {
  return tmpV.copy(ROD_TIP).applyMatrix4(boat.matrixWorld);
}

function updateLine(from, to) {
  const dist = from.distanceTo(to);
  const sag = 0.18 + dist * 0.018;
  for (let i = 0; i < LINE_SEGMENTS; i++) {
    const t = i / (LINE_SEGMENTS - 1);
    const x = lerp(from.x, to.x, t);
    const z = lerp(from.z, to.z, t);
    const y = lerp(from.y, to.y, t) - Math.sin(t * Math.PI) * sag;
    linePositions[i * 3] = x;
    linePositions[i * 3 + 1] = y;
    linePositions[i * 3 + 2] = z;
  }
  lineGeo.attributes.position.needsUpdate = true;
  lineGeo.computeBoundingSphere();
}

let last = performance.now();

function frame(now) {
  const dtRaw = (now - last) / 1000;
  const dt = Math.min(dtRaw, 0.05);
  last = now;
  const t = (now - START) / 1000;

  // 天空与海面时间
  skyUniforms.uTime.value = t;
  waterUniforms.uTime.value = t;
  sky.position.copy(camera.position);

  // 船体随浪起伏
  boat.position.y = Math.sin(t * 0.8) * 0.045;
  boat.rotation.z = Math.sin(t * 0.35) * 0.008;
  boat.rotation.x = Math.sin(t * 0.52) * 0.004;
  boat.updateMatrixWorld();

  // 视角（带阻尼）
  input.yaw += (input.targetYaw - input.yaw) * Math.min(1, dt * 6);
  input.pitch += (input.targetPitch - input.pitch) * Math.min(1, dt * 6);
  if (state.flash > 0) {
    state.flash = Math.max(0, state.flash - dt * 0.75);
    const flashEl = document.querySelector('#bite-flash');
    if (flashEl) flashEl.style.opacity = String(state.flash * state.flash);
  }

  state.kick = Math.max(0, state.kick - dt * 1.7);
  const kick = state.kick * state.kick;
  camera.position.x = 0.25 + Math.sin(t * 62) * kick * 0.06;
  camera.position.y = 3.0 + Math.sin(t * 0.8) * 0.02 + Math.cos(t * 74) * kick * 0.05;
  camera.lookAt(0.15 + input.yaw * 14, 1.02 + input.pitch * 12, -12);

  updateBiteMarker();

  if (!state.paused) stepWeather(dt);
  input.reeling = state.paused ? false : input.space || input.pointerReel;
  if (!state.paused) updateFishing(dt, t);
  updateRipples(t);
  updateSplash(dt);
  updateShadow(dt, t);

  if (!state.paused) audio.tick(dt, input.reeling && state.mode === 'fighting');

  renderer.render(scene, camera);
  requestAnimationFrame(frame);

// 调试：?state=fight 直接进入搏鱼阶段，方便截图与调试
const debugState = new URLSearchParams(location.search).get('state');
if (debugState) {
  window.setTimeout(() => {
    castLine();
    state.mode = 'waiting';
    state.nextBite = performance.now();
    if (debugState === 'catch') {
      window.setTimeout(() => {
        state.mode = 'fighting';
        landFish();
      }, 400);
    }
  }, 700);
}
}

const markerEl = document.querySelector('#bite-marker');
const projectV = new THREE.Vector3();

function updateBiteMarker() {
  if (!markerEl) return;
  const show = state.mode === 'fighting';
  markerEl.classList.toggle('visible', show);
  if (!show) return;
  projectV.copy(bobber.position).project(camera);
  if (projectV.z > 1) {
    markerEl.classList.remove('visible');
    return;
  }
  const x = (projectV.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-projectV.y * 0.5 + 0.5) * window.innerHeight;
  markerEl.style.left = `${x}px`;
  markerEl.style.top = `${y}px`;
}

function updateFishing(dt, t) {
  const tip = rodTipWorld();

  if (state.mode === 'idle' || state.mode === 'caught') {
    bobberPos.copy(tip).add(RESTING_OFFSET);
  }

  if (state.mode === 'casting') {
    state.castT += dt;
    const k = clamp(state.castT / 0.78, 0, 1);
    bobberPos.lerpVectors(state.castFrom, state.target, easeOutCubic(k));
    bobberPos.y += Math.sin(k * Math.PI) * 2.4;
    if (k >= 1) {
      state.mode = 'waiting';
      const biteRange = WEATHERS[wState.key].bite;
      state.nextBite = performance.now() + rand(biteRange[0], biteRange[1]);
      burstSplash(state.target.x, state.target.z, 0.7);
      audio.splash(0.55);
      syncHud();
    }
  } else if (state.mode === 'waiting') {
    bobberPos.copy(state.target);
    bobberPos.y = Math.sin(t * 1.7) * 0.03 + 0.02;
    if (performance.now() > state.nextBite) startFight();
  } else if (state.mode === 'fighting') {
    updateFight(dt, t);
    bobberPos.copy(state.target);
    bobberPos.y += Math.sin(t * 16) * 0.05 + Math.sin(t * 5.2) * 0.04;
  } else if (state.mode === 'caught') {
    state.caughtT += dt;
    if (state.caughtT > 3.2) {
      state.mode = 'idle';
      el.toast.classList.remove('visible', 'legendary');
      syncHud();
    }
  }

  const showTackle = state.mode !== 'idle';
  bobber.visible = showTackle;
  line.visible = showTackle;
  bobber.position.lerp(bobberPos, Math.min(1, dt * 18));
  lineStart.copy(tip);
  updateLine(lineStart, bobber.position);

  // 等待阶段：浮漂轻微拖动
  if (state.mode === 'waiting') {
    updateMeter();
    el.bar.style.width = `${14 + Math.sin(t * 2.4) * 5}%`;
  }
}

function updateFight(dt, t) {
  // 鱼的挣扎节奏
  state.struggleCd -= dt;
  if (state.struggleCd <= 0 && state.struggleT <= 0) {
    state.struggleT = rand(0.4, 0.85);
    state.struggleCd = rand(1.3, 2.4);
    audio.splash(0.45);
    burstSplash(state.target.x, state.target.z, 0.5, 26);
  }
  const struggling = state.struggleT > 0;
  if (struggling) state.struggleT -= dt;

  if (input.reeling) {
    state.progress += (struggling ? FIGHT.progressStruggle : FIGHT.progressGain) * dt;
    state.tension += (struggling ? FIGHT.tensionStruggle : FIGHT.tensionGain) * dt;
  } else {
    state.progress -= FIGHT.progressDecay * dt;
    state.tension -= FIGHT.tensionRelax * dt;
  }

  state.progress = clamp(state.progress, 0, 100);
  state.tension = clamp(state.tension, 0, 100);

  updateMeter();

  if (state.tension >= 100) {
    escapeFish('snap');
    return;
  }
  if (state.progress >= 100) {
    landFish();
  }
}

function updateRipples(t) {
  const active = state.mode === 'waiting' || state.mode === 'fighting';
  ripples.forEach((ring, i) => {
    if (!active) {
      ring.material.opacity = 0;
      return;
    }
    const speed = state.mode === 'fighting' ? 0.85 : 0.45;
    const phase = ((t * speed + i / ripples.length) % 1 + 1) % 1;
    const scale = 0.25 + phase * (state.mode === 'fighting' ? 1.5 : 1.1);
    ring.position.set(bobber.position.x, 0.02, bobber.position.z);
    ring.scale.setScalar(scale);
    ring.material.opacity = (1 - phase) * (state.mode === 'fighting' ? 0.5 : 0.34);
  });
}

function updateSplash(dt) {
  let alive = false;
  for (let i = 0; i < SPLASH_COUNT; i++) {
    if (splashLife[i] <= 0) continue;
    alive = true;
    splashLife[i] -= dt;
    splashVel[i * 3 + 1] -= 9.4 * dt;
    splashPositions[i * 3] += splashVel[i * 3] * dt;
    splashPositions[i * 3 + 1] += splashVel[i * 3 + 1] * dt;
    splashPositions[i * 3 + 2] += splashVel[i * 3 + 2] * dt;
    if (splashPositions[i * 3 + 1] < 0) splashLife[i] = 0;
  }
  splash.visible = alive;
  if (alive) splashGeo.attributes.position.needsUpdate = true;
}

function updateShadow(dt, t) {
  const show = state.mode === 'waiting' || state.mode === 'fighting';
  shadowGroup.visible = show;
  if (!show) return;

  if (state.mode === 'fighting') {
    shadowGroup.position.x = bobber.position.x + Math.sin(t * 2.6) * 0.55;
    shadowGroup.position.z = bobber.position.z + Math.cos(t * 2.2) * 0.4;
    setShadowOpacity(0.32);
    shadowGroup.scale.setScalar(1.35 + Math.sin(t * 3) * 0.08);
  } else {
    // 咬钩前，鱼影慢慢靠近浮漂
    const remain = clamp((state.nextBite - performance.now()) / 3000, 0, 1);
    const approach = 1 - remain;
    shadowGroup.position.x = bobber.position.x + lerp(-2.6, 0.2, approach);
    shadowGroup.position.z = bobber.position.z + lerp(2.2, 0.3, approach);
    setShadowOpacity(0.1 + approach * 0.1);
    shadowGroup.scale.setScalar(1.1);
  }
}

function setShadowOpacity(v) {
  shadowBody.material.opacity = v;
  shadowTail.material.opacity = v;
}

/* ---------- 启动 ---------- */

renderRecord();
setMode('idle');
bobber.position.copy(ROD_TIP).add(RESTING_OFFSET);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = fovFor(window.innerWidth, window.innerHeight);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

requestAnimationFrame(frame);

// 调试：?state=fight 直接进入搏鱼阶段，方便截图与调试
const debugState = new URLSearchParams(location.search).get('state');
if (debugState) {
  window.setTimeout(() => {
    castLine();
    state.mode = 'waiting';
    state.nextBite = performance.now();
    if (debugState === 'catch') {
      window.setTimeout(() => {
        state.mode = 'fighting';
        landFish();
      }, 400);
    }
  }, 700);
}

// 便于调试与课件的钩子
window.tideGame = {
  state,
  cast: castLine,
  fight: startFight,
  cancel: cancelCast,
  records,
  fish: FISH_TABLE,
  art: fishArt,
  setWeather,
  weather: () => wState.key,
  pick: pickFish,
  advanceWeather: (sec) => { wState.timer -= sec; },
};
