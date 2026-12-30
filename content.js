// Content Script: Shadow-DOM floating lyrics bar with free dragging & live adjustable font size
(function () {
  if (window.top !== window.self) return;
  if (document.getElementById('lingobar-shadow-host')) return;

  const { INITIAL_CARDS, DEFAULT_SETTINGS } = window.LINGOBAR_DATA;

  let settings = { ...DEFAULT_SETTINGS };
  let hoverPaused = false;
  let dragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let cardIdx = 0;
  let roundCount = 0;
  let phase = 'prompt'; // 'prompt' | 'reveal' | 'rest'
  let phaseElapsedMs = 0;
  let lastTick = performance.now();

  // Create Shadow DOM Host
  const host = document.createElement('div');
  host.id = 'lingobar-shadow-host';
  host.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:0;top:12px;';
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .bar {
        --lb-font: 20px;
        pointer-events: auto;
        width: min(860px, 92vw);
        background: rgba(24, 24, 27, 0.94);
        color: #f4f4f5;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 14px;
        padding: 12px 16px;
        box-shadow: 0 10px 32px rgba(0, 0, 0, 0.34);
        backdrop-filter: blur(10px);
        transition: opacity 200ms ease;
        user-select: none;
      }
      .bar.stealth {
        background: rgba(24, 24, 27, 0.74);
        border-color: rgba(255, 255, 255, 0.09);
        box-shadow: 0 2px 12px rgba(0, 0, 0, 0.18);
        padding: 9px 14px;
      }
      .bar.hidden { display: none; }
      .bar.resting { opacity: 0.45; }
      .bar.dragging { cursor: grabbing; box-shadow: 0 14px 40px rgba(0, 0, 0, 0.48); border-color: rgba(96, 165, 250, 0.6); }
      .top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        color: #a1a1aa;
        margin-bottom: 7px;
        cursor: grab;
        touch-action: none;
      }
      .top:active { cursor: grabbing; }
      .left { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
      .grip {
        color: #71717a;
        font-weight: 700;
        letter-spacing: -1px;
        padding-right: 2px;
      }
      .badge {
        background: rgba(255, 255, 255, 0.1);
        color: #e4e4e7;
        padding: 1px 7px;
        border-radius: 5px;
        font-weight: 600;
      }
      .hover-tag {
        display: none;
        background: rgba(59, 130, 246, 0.24);
        color: #93c5fd;
        padding: 1px 7px;
        border-radius: 5px;
        font-weight: 600;
      }
      .hover-tag.show { display: inline-block; }
      .actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
      button {
        background: transparent;
        color: #d4d4d8;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 6px;
        padding: 2px 7px;
        font-size: 12px;
        cursor: pointer;
        line-height: 1.45;
      }
      button:hover { background: rgba(255, 255, 255, 0.14); color: #ffffff; }
      .main {
        font-size: var(--lb-font);
        font-weight: 500;
        line-height: 1.45;
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 4px 0;
      }
      .bar.stealth .main { font-size: calc(var(--lb-font) * 0.9); }
      .sub {
        font-size: max(12px, calc(var(--lb-font) * 0.66));
        color: #a1a1aa;
        margin-top: 6px;
        line-height: 1.4;
      }
      .stress { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 2px; }
      .gender-word-der { color: #60a5fa; font-weight: 700; }
      .gender-word-die { color: #f87171; font-weight: 700; }
      .gender-word-das { color: #4ade80; font-weight: 700; }
      .gender-pill {
        display: inline-flex;
        align-items: center;
        font-size: 0.72em;
        font-weight: 600;
        padding: 1px 9px;
        border-radius: 999px;
        border: 1px solid;
        margin-left: 10px;
        white-space: nowrap;
      }
      .gender-der { color: #60a5fa; background: rgba(96, 165, 250, 0.14); border-color: rgba(96, 165, 250, 0.45); }
      .gender-die { color: #f87171; background: rgba(248, 113, 113, 0.14); border-color: rgba(248, 113, 113, 0.45); }
      .gender-das { color: #4ade80; background: rgba(74, 222, 128, 0.14); border-color: rgba(74, 222, 128, 0.45); }
    </style>
    <div id="bar" class="bar hidden">
      <div id="dragHeader" class="top" title="按住此处可拖动到屏幕任意位置">
        <div class="left">
          <span class="grip">⋮⋮</span>
          <span id="badge" class="badge"></span>
          <span id="phaseLabel"></span>
          <span id="hoverTag" class="hover-tag">悬停已暂停</span>
        </div>
        <div class="actions">
          <span id="counter"></span>
          <button id="btnFontDown" title="缩小字体">A-</button>
          <button id="btnFontUp" title="放大字体">A+</button>
          <button id="btnMaster" title="已掌握，换下一条新词进循环">✓ 已掌握</button>
          <button id="btnStar" title="收藏到下班跟读清单">☆</button>
          <button id="btnNext" title="下一条">→</button>
          <button id="btnHide" title="隐藏（Alt+L 可重新唤出）">×</button>
        </div>
      </div>
      <div id="main" class="main"></div>
      <div id="sub" class="sub"></div>
    </div>
  `;

  document.documentElement.appendChild(host);

  const elBar = shadow.getElementById('bar');
  const elDragHeader = shadow.getElementById('dragHeader');
  const elBadge = shadow.getElementById('badge');
  const elPhase = shadow.getElementById('phaseLabel');
  const elHover = shadow.getElementById('hoverTag');
  const elCounter = shadow.getElementById('counter');
  const elMain = shadow.getElementById('main');
  const elSub = shadow.getElementById('sub');
  const elStar = shadow.getElementById('btnStar');

  function getAllCards() {
    return [...(settings.customCards || []), ...INITIAL_CARDS];
  }

  function getActiveDeck() {
    const mastered = new Set(settings.masteredIds || []);
    const all = getAllCards();
    let list = all.filter((c) => {
      if (settings.module === 'mix') return true;
      if (settings.module === 'de-all') return c.lang === 'de';
      if (settings.module === 'en-all') return c.lang === 'en';
      return c.module === settings.module;
    });
    const unmastered = list.filter((c) => !mastered.has(c.id));
    if (unmastered.length > 0) list = unmastered;

    const isDe = settings.module.startsWith('de');
    if (isDe && settings.miniLoop) {
      list = list.slice(0, settings.miniLoopSize || 10);
    }
    return list.length ? list : INITIAL_CARDS.slice(0, 10);
  }

  function currentCard() {
    const deck = getActiveDeck();
    return deck[cardIdx % deck.length];
  }

  function phaseDurationMs() {
    if (phase === 'prompt') return (settings.promptSec || 5) * 1000;
    if (phase === 'reveal') return (settings.revealSec || 12) * 1000;
    return (settings.restSec || 15) * 1000;
  }

  function clampPosition(x, y) {
    const rect = elBar.getBoundingClientRect();
    const w = rect.width || Math.min(860, window.innerWidth * 0.92);
    const h = rect.height || 100;
    const maxX = Math.max(8, window.innerWidth - w - 8);
    const maxY = Math.max(8, window.innerHeight - h - 8);
    return {
      x: Math.round(Math.max(8, Math.min(x, maxX))),
      y: Math.round(Math.max(8, Math.min(y, maxY)))
    };
  }

  function applyPosition() {
    if (dragging) return;
    if (settings.customPos && typeof settings.customPos.x === 'number' && typeof settings.customPos.y === 'number') {
      const clamped = clampPosition(settings.customPos.x, settings.customPos.y);
      host.style.left = `${clamped.x}px`;
      host.style.top = `${clamped.y}px`;
      host.style.right = 'auto';
      host.style.bottom = 'auto';
      host.style.transform = 'none';
      return;
    }

    if (settings.position === 'bottom') {
      host.style.left = '50%';
      host.style.top = 'auto';
      host.style.bottom = '12px';
      host.style.right = 'auto';
      host.style.transform = 'translateX(-50%)';
    } else if (settings.position === 'top-right') {
      host.style.left = 'auto';
      host.style.right = '14px';
      host.style.top = '12px';
      host.style.bottom = 'auto';
      host.style.transform = 'none';
    } else {
      // default: top center
      host.style.left = '50%';
      host.style.top = '12px';
      host.style.bottom = 'auto';
      host.style.right = 'auto';
      host.style.transform = 'translateX(-50%)';
    }
  }

  function applyFontSize() {
    const fs = Math.max(14, Math.min(32, Number(settings.fontSize) || 20));
    elBar.style.setProperty('--lb-font', `${fs}px`);
  }

  function render() {
    applyFontSize();
    if (settings.visible === false) {
      elBar.classList.add('hidden');
      return;
    }
    elBar.classList.remove('hidden');
    elBar.classList.toggle('stealth', !!settings.stealth);
    elBar.classList.toggle('resting', phase === 'rest');
    elHover.classList.toggle('show', hoverPaused);

    const deck = getActiveDeck();
    const allInMod = getAllCards().filter((c) => {
      if (settings.module === 'mix') return true;
      if (settings.module === 'de-all') return c.lang === 'de';
      if (settings.module === 'en-all') return c.lang === 'en';
      return c.module === settings.module;
    });
    const card = currentCard();
    const starred = new Set(settings.starredIds || []);

    elBadge.textContent = card.tag;
    elCounter.textContent = deck.length < allInMod.length
      ? `本组 ${(cardIdx % deck.length) + 1}/${deck.length} · 词库 ${allInMod.length}`
      : `${(cardIdx % deck.length) + 1}/${deck.length}`;
    elStar.textContent = starred.has(card.id) ? '★' : '☆';

    if (phase === 'prompt') {
      elPhase.textContent = `① 脑内抢答`;
      if (card.lang === 'en') {
        elMain.innerHTML = `<span>${card.prompt}</span>`;
        elSub.textContent = card.b1 ? `B1：${card.b1} → 心里换成自然口语` : '心里用英语口语组织一遍…';
      } else {
        const showCloze = settings.miniLoop && card.cloze && roundCount % 2 === 1;
        elMain.innerHTML = showCloze ? `<span>${card.cloze}</span>` : `<span>${card.prompt}</span>`;
        elSub.textContent = showCloze
          ? `提示：${card.prompt}`
          : (card.cloze ? `骨架：${card.cloze}` : '心里组织德语句子与词性…');
      }
    } else if (phase === 'reveal') {
      elPhase.textContent = `② 揭晓对照`;
      elMain.innerHTML = card.targetHtml;
      elSub.textContent = `${card.skeleton}${card.note ? ' · ' + card.note : ''}`;
    } else {
      elPhase.textContent = `③ 冷却休眠`;
      elMain.innerHTML = `<span style="color:#a1a1aa;font-size:0.8em;">${card.skeleton}</span>`;
      elSub.textContent = '专注工作即可，稍后自动切换下一条（按住顶部可拖动，Alt+L 隐藏）';
    }

    applyPosition();
  }

  function advancePhase() {
    phaseElapsedMs = 0;
    if (phase === 'prompt') {
      phase = 'reveal';
    } else if (phase === 'reveal') {
      phase = 'rest';
    } else {
      phase = 'prompt';
      const deck = getActiveDeck();
      cardIdx = (cardIdx + 1) % deck.length;
      if (cardIdx === 0) roundCount++;
    }
    render();
  }

  function saveSettingsPatch(patch) {
    settings = { ...settings, ...patch };
    chrome.storage.local.set({ settings });
  }

  // --- FREE DRAGGING ---
  elDragHeader.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    elBar.classList.add('dragging');
    const rect = elBar.getBoundingClientRect();
    dragOffsetX = e.clientX - rect.left;
    dragOffsetY = e.clientY - rect.top;
    // Switch host to absolute pixel coordinates smoothly
    host.style.left = `${rect.left}px`;
    host.style.top = `${rect.top}px`;
    host.style.right = 'auto';
    host.style.bottom = 'auto';
    host.style.transform = 'none';
    try { elDragHeader.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });

  elDragHeader.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const pos = clampPosition(e.clientX - dragOffsetX, e.clientY - dragOffsetY);
    host.style.left = `${pos.x}px`;
    host.style.top = `${pos.y}px`;
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    elBar.classList.remove('dragging');
    try { elDragHeader.releasePointerCapture(e.pointerId); } catch (_) {}
    const rect = elBar.getBoundingClientRect();
    const pos = clampPosition(rect.left, rect.top);
    saveSettingsPatch({ customPos: pos });
  }

  elDragHeader.addEventListener('pointerup', endDrag);
  elDragHeader.addEventListener('pointercancel', endDrag);
  window.addEventListener('resize', applyPosition);

  // Hover to pause
  elBar.addEventListener('mouseenter', () => {
    hoverPaused = true;
    elHover.classList.add('show');
  });
  elBar.addEventListener('mouseleave', () => {
    hoverPaused = false;
    elHover.classList.remove('show');
  });

  // Buttons
  shadow.getElementById('btnFontDown').addEventListener('click', () => {
    const next = Math.max(14, (Number(settings.fontSize) || 20) - 2);
    saveSettingsPatch({ fontSize: next });
    render();
  });

  shadow.getElementById('btnFontUp').addEventListener('click', () => {
    const next = Math.min(32, (Number(settings.fontSize) || 20) + 2);
    saveSettingsPatch({ fontSize: next });
    render();
  });

  shadow.getElementById('btnNext').addEventListener('click', () => {
    const deck = getActiveDeck();
    cardIdx = (cardIdx + 1) % deck.length;
    if (cardIdx === 0) roundCount++;
    phase = 'prompt';
    phaseElapsedMs = 0;
    render();
  });

  shadow.getElementById('btnStar').addEventListener('click', () => {
    const card = currentCard();
    const set = new Set(settings.starredIds || []);
    if (set.has(card.id)) set.delete(card.id);
    else set.add(card.id);
    saveSettingsPatch({ starredIds: [...set] });
    render();
  });

  shadow.getElementById('btnMaster').addEventListener('click', () => {
    const card = currentCard();
    const set = new Set(settings.masteredIds || []);
    set.add(card.id);
    saveSettingsPatch({ masteredIds: [...set] });
    phase = 'prompt';
    phaseElapsedMs = 0;
    render();
  });

  shadow.getElementById('btnHide').addEventListener('click', () => {
    saveSettingsPatch({ visible: false });
    render();
  });

  // Quiet scheduler (only ticks when tab is visible)
  setInterval(() => {
    const now = performance.now();
    const dt = Math.min(now - lastTick, 500);
    lastTick = now;
    if (!document.hidden && settings.visible !== false && settings.playing !== false && !hoverPaused && !dragging) {
      phaseElapsedMs += dt;
      if (phaseElapsedMs >= phaseDurationMs()) {
        advancePhase();
      }
    }
  }, 250);

  // Sync with chrome.storage
  chrome.storage.local.get('settings', (res) => {
    if (res && res.settings) {
      settings = { ...DEFAULT_SETTINGS, ...res.settings };
    } else {
      chrome.storage.local.set({ settings });
    }
    render();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    const prevModule = settings.module;
    settings = { ...DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
    if (settings.module !== prevModule) {
      cardIdx = 0;
      roundCount = 0;
      phase = 'prompt';
      phaseElapsedMs = 0;
    }
    render();
  });
})();
