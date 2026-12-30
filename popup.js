(function () {
  const { MODULES, INITIAL_CARDS, DEFAULT_SETTINGS } = window.LINGOBAR_DATA;
  let settings = { ...DEFAULT_SETTINGS };

  const selModule = document.getElementById('selModule');
  const modDesc = document.getElementById('modDesc');
  const masteryStat = document.getElementById('masteryStat');
  const chkMiniLoop = document.getElementById('chkMiniLoop');
  const rngPrompt = document.getElementById('rngPrompt');
  const valPrompt = document.getElementById('valPrompt');
  const rngReveal = document.getElementById('rngReveal');
  const valReveal = document.getElementById('valReveal');
  const selRest = document.getElementById('selRest');
  const rngFont = document.getElementById('rngFont');
  const valFont = document.getElementById('valFont');
  const btnToggleVisible = document.getElementById('btnToggleVisible');
  const btnPosTop = document.getElementById('btnPosTop');
  const btnPosTopRight = document.getElementById('btnPosTopRight');
  const btnPosBottom = document.getElementById('btnPosBottom');
  const btnStealth = document.getElementById('btnStealth');
  const btnPlayPause = document.getElementById('btnPlayPause');

  MODULES.forEach((m) => {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.label;
    selModule.appendChild(opt);
  });

  function save(patch) {
    settings = { ...settings, ...patch };
    chrome.storage.local.set({ settings });
    render();
  }

  function render() {
    selModule.value = settings.module;
    const mod = MODULES.find((m) => m.id === settings.module) || MODULES[0];
    modDesc.textContent = mod.desc;

    const all = [...(settings.customCards || []), ...INITIAL_CARDS];
    const inMod = all.filter((c) => {
      if (settings.module === 'mix') return true;
      if (settings.module === 'de-all') return c.lang === 'de';
      if (settings.module === 'en-all') return c.lang === 'en';
      return c.module === settings.module;
    });
    const mastered = new Set(settings.masteredIds || []);
    const done = inMod.filter((c) => mastered.has(c.id)).length;
    masteryStat.textContent = `已掌握 ${done}/${inMod.length}`;

    chkMiniLoop.checked = !!settings.miniLoop;
    rngPrompt.value = settings.promptSec || 5;
    valPrompt.textContent = `${settings.promptSec || 5}s`;
    rngReveal.value = settings.revealSec || 12;
    valReveal.textContent = `${settings.revealSec || 12}s`;
    selRest.value = String(settings.restSec || 15);
    const fs = Number(settings.fontSize) || 20;
    rngFont.value = fs;
    valFont.textContent = `${fs}px`;

    btnToggleVisible.textContent = settings.visible === false ? '显示悬浮条' : '隐藏悬浮条';
    btnStealth.textContent = settings.stealth ? '极简伪装：开' : '极简伪装：关';
    btnPlayPause.textContent = settings.playing === false ? '继续节拍' : '暂停节拍';

    const usingCustom = !!settings.customPos;
    btnPosTop.classList.toggle('btn-primary', !usingCustom && settings.position === 'top');
    btnPosTopRight.classList.toggle('btn-primary', !usingCustom && settings.position === 'top-right');
    btnPosBottom.classList.toggle('btn-primary', !usingCustom && settings.position === 'bottom');
  }

  selModule.addEventListener('change', () => save({ module: selModule.value }));
  chkMiniLoop.addEventListener('change', () => save({ miniLoop: chkMiniLoop.checked }));
  rngPrompt.addEventListener('input', () => save({ promptSec: parseInt(rngPrompt.value, 10) }));
  rngReveal.addEventListener('input', () => save({ revealSec: parseInt(rngReveal.value, 10) }));
  selRest.addEventListener('change', () => save({ restSec: parseInt(selRest.value, 10) }));
  rngFont.addEventListener('input', () => save({ fontSize: parseInt(rngFont.value, 10) }));
  btnToggleVisible.addEventListener('click', () => save({ visible: settings.visible === false }));
  btnPosTop.addEventListener('click', () => save({ position: 'top', customPos: null }));
  btnPosTopRight.addEventListener('click', () => save({ position: 'top-right', customPos: null }));
  btnPosBottom.addEventListener('click', () => save({ position: 'bottom', customPos: null }));
  btnStealth.addEventListener('click', () => save({ stealth: !settings.stealth }));
  btnPlayPause.addEventListener('click', () => save({ playing: settings.playing === false }));
  document.getElementById('btnOpenApp').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('app.html') });
  });

  chrome.storage.local.get('settings', (res) => {
    if (res && res.settings) settings = { ...DEFAULT_SETTINGS, ...res.settings };
    render();
  });
})();
