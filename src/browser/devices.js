// src/browser/devices.js
// Simulación de dispositivo para los "Navegadores" sin cuenta (multinavegador).
// Cada preset arma una huella COHERENTE (user agent, plataforma, pantalla, GPU,
// táctil, núcleos, memoria) y se elige de forma determinista a partir del id del
// navegador: el mismo navegador siempre se presenta como el mismo equipo.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DEFAULT_CHROME_MAJOR = '131';

// Versión mayor del Chrome que realmente se va a abrir, para que el user agent
// coincida con lo que el motor reporta (si no coinciden, es detectable).
const versionCache = new Map();
function getChromeMajor(executablePath) {
  if (!executablePath) return DEFAULT_CHROME_MAJOR;
  if (versionCache.has(executablePath)) return versionCache.get(executablePath);
  let major = null;
  try {
    const appIdx = executablePath.indexOf('.app/');
    if (appIdx !== -1) {
      // macOS: Info.plist del bundle
      const plist = fs.readFileSync(executablePath.slice(0, appIdx + 4) + '/Contents/Info.plist', 'utf8');
      const m = plist.match(/<key>CFBundleShortVersionString<\/key>\s*<string>(\d+)\./);
      if (m) major = m[1];
    } else if (process.platform === 'win32') {
      // Windows: carpeta con la versión junto a chrome.exe (p. ej. 131.0.6778.86)
      const dirs = fs.readdirSync(path.dirname(executablePath)).filter((d) => /^\d+\.\d+\.\d+\.\d+$/.test(d));
      if (dirs.length) major = dirs.sort((a, b) => parseInt(b, 10) - parseInt(a, 10))[0].split('.')[0];
    } else {
      const out = execFileSync(executablePath, ['--version'], { timeout: 5000 }).toString();
      const m = out.match(/(\d+)\.\d+\.\d+/);
      if (m) major = m[1];
    }
  } catch { /* usar valor por defecto */ }
  const result = major || DEFAULT_CHROME_MAJOR;
  versionCache.set(executablePath, result);
  return result;
}

const DEVICE_TYPES = {
  windows: {
    label: 'PC Windows',
    mobile: false,
    platform: 'Win32',
    uaPlatform: 'Windows',
    userAgent: (_m, v) => `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Safari/537.36`,
    models: [
      { name: 'PC Intel UHD 630', webgl: { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)' } },
      { name: 'PC GTX 1650', webgl: { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)' } },
      { name: 'PC RTX 3060', webgl: { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)' } },
      { name: 'PC Radeon RX 580', webgl: { vendor: 'Google Inc. (AMD)', renderer: 'ANGLE (AMD, AMD Radeon RX 580 Direct3D11 vs_5_0 ps_5_0, D3D11)' } },
      { name: 'Laptop Intel Iris Xe', webgl: { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)' } },
    ],
    screens: [
      { width: 1920, height: 1080, dpr: 1 },
      { width: 1366, height: 768, dpr: 1 },
      { width: 1536, height: 864, dpr: 1.25 },
      { width: 1600, height: 900, dpr: 1 },
      { width: 2560, height: 1440, dpr: 1 },
    ],
    cores: [4, 6, 8, 8, 12, 16],
    memory: [8, 8, 16, 16],
    touchPoints: 0,
  },
  mac: {
    label: 'Mac',
    mobile: false,
    platform: 'MacIntel',
    uaPlatform: 'macOS',
    userAgent: (_m, v) => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Safari/537.36`,
    models: [
      { name: 'MacBook Air M1', webgl: { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)' } },
      { name: 'MacBook Pro M2', webgl: { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)' } },
      { name: 'MacBook Air M3', webgl: { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)' } },
    ],
    screens: [
      { width: 1440, height: 900, dpr: 2 },
      { width: 1512, height: 982, dpr: 2 },
      { width: 1470, height: 956, dpr: 2 },
    ],
    cores: [8, 8, 10, 12],
    memory: [8, 8, 16],
    touchPoints: 0,
  },
  android: {
    label: 'Android',
    mobile: true,
    platform: 'Linux armv81',
    uaPlatform: 'Android',
    models: [
      { name: 'Samsung Galaxy S23', ua: 'SM-S911B', webgl: { vendor: 'Qualcomm', renderer: 'Adreno (TM) 740' }, screen: { width: 360, height: 780, dpr: 3 } },
      { name: 'Samsung Galaxy A54', ua: 'SM-A546B', webgl: { vendor: 'ARM', renderer: 'Mali-G68 MC4' }, screen: { width: 384, height: 854, dpr: 2.8125 } },
      { name: 'Google Pixel 8', ua: 'Pixel 8', webgl: { vendor: 'ARM', renderer: 'Mali-G715 MC7' }, screen: { width: 412, height: 915, dpr: 2.625 } },
      { name: 'Xiaomi Redmi Note 13', ua: '23129RAA4G', webgl: { vendor: 'Qualcomm', renderer: 'Adreno (TM) 610' }, screen: { width: 393, height: 873, dpr: 2.75 } },
    ],
    userAgent: (model, v) => `Mozilla/5.0 (Linux; Android 14; ${model.ua}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v}.0.0.0 Mobile Safari/537.36`,
    cores: [8],
    memory: [4, 8, 8],
    touchPoints: 5,
  },
  iphone: {
    label: 'iPhone',
    mobile: true,
    platform: 'iPhone',
    uaPlatform: null, // Safari no expone userAgentData
    models: [
      { name: 'iPhone 13', screen: { width: 390, height: 844, dpr: 3 } },
      { name: 'iPhone 14 Pro', screen: { width: 393, height: 852, dpr: 3 } },
      { name: 'iPhone 15 Pro Max', screen: { width: 430, height: 932, dpr: 3 } },
    ],
    userAgent: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    webgl: { vendor: 'Apple Inc.', renderer: 'Apple GPU' },
    cores: [6],
    memory: [4],
    touchPoints: 5,
  },
};

const DEVICE_OPTIONS = Object.entries(DEVICE_TYPES).map(([id, d]) => ({ id, label: d.label, models: d.models.map((m) => m.name) }));

// Hash estable (FNV-1a) → generador pseudoaleatorio determinista por navegador
function seededRandom(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6D2B79F5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Arma la configuración de dispositivo para un navegador.
 * @param {string} deviceType  windows | mac | android | iphone (otro → windows)
 * @param {string} seed        id del navegador (misma huella en cada apertura)
 * @param {string} timezone
 * @param {object} [opts]
 * @param {string} [opts.model]           nombre exacto del modelo ('' = automático)
 * @param {string} [opts.executablePath]  Chrome que se abrirá (para la versión del UA)
 */
function buildDevice(deviceType, seed, timezone, opts = {}) {
  const type = DEVICE_TYPES[deviceType] ? deviceType : 'windows';
  const d = DEVICE_TYPES[type];
  const rand = seededRandom(`${seed}:${type}`);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  const autoModel = pick(d.models);
  const model = d.models.find((m) => m.name === opts.model) || autoModel;
  const screen = model.screen || pick(d.screens);
  const webgl = model.webgl || d.webgl;
  const userAgent = d.userAgent(model, getChromeMajor(opts.executablePath));

  const fingerprint = {
    screen: { width: screen.width, height: screen.height },
    webgl,
    platform: d.platform,
    languages: ['es-419', 'es', 'en'],
    hardwareConcurrency: pick(d.cores),
    deviceMemory: pick(d.memory),
    timezone: timezone || 'America/Lima',
    maxTouchPoints: d.touchPoints,
    uaData: d.uaPlatform ? { platform: d.uaPlatform, mobile: d.mobile } : null,
  };

  // Ventana: en móviles, del tamaño del teléfono; en PC, una ventana de escritorio normal
  const contextOptions = d.mobile
    ? {
        viewport: { width: screen.width, height: screen.height },
        deviceScaleFactor: screen.dpr,
        isMobile: true,
        hasTouch: true,
      }
    : {
        viewport: null, // usa el tamaño real de la ventana
      };
  const windowSize = d.mobile
    ? { width: screen.width + 16, height: Math.min(screen.height + 90, 1000) }
    : { width: 1280, height: 820 };

  return { type, label: d.label, modelName: model.name, userAgent, fingerprint, contextOptions, windowSize };
}

module.exports = { DEVICE_TYPES, DEVICE_OPTIONS, buildDevice, getChromeMajor };
