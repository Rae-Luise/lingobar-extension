(function () {
  const { MODULES, INITIAL_CARDS, DEFAULT_SETTINGS } = window.LINGOBAR_DATA;
  let settings = { ...DEFAULT_SETTINGS };
  let hoverPaused = false;
  let cardIdx = 0;
  let roundCount = 0;
  let phase = 'reveal';
  let phaseElapsedMs = 0;
  let lastTick = performance.now();
  let docPiPWin = null;
  let commuteRunning = false;
  let commuteTimer = null;
  let commuteIdx = 0;

  const elBar = document.getElementById('lyricsBar');
  const elBadge = document.getElementById('barBadge');
  const elPhase = document.getElementById('barPhase');
  const elHover = document.getElementById('barHover');
  const elCounter = document.getElementById('barCounter');
  const elMain = document.getElementById('barMain');
  const elSub = document.getElementById('barSub');
  const elStar = document.getElementById('btnStar');
  const elPlayPause = document.getElementById('btnPlayPause');
  const elNotice = document.getElementById('pipNotice');

  function allCards() {
    return [...(settings.customCards || []), ...INITIAL_CARDS];
  }

  function cardsForModule(modId) {
    const all = allCards();
    return all.filter((c) => {
      if (modId === 'mix') return true;
      if (modId === 'de-all') return c.lang === 'de';
      if (modId === 'en-all') return c.lang === 'en';
      return c.module === modId;
    });
  }

  function getActiveDeck() {
    const mastered = new Set(settings.masteredIds || []);
    let list = cardsForModule(settings.module);
    const unmastered = list.filter((c) => !mastered.has(c.id));
    if (unmastered.length) list = unmastered;
    if (settings.module.startsWith('de') && settings.miniLoop) {
      list = list.slice(0, settings.miniLoopSize || 10);
    }
    return list.length ? list : INITIAL_CARDS.slice(0, 6);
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

  function save(patch) {
    settings = { ...settings, ...patch };
    chrome.storage.local.set({ settings });
    renderAll();
  }

  function renderBar() {
    const deck = getActiveDeck();
    const card = currentCard();
    const starred = new Set(settings.starredIds || []);
    elBadge.textContent = card.tag;
    elCounter.textContent = `${(cardIdx % deck.length) + 1} / ${deck.length}`;
    elStar.textContent = starred.has(card.id) ? '★ 已收藏' : '☆ 收藏跟读';
    elHover.classList.toggle('hidden', !hoverPaused);
    elPlayPause.textContent = settings.playing === false ? '继续节拍' : '暂停节拍';

    if (phase === 'prompt') {
      elPhase.textContent = `① 脑内抢答（${settings.promptSec || 5}s）`;
      if (card.lang === 'en') {
        elMain.innerHTML = `<span>${card.prompt}</span>`;
        elSub.textContent = card.b1 ? `B1：${card.b1} → 心里换成更地道的口语` : '心里用英语口语组织一遍…';
      } else {
        const showCloze = settings.miniLoop && card.cloze && roundCount % 2 === 1;
        elMain.innerHTML = showCloze ? `<span>${card.cloze}</span>` : `<span>${card.prompt}</span>`;
        elSub.textContent = showCloze ? `提示：${card.prompt}` : (card.cloze ? `骨架：${card.cloze}` : '心里组织德语句子与词性…');
      }
    } else if (phase === 'reveal') {
      elPhase.textContent = `② 揭晓对照（${settings.revealSec || 12}s）`;
      elMain.innerHTML = card.targetHtml;
      elSub.textContent = `${card.skeleton}${card.note ? ' · ' + card.note : ''}`;
    } else {
      elPhase.textContent = '③ 冷却休眠中';
      elMain.innerHTML = `<span style="color:var(--muted);font-size:15px;">${card.skeleton}</span>`;
      elSub.textContent = '安静专注工作即可，稍后自动切下一条…';
    }
    syncDocPiP();
  }

  function renderModules() {
    const grid = document.getElementById('moduleGrid');
    const mastered = new Set(settings.masteredIds || []);
    grid.innerHTML = MODULES.map((m) => {
      const list = cardsForModule(m.id);
      const done = list.filter((c) => mastered.has(c.id)).length;
      const active = settings.module === m.id ? 'active' : '';
      return `
        <button class="mod-chip ${active}" data-mod="${m.id}">
          <div class="m-title">${m.label}</div>
          <div class="m-sub">${m.desc}</div>
          <div class="m-sub" style="margin-top:6px;color:#93c5fd;">进度 ${done} / ${list.length}</div>
        </button>
      `;
    }).join('');
    grid.querySelectorAll('[data-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cardIdx = 0;
        roundCount = 0;
        phase = 'reveal';
        phaseElapsedMs = 0;
        save({ module: btn.dataset.mod });
      });
    });
  }

  function renderLists() {
    const all = allCards();
    const starred = new Set(settings.starredIds || []);
    const mastered = new Set(settings.masteredIds || []);
    document.getElementById('starCount').textContent = starred.size;

    const starList = document.getElementById('starredList');
    const sCards = all.filter((c) => starred.has(c.id));
    starList.innerHTML = sCards.length
      ? sCards.map((c) => `
          <div class="deck-item">
            <div>
              <div class="muted">${c.tag} · ${c.prompt}</div>
              <div style="font-size:14px;margin-top:3px;display:flex;flex-wrap:wrap;align-items:baseline;">${c.targetHtml}</div>
            </div>
            <button class="btn btn-sm" data-speak="${c.id}">🔊 试听</button>
          </div>
        `).join('')
      : '<div class="muted" style="text-align:center;padding:12px;">暂无收藏词卡，白天看到想练顺嘴的句子点一下 ☆ 即可。</div>';

    starList.querySelectorAll('[data-speak]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = all.find((x) => x.id === btn.dataset.speak);
        if (c) speakText(c.targetPlain, c.lang);
      });
    });

    const deckEl = document.getElementById('deckList');
    const currentList = cardsForModule(settings.module);
    deckEl.innerHTML = currentList.map((c) => {
      const isM = mastered.has(c.id);
      return `
        <div class="deck-item ${isM ? 'mastered' : ''}">
          <div>
            <div class="muted">${c.tag} · ${c.prompt}</div>
            <div style="font-size:14px;margin-top:4px;display:flex;flex-wrap:wrap;align-items:baseline;">${c.targetHtml}</div>
            <div class="muted" style="margin-top:4px;">${c.note || c.skeleton}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <button class="btn btn-sm" data-master="${c.id}">${isM ? '已掌握' : '标记掌握'}</button>
            <button class="btn btn-sm" data-star="${c.id}">${starred.has(c.id) ? '★' : '☆'}</button>
          </div>
        </div>
      `;
    }).join('');

    deckEl.querySelectorAll('[data-master]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const set = new Set(settings.masteredIds || []);
        if (set.has(btn.dataset.master)) set.delete(btn.dataset.master);
        else set.add(btn.dataset.master);
        save({ masteredIds: [...set] });
      });
    });
    deckEl.querySelectorAll('[data-star]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const set = new Set(settings.starredIds || []);
        if (set.has(btn.dataset.star)) set.delete(btn.dataset.star);
        else set.add(btn.dataset.star);
        save({ starredIds: [...set] });
      });
    });
  }

  function renderAll() {
    renderBar();
    renderModules();
    renderLists();
  }

  function advancePhase() {
    phaseElapsedMs = 0;
    if (phase === 'prompt') phase = 'reveal';
    else if (phase === 'reveal') phase = 'rest';
    else {
      phase = 'prompt';
      const deck = getActiveDeck();
      cardIdx = (cardIdx + 1) % deck.length;
      if (cardIdx === 0) roundCount++;
    }
    renderBar();
  }

  setInterval(() => {
    const now = performance.now();
    const dt = Math.min(now - lastTick, 500);
    lastTick = now;
    if (settings.playing !== false && !hoverPaused) {
      phaseElapsedMs += dt;
      if (phaseElapsedMs >= phaseDurationMs()) advancePhase();
    }
  }, 200);

  elBar.addEventListener('mouseenter', () => { hoverPaused = true; renderBar(); });
  elBar.addEventListener('mouseleave', () => { hoverPaused = false; renderBar(); });

  document.getElementById('btnNext').addEventListener('click', () => {
    const deck = getActiveDeck();
    cardIdx = (cardIdx + 1) % deck.length;
    if (cardIdx === 0) roundCount++;
    phase = 'prompt';
    phaseElapsedMs = 0;
    renderBar();
  });

  document.getElementById('btnStar').addEventListener('click', () => {
    const card = currentCard();
    const set = new Set(settings.starredIds || []);
    if (set.has(card.id)) set.delete(card.id);
    else set.add(card.id);
    save({ starredIds: [...set] });
  });

  document.getElementById('btnMaster').addEventListener('click', () => {
    const card = currentCard();
    const set = new Set(settings.masteredIds || []);
    set.add(card.id);
    phase = 'prompt';
    phaseElapsedMs = 0;
    save({ masteredIds: [...set] });
  });

  elPlayPause.addEventListener('click', () => save({ playing: settings.playing === false }));
  document.getElementById('btnResetMastery').addEventListener('click', () => save({ masteredIds: [] }));

  // --- DOCUMENT PICTURE-IN-PICTURE (SYSTEM-WIDE ALWAYS-ON-TOP BAR) ---
  function syncDocPiP() {
    if (!docPiPWin || docPiPWin.closed) return;
    const d = docPiPWin.document;
    const card = currentCard();
    const mainEl = d.getElementById('pipMain');
    if (!mainEl) return;
    d.getElementById('pipBadge').textContent = card.tag;
    d.getElementById('pipPhase').textContent = hoverPaused ? '已悬停暂停' : (phase === 'prompt' ? '① 脑内抢答' : phase === 'reveal' ? '② 揭晓对照' : '③ 冷却');
    mainEl.innerHTML = elMain.innerHTML;
    d.getElementById('pipSub').textContent = elSub.textContent;
    const starred = new Set(settings.starredIds || []);
    d.getElementById('pipStar').textContent = starred.has(card.id) ? '★' : '☆';
  }

  document.getElementById('btnDocPiP').addEventListener('click', async () => {
    if (!('documentPictureInPicture' in window)) {
      elNotice.textContent = '当前浏览器版本不支持 Document Picture-in-Picture，建议升级至最新 Chrome 或 Edge。';
      elNotice.classList.remove('hidden');
      return;
    }
    if (docPiPWin && !docPiPWin.closed) {
      docPiPWin.close();
      docPiPWin = null;
      document.getElementById('btnDocPiP').textContent = '💻 弹出跨软件置顶细条';
      return;
    }
    const fs = Math.max(14, Math.min(32, Number(settings.fontSize) || 20));
    docPiPWin = await window.documentPictureInPicture.requestWindow({ width: 720, height: Math.max(136, fs * 6 + 32) });
    docPiPWin.document.head.innerHTML = `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
        body { background: #18181b; color: #f4f4f5; padding: 12px 16px; height: 100vh; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
        .top { display: flex; justify-content: space-between; align-items: center; font-size: 12px; color: #a1a1aa; }
        .left { display: flex; gap: 8px; align-items: center; }
        .badge { background: #27272a; color: #e4e4e7; padding: 1px 6px; border-radius: 5px; font-weight: 600; }
        .main { font-size: ${fs}px; font-weight: 500; line-height: 1.45; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 0; }
        .sub { font-size: ${Math.max(12, Math.round(fs * 0.66))}px; color: #a1a1aa; line-height: 1.35; }
        .btns { display: flex; gap: 5px; }
        button { background: transparent; color: #d4d4d8; border: 1px solid #3f3f46; border-radius: 5px; padding: 2px 7px; font-size: 12px; cursor: pointer; }
        .stress { text-decoration: underline; text-underline-offset: 2px; }
        .gender-word-der { color: #60a5fa; font-weight: 700; }
        .gender-word-die { color: #f87171; font-weight: 700; }
        .gender-word-das { color: #4ade80; font-weight: 700; }
        .gender-pill { display: inline-flex; font-size: 0.72em; font-weight: 600; padding: 1px 8px; border-radius: 999px; border: 1px solid; margin-left: 8px; white-space: nowrap; }
        .gender-der { color: #60a5fa; border-color: rgba(96,165,250,0.45); background: rgba(96,165,250,0.14); }
        .gender-die { color: #f87171; border-color: rgba(248,113,113,0.45); background: rgba(248,113,113,0.14); }
        .gender-das { color: #4ade80; border-color: rgba(74,222,128,0.45); background: rgba(74,222,128,0.14); }
      </style>
    `;
    docPiPWin.document.body.innerHTML = `
      <div class="top">
        <div class="left"><span id="pipBadge" class="badge"></span><span id="pipPhase"></span></div>
        <div class="btns">
          <button id="pipMaster" title="已掌握">✓</button>
          <button id="pipStar" title="收藏">☆</button>
          <button id="pipNext" title="下一条">→</button>
        </div>
      </div>
      <div id="pipMain" class="main"></div>
      <div id="pipSub" class="sub"></div>
    `;
    docPiPWin.document.body.addEventListener('mouseenter', () => { hoverPaused = true; syncDocPiP(); });
    docPiPWin.document.body.addEventListener('mouseleave', () => { hoverPaused = false; syncDocPiP(); });
    docPiPWin.document.getElementById('pipNext').addEventListener('click', () => document.getElementById('btnNext').click());
    docPiPWin.document.getElementById('pipStar').addEventListener('click', () => document.getElementById('btnStar').click());
    docPiPWin.document.getElementById('pipMaster').addEventListener('click', () => document.getElementById('btnMaster').click());
    docPiPWin.addEventListener('pagehide', () => {
      docPiPWin = null;
      document.getElementById('btnDocPiP').textContent = '💻 弹出跨软件置顶细条';
    });
    document.getElementById('btnDocPiP').textContent = '关闭置顶细条';
    syncDocPiP();
  });

  // --- AUDIO SHADOWING ---
  function speakText(text, lang, onDone) {
    if (!('speechSynthesis' in window)) {
      if (onDone) setTimeout(onDone, 1500);
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'de' ? 'de-DE' : 'en-US';
    u.rate = parseFloat(document.getElementById('selSpeechRate').value || '0.92');
    u.onend = () => onDone && onDone();
    u.onerror = () => onDone && onDone();
    window.speechSynthesis.speak(u);
  }

  function getCommuteQueue() {
    const src = document.getElementById('selCommuteSource').value;
    const all = allCards();
    if (src === 'starred') {
      const s = new Set(settings.starredIds || []);
      const list = all.filter((c) => s.has(c.id));
      return list.length ? list : getActiveDeck();
    }
    if (src === 'current') return getActiveDeck();
    if (src === 'de') return all.filter((c) => c.lang === 'de');
    return all.filter((c) => c.lang === 'en');
  }

  function runCommuteStep() {
    if (!commuteRunning) return;
    const q = getCommuteQueue();
    const card = q[commuteIdx % q.length];
    const gap = parseInt(document.getElementById('selShadowGap').value || '4', 10);
    document.getElementById('commuteBadge').textContent = `🔊 朗读中 (${(commuteIdx % q.length) + 1}/${q.length}) · ${card.tag}`;
    document.getElementById('commuteSentence').innerHTML = card.targetHtml;
    document.getElementById('commuteHint').textContent = `${card.prompt} · ${card.note || ''}`;

    speakText(card.targetPlain, card.lang, () => {
      if (!commuteRunning) return;
      let left = gap;
      document.getElementById('commuteBadge').textContent = `🗣️ 轮到你开口跟读… (${left}s)`;
      const tick = () => {
        if (!commuteRunning) return;
        left--;
        if (left > 0) {
          document.getElementById('commuteBadge').textContent = `🗣️ 轮到你开口跟读… (${left}s)`;
          commuteTimer = setTimeout(tick, 1000);
        } else {
          commuteIdx++;
          runCommuteStep();
        }
      };
      commuteTimer = setTimeout(tick, 1000);
    });
  }

  document.getElementById('btnCommutePlay').addEventListener('click', () => {
    const btn = document.getElementById('btnCommutePlay');
    if (commuteRunning) {
      commuteRunning = false;
      clearTimeout(commuteTimer);
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      btn.textContent = '▶ 开始跟读';
      document.getElementById('commuteBadge').textContent = '已暂停';
    } else {
      commuteRunning = true;
      btn.textContent = '⏹ 停止跟读';
      runCommuteStep();
    }
  });

  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === target));
      ['modules', 'commute', 'deck'].forEach((t) => {
        document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== target);
      });
    });
  });

  // Quick add form
  document.getElementById('addForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const mod = document.getElementById('inpModule').value;
    const lang = mod.startsWith('de') ? 'de' : 'en';
    const prompt = document.getElementById('inpPrompt').value.trim();
    const target = document.getElementById('inpTarget').value.trim();
    const nounTag = document.getElementById('inpNounTag').value.trim();
    if (!prompt || !target) return;

    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let sentHtml = esc(target);
    let pillHtml = '';
    if (lang === 'de' && nounTag) {
      const m = nounTag.match(/^(der|die|das)\s+([A-Za-zÄÖÜäöüß-]+)/i);
      if (m) {
        const art = m[1].toLowerCase();
        const noun = m[2];
        const re = new RegExp(`(${noun.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i');
        sentHtml = sentHtml.replace(re, `<span class="gender-word-${art}">$1</span>`);
        pillHtml = `<span class="gender-pill gender-${art}">${esc(nounTag)}</span>`;
      }
    }

    const newCard = {
      id: `custom-${Date.now()}`,
      lang,
      module: mod,
      tag: lang === 'de' ? '自定义 DE' : '自定义 EN',
      prompt: `“${esc(prompt)}”`,
      targetHtml: `<span>${sentHtml}</span>${pillHtml}`,
      targetPlain: target,
      skeleton: nounTag || target,
      note: '自定义词卡'
    };
    const nextCustom = [newCard, ...(settings.customCards || [])];
    const nextStarred = [...new Set([...(settings.starredIds || []), newCard.id])];
    document.getElementById('inpPrompt').value = '';
    document.getElementById('inpTarget').value = '';
    document.getElementById('inpNounTag').value = '';
    cardIdx = 0;
    phase = 'reveal';
    phaseElapsedMs = 0;
    save({ module: mod, customCards: nextCustom, starredIds: nextStarred });
  });

  document.getElementById('btnBulkImport').addEventListener('click', () => {
    const raw = document.getElementById('bulkInput').value.trim();
    if (!raw) return;
    const mod = document.getElementById('inpModule').value;
    const lang = mod.startsWith('de') ? 'de' : 'en';
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const added = [];
    lines.forEach((line, idx) => {
      const parts = line.split(/[|\t]/).map((p) => p.trim());
      if (parts.length < 2) return;
      const [prompt, target, nounTag = ''] = parts;
      let sentHtml = esc(target);
      let pillHtml = '';
      if (lang === 'de' && nounTag) {
        const m = nounTag.match(/^(der|die|das)\s+([A-Za-zÄÖÜäöüß-]+)/i);
        if (m) {
          const art = m[1].toLowerCase();
          const noun = m[2];
          const re = new RegExp(`(${noun.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'i');
          sentHtml = sentHtml.replace(re, `<span class="gender-word-${art}">$1</span>`);
          pillHtml = `<span class="gender-pill gender-${art}">${esc(nounTag)}</span>`;
        }
      }
      added.push({
        id: `bulk-${Date.now()}-${idx}`,
        lang,
        module: mod,
        tag: lang === 'de' ? '批量导入 DE' : '批量导入 EN',
        prompt: `“${esc(prompt)}”`,
        targetHtml: `<span>${sentHtml}</span>${pillHtml}`,
        targetPlain: target,
        skeleton: nounTag || target,
        note: '批量导入词卡'
      });
    });
    if (!added.length) {
      document.getElementById('bulkStatus').textContent = '未识别到有效行，请用 | 或 Tab 分隔「中文 | 目标句」。';
      return;
    }
    document.getElementById('bulkInput').value = '';
    document.getElementById('bulkStatus').textContent = `已导入 ${added.length} 条到 ${mod}！`;
    save({ module: mod, customCards: [...added, ...(settings.customCards || [])] });
  });

  chrome.storage.local.get('settings', (res) => {
    if (res && res.settings) settings = { ...DEFAULT_SETTINGS, ...res.settings };
    renderAll();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.settings) return;
    settings = { ...DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
    renderAll();
  });
})();
