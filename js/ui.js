(function (global) {
  'use strict';

  const Algo = global.LISAlgo;
  const Layout = global.LISLayout;
  const Renderer = global.LISRenderer;
  const fmt = Renderer.formatValue;

  const PRESETS = {
    slide:  '4, 1, 13, 7, 0, 2, 8, 11, 3',
    lain:   '10, 9, 2, 5, 3, 7, 101, 18',
    urut:   '1, 2, 3, 4, 5, 6, 7',
    turun:  '9, 8, 7, 6, 5, 4, 3, 2',
    kembar: '3, 3, 1, 4, 4, 2, 5, 5',
  };
  const HISTORY_KEY = 'pohon-lis:riwayat';
  const HISTORY_MAX = 6;

  const state = {
    result: null,
    opts: null,
    selected: 0,
    step: 0,
    total: 0,
    playing: false,
    timer: null,
    hover: null,
    pinned: null,
    logCount: 0,
  };

  const dom = {};
  let renderer = null;

  const $ = (id) => document.getElementById(id);

  function h(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function toast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add('is-visible');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => dom.toast.classList.remove('is-visible'), 2400);
  }

  async function download(blob, filename) {
    const api = global.claude;
    if (api && typeof api.use === 'function') {
      const saver = await api.use('downloads');
      if (saver) {
        await saver.save({ filename, data: blob });
        return;
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const area = h('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      try { document.execCommand('copy') ? resolve() : reject(new Error('copy')); }
      catch (err) { reject(err); }
      area.remove();
    });
  }

  function readOptions() {
    return {
      direction: document.querySelector('input[name="direction"]:checked').value,
      strict: document.querySelector('input[name="ties"]:checked').value === 'strict',
      onlyLongest: dom.onlyLongest.checked,
      animate: dom.animate.checked,
    };
  }

  function relationWord() {
    const base = state.opts.direction === 'increasing' ? 'lebih besar' : 'lebih kecil';
    return state.opts.strict ? base : `${base} atau sama`;
  }

  const currentSolution = () => state.result.solutions[state.selected];

  function setInput(text) {
    dom.input.value = text;
    renderPreview();
  }

  function showError(message) {
    dom.error.hidden = !message;
    dom.error.textContent = message || '';
    dom.input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function renderPreview() {
    const parsed = Algo.parseSequence(dom.input.value);
    dom.preview.textContent = '';
    if (!parsed.ok) {
      showError(dom.input.value.trim() ? parsed.error : '');
      return;
    }
    showError('');
    parsed.values.forEach((v, i) => {
      const chip = h('span', 'preview__chip');
      chip.append(h('span', 'preview__idx', String(i + 1)), h('span', null, fmt(v)));
      dom.preview.append(chip);
    });
  }

  function loadHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; } catch (e) { return []; }
  }

  function pushHistory(values) {
    const text = values.join(', ');
    const list = [text, ...loadHistory().filter((item) => item !== text)].slice(0, HISTORY_MAX);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); } catch (e) { /* abaikan */ }
    renderHistory();
  }

  function renderHistory() {
    const list = loadHistory();
    dom.history.hidden = list.length === 0;
    dom.historyList.textContent = '';
    list.forEach((text) => {
      const btn = h('button', 'pill', text.length > 28 ? text.slice(0, 27) + '…' : text);
      btn.type = 'button';
      btn.title = text;
      btn.addEventListener('click', () => { setInput(text); run({ animate: true }); });
      dom.historyList.append(btn);
    });
  }

  function run({ animate }) {
    const parsed = Algo.parseSequence(dom.input.value);
    if (!parsed.ok) { showError(parsed.error); dom.input.focus(); return false; }
    showError('');

    pause();
    const opts = readOptions();
    const result = Algo.solve(parsed.values, opts);
    const bounds = Layout.layoutTree(result.tree.nodes, result.tree.root);

    state.result = result;
    state.opts = opts;
    state.selected = 0;
    state.hover = null;
    state.pinned = null;
    state.total = result.tree.nodes.length;

    renderer.setTree(result.tree, bounds);
    dom.progress.max = String(state.total);

    renderAnswer();
    renderRibbon();
    renderStats();
    renderDP();
    renderNotice();
    resetLog();

    const animated = animate && opts.animate && state.total > 1;
    setStep(animated ? 1 : state.total);
    if (animated) play();
    pushHistory(parsed.values);
    return true;
  }

  function renderAnswer() {
    const r = state.result;
    const sol = currentSolution();

    dom.chain.textContent = '';
    sol.values.forEach((v, i) => {
      if (i > 0) dom.chain.append(h('span', 'chain__link'));
      const node = h('span', 'chain__node', fmt(v));
      if (fmt(v).length > 3) node.classList.add('is-long');
      dom.chain.append(node);
    });

    dom.summary.textContent =
      `Panjang ${r.length}, diambil dari posisi ${sol.indices.map((i) => i + 1).join(', ')}.`;

    const shown = r.solutions.length;
    const capped = shown < r.dp.count;
    dom.solLabel.textContent = `Solusi ${state.selected + 1} dari ${r.dp.count}`;
    dom.solPrev.disabled = shown <= 1;
    dom.solNext.disabled = shown <= 1;

    dom.solList.textContent = '';
    r.solutions.forEach((s, i) => {
      const li = h('li');
      const btn = h('button', 'solution' + (i === state.selected ? ' is-current' : ''), s.values.map(fmt).join(', '));
      btn.type = 'button';
      btn.addEventListener('click', () => selectSolution(i));
      li.append(btn);
      dom.solList.append(li);
    });
    if (capped) {
      dom.solList.append(h('li', 'solution-more', `Menampilkan ${shown} solusi pertama dari ${r.dp.count}.`));
    }
  }

  function selectSolution(index) {
    const count = state.result.solutions.length;
    state.selected = (index + count) % count;
    renderAnswer();
    renderRibbon();
    updateTreeState();
  }

  function renderRibbon() {
    const { seq } = state.result;
    const picked = new Set(currentSolution().indices);
    const min = Math.min(...seq);
    const max = Math.max(...seq);

    dom.ribbon.textContent = '';
    dom.ribbon.setAttribute(
      'aria-label',
      `Diagram batang untuk ${seq.length} bilangan. Anggota LIS: ${currentSolution().values.map(fmt).join(', ')}.`
    );
    seq.forEach((v, i) => {
      const pct = max === min ? 55 : 14 + 86 * ((v - min) / (max - min));
      const col = h('div', 'bar' + (picked.has(i) ? ' is-lis' : ''));
      const fill = h('div', 'bar__fill');
      fill.style.height = pct + '%';
      col.append(h('span', 'bar__value', fmt(v)), fill, h('span', 'bar__index', String(i + 1)));
      dom.ribbon.append(col);
    });
  }

  function renderStats() {
    const r = state.result;
    const s = r.stats;
    dom.statVertices.textContent = s.vertices.toLocaleString('id-ID');
    dom.statEdges.textContent = s.edges.toLocaleString('id-ID');
    dom.statHeight.textContent = s.height;
    dom.statLeaves.textContent = s.leaves.toLocaleString('id-ID');
    dom.statCount.textContent = r.dp.count.toLocaleString('id-ID');
    dom.statFull.textContent = s.fullSize.toLocaleString('id-ID');

    const ok = r.checks.edgesEqualVMinus1;
    dom.theorem.className = 'badge ' + (ok ? 'badge--ok' : 'badge--bad');
    dom.theorem.textContent = ok ? 'Sesuai Teorema 2-2' : 'Tidak sesuai';
    dom.theoremText.textContent =
      `ε = ${s.edges.toLocaleString('id-ID')} dan v − 1 = ${(s.vertices - 1).toLocaleString('id-ID')}`;
  }

  function renderDP() {
    const r = state.result;
    const { dp, seq } = r;
    const rows = [
      { label: 'i', cells: seq.map((_, i) => String(i + 1)), head: true },
      { label: 'a[i]', cells: seq.map(fmt) },
      { label: 'berakhir di i', cells: dp.endLen, mark: (v) => v === dp.length,
        hint: 'Panjang subsequence terpanjang yang berakhir di posisi i' },
      { label: 'mulai dari i', cells: dp.heightFrom, mark: (v) => v === dp.length,
        hint: 'Panjang subsequence terpanjang yang mulai dari posisi i' },
    ];

    const table = h('table', 'dp');
    rows.forEach((row) => {
      const tr = h('tr');
      const th = h('th', null, row.label);
      th.scope = 'row';
      if (row.hint) th.title = row.hint;
      tr.append(th);
      row.cells.forEach((cell) => {
        const td = h(row.head ? 'th' : 'td', null, String(cell));
        if (row.head) td.scope = 'col';
        if (row.mark && row.mark(cell)) td.classList.add('is-peak');
        tr.append(td);
      });
      table.append(tr);
    });
    dom.dpTable.textContent = '';
    dom.dpTable.append(table);

    const c = r.checks;
    const good = c.lengthMatchesDP && c.countMatchesDP !== false && c.edgesEqualVMinus1;
    dom.verdict.className = 'verdict ' + (good ? 'verdict--ok' : 'verdict--bad');
    if (!good) {
      dom.verdict.textContent = 'Hasil pohon dan DP berbeda. Periksa kembali masukannya.';
    } else if (c.countMatchesDP === null) {
      dom.verdict.textContent = `Panjang pohon dan DP sama: ${r.length}. Jumlah solusi hanya dihitung lewat DP: ${dp.count}.`;
    } else {
      dom.verdict.textContent = `Pohon dan DP sepakat: panjang ${r.length}, ${dp.count} solusi.`;
    }
  }

  function renderNotice() {
    const { tree, stats } = state.result;
    let message = '';
    if (tree.autoPruned) {
      message = `Pohon penuh punya ${stats.fullSize.toLocaleString('id-ID')} simpul, terlalu banyak untuk digambar. Yang tampil hanya cabang menuju LIS.`;
    } else if (tree.pruned) {
      message = 'Hanya cabang yang menuju LIS yang ditampilkan.';
    }
    if (tree.truncated) message += ' Gambar dipotong karena melewati batas simpul.';
    dom.notice.hidden = !message;
    dom.notice.textContent = message;
  }

  function resetLog() {
    dom.log.textContent = '';
    state.logCount = 0;
  }

  function logItem(node) {
    const { tree } = state.result;
    const li = h('li', 'log__item');
    li.style.setProperty('--lvl', Math.min(node.depth, 10));

    let text;
    if (node.index < 0) {
      const n = state.result.seq.length;
      text = tree.pruned
        ? `Mulai dari root kosong. Dari ${n} bilangan, ${node.children.length} yang bisa menuju jalur terpanjang.`
        : `Mulai dari root kosong. Semua ${n} bilangan jadi anak root.`;
    } else {
      const head = `${fmt(node.value)} di posisi ${node.index + 1}: `;
      if (node.children.length) {
        text = head + `anaknya ${node.children.map((c) => fmt(c.value)).join(', ')}.`;
      } else if (tree.pruned) {
        text = head + 'ujung jalur terpanjang.';
      } else {
        text = head + `tidak ada bilangan ${relationWord()} sesudahnya, jadi daun.`;
      }
    }
    li.append(h('span', 'log__level', node.depth === 0 ? 'root' : 'L' + node.depth), h('span', null, text));
    return li;
  }

  function syncLog() {
    const { nodes } = state.result.tree;
    const list = dom.log;
    const done = list.querySelector('.log__final');
    if (done) done.remove();

    while (state.logCount > state.step) { list.lastElementChild.remove(); state.logCount--; }
    while (state.logCount < state.step) { list.append(logItem(nodes[state.logCount])); state.logCount++; }

    list.querySelectorAll('.is-current').forEach((li) => li.classList.remove('is-current'));
    if (list.lastElementChild) list.lastElementChild.classList.add('is-current');

    if (state.step >= state.total) {
      const sol = currentSolution();
      const li = h('li', 'log__item log__final');
      li.append(h('span', 'log__level', 'hasil'),
        h('span', null, `Jalur terpanjang punya ${state.result.length} simpul: ${sol.values.map(fmt).join(', ')}.`));
      list.append(li);
    }
    list.scrollTop = list.scrollHeight;
  }

  function updateTreeState({ clean = false } = {}) {
    if (!state.result) return;
    const complete = clean || state.step >= state.total;
    const trail = new Set();
    const focus = clean ? null : (state.hover !== null ? state.hover : state.pinned);
    if (focus !== null) {
      Algo.pathTo(state.result.tree.nodes[focus]).forEach((n) => trail.add(n.id));
    }
    renderer.applyState({
      visibleCount: clean ? state.total : state.step,
      complete,
      selectedIds: new Set(currentSolution().nodeIds),
      trailIds: trail,
    });
    if (!clean) renderPathBar(focus);
  }

  function renderPathBar(id) {
    const bar = dom.pathbar;
    bar.textContent = '';
    if (id === null) {
      bar.append(h('span', 'pathbar__hint', 'Arahkan kursor ke simpul untuk melihat subsequence yang dibentuk jalurnya. Klik untuk mengunci.'));
      return;
    }
    const node = state.result.tree.nodes[id];
    if (node.index < 0) {
      bar.append(h('span', 'pathbar__hint', 'Root kosong. Semua subsequence berawal dari sini.'));
      return;
    }
    const path = Algo.pathTo(node);
    const chips = h('span', 'pathbar__chips');
    path.forEach((n, i) => {
      if (i > 0) chips.append(h('span', 'pathbar__sep'));
      chips.append(h('span', 'pathbar__chip', fmt(n.value)));
    });
    const best = node.depth + node.height;
    bar.append(
      chips,
      h('span', 'pathbar__info',
        `Panjang ${path.length}. Dari simpul ini jalur bisa diperpanjang sampai ${best}` +
        (state.pinned === id ? ' (terkunci).' : '.'))
    );
  }

  function updateTransport() {
    const atStart = state.step <= 1;
    const atEnd = state.step >= state.total;
    dom.btnFirst.disabled = atStart;
    dom.btnPrev.disabled = atStart;
    dom.btnNext.disabled = atEnd;
    dom.btnLast.disabled = atEnd;
    dom.progress.value = String(state.step);
    dom.progressLabel.textContent = `Simpul ${state.step} dari ${state.total}`;
    dom.btnPlay.classList.toggle('is-playing', state.playing);
    dom.btnPlay.setAttribute('aria-label', state.playing ? 'Jeda' : 'Putar animasi');
  }

  function setStep(step) {
    state.step = Math.max(1, Math.min(state.total, step));
    updateTreeState();
    syncLog();
    updateTransport();
  }

  function speedDelay() {
    return Math.round(900 / Math.pow(Number(dom.speed.value), 1.2));
  }

  function play() {
    if (state.step >= state.total) setStep(1);
    state.playing = true;
    updateTransport();
    tick();
  }

  function pause() {
    state.playing = false;
    clearTimeout(state.timer);
    if (state.result) updateTransport();
  }

  function tick() {
    clearTimeout(state.timer);
    if (!state.playing) return;
    const perTick = Math.max(1, Math.ceil(state.total / 120));
    setStep(state.step + perTick);
    if (state.step >= state.total) { pause(); return; }
    state.timer = setTimeout(tick, speedDelay());
  }

  function onHover(id) {
    state.hover = id;
    updateTreeState();
  }

  function onPick(id) {
    state.pinned = id === null || id === state.pinned ? null : id;
    updateTreeState();
  }

  async function exportTree(kind) {
    if (!state.result) return;
    const wasPlaying = state.playing;
    pause();
    dom.svg.classList.add('is-exporting');
    updateTreeState({ clean: true });
    try {
      if (kind === 'svg') {
        await download(new Blob([renderer.exportSVG()], { type: 'image/svg+xml' }), 'pohon-lis.svg');
      } else {
        await download(await renderer.exportPNG(2), 'pohon-lis.png');
      }
      toast(kind === 'svg' ? 'pohon-lis.svg tersimpan' : 'pohon-lis.png tersimpan');
    } catch (err) {
      toast(err && err.code === 'declined' ? 'Simpan dibatalkan' : 'Gambar gagal diekspor. Coba format lain.');
    } finally {
      dom.svg.classList.remove('is-exporting');
      updateTreeState();
      if (wasPlaying) play();
    }
  }

  function bindForm() {
    dom.form.addEventListener('submit', (e) => { e.preventDefault(); run({ animate: true }); });
    dom.input.addEventListener('input', renderPreview);
    dom.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run({ animate: true }); }
    });

    dom.presets.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset]');
      if (!btn) return;
      setInput(PRESETS[btn.dataset.preset]);
      run({ animate: true });
    });

    dom.btnRandom.addEventListener('click', () => {
      const count = Math.min(Algo.LIMITS.maxItems, Math.max(2, parseInt(dom.randCount.value, 10) || 9));
      const min = parseInt(dom.randMin.value, 10);
      const max = parseInt(dom.randMax.value, 10);
      setInput(Algo.randomSequence(count, Number.isNaN(min) ? 0 : min, Number.isNaN(max) ? 20 : max).join(', '));
      run({ animate: true });
    });

    dom.file.addEventListener('change', () => {
      const file = dom.file.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => { setInput(String(reader.result)); run({ animate: true }); };
      reader.onerror = () => toast('File tidak bisa dibaca.');
      reader.readAsText(file);
      dom.file.value = '';
    });

    document.querySelectorAll('input[name="direction"], input[name="ties"]').forEach((el) =>
      el.addEventListener('change', () => run({ animate: false })));
    dom.onlyLongest.addEventListener('change', () => run({ animate: false }));
  }

  function bindAnswer() {
    dom.solPrev.addEventListener('click', () => selectSolution(state.selected - 1));
    dom.solNext.addEventListener('click', () => selectSolution(state.selected + 1));
    dom.btnCopy.addEventListener('click', () => {
      const sol = currentSolution();
      const text = `LIS = [${sol.values.map(fmt).join(', ')}] (panjang ${state.result.length})`;
      copyText(text).then(() => toast('Hasil disalin'), () => toast('Tidak bisa menyalin. Salin manual dari kartu hasil.'));
    });
  }

  function bindTransport() {
    dom.btnFirst.addEventListener('click', () => { pause(); setStep(1); });
    dom.btnPrev.addEventListener('click', () => { pause(); setStep(state.step - 1); });
    dom.btnNext.addEventListener('click', () => { pause(); setStep(state.step + 1); });
    dom.btnLast.addEventListener('click', () => { pause(); setStep(state.total); });
    dom.btnPlay.addEventListener('click', () => (state.playing ? pause() : play()));
    dom.progress.addEventListener('input', () => { pause(); setStep(Number(dom.progress.value)); });
  }

  function bindTools() {
    dom.btnZoomIn.addEventListener('click', () => renderer.zoomBy(1.25));
    dom.btnZoomOut.addEventListener('click', () => renderer.zoomBy(0.8));
    dom.btnFit.addEventListener('click', () => renderer.fit());
    dom.btnSvg.addEventListener('click', () => exportTree('svg'));
    dom.btnPng.addEventListener('click', () => exportTree('png'));
    dom.btnFull.addEventListener('click', () => {
      if (document.fullscreenElement) { document.exitFullscreen(); return; }
      const req = dom.canvasBlock.requestFullscreen;
      if (req) req.call(dom.canvasBlock).catch(() => toast('Browser tidak mengizinkan layar penuh.'));
      else toast('Browser ini tidak mendukung layar penuh.');
    });
    document.addEventListener('fullscreenchange', () => setTimeout(() => renderer.fit(), 80));
  }

  function bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (!state.result || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key) {
        case ' ': e.preventDefault(); state.playing ? pause() : play(); break;
        case 'ArrowRight': pause(); setStep(state.step + 1); break;
        case 'ArrowLeft': pause(); setStep(state.step - 1); break;
        case 'Home': pause(); setStep(1); break;
        case 'End': pause(); setStep(state.total); break;
        default: return;
      }
      e.preventDefault();
    });
  }

  const ELEMENTS = {
    form: 'seq-form', input: 'seq-input', preview: 'seq-preview', error: 'seq-error',
    onlyLongest: 'chk-onlylongest', animate: 'chk-animate', presets: 'presets',
    randCount: 'rand-count', randMin: 'rand-min', randMax: 'rand-max', btnRandom: 'btn-random',
    file: 'file-input', history: 'history', historyList: 'history-list',
    chain: 'res-chain', summary: 'res-summary', solPrev: 'sol-prev', solNext: 'sol-next',
    solLabel: 'sol-label', btnCopy: 'btn-copy', solList: 'res-all',
    btnFirst: 'btn-first', btnPrev: 'btn-prev', btnPlay: 'btn-play', btnNext: 'btn-next', btnLast: 'btn-last',
    progress: 'tree-progress', progressLabel: 'progress-label', speed: 'speed',
    btnZoomOut: 'btn-zoom-out', btnZoomIn: 'btn-zoom-in', btnFit: 'btn-fit',
    btnSvg: 'btn-svg', btnPng: 'btn-png', btnFull: 'btn-full',
    canvasBlock: 'canvas-block', svg: 'tree-svg', notice: 'tree-notice', pathbar: 'pathbar',
    ribbon: 'ribbon',
    statVertices: 'stat-vertices', statEdges: 'stat-edges', statHeight: 'stat-height',
    statLeaves: 'stat-leaves', statCount: 'stat-count', statFull: 'stat-full',
    theorem: 'theorem-badge', theoremText: 'theorem-text',
    dpTable: 'dp-table', verdict: 'dp-verdict', log: 'log-list', toast: 'toast',
  };

  function init() {
    for (const key in ELEMENTS) dom[key] = $(ELEMENTS[key]);

    renderer = Renderer.create(dom.svg, { onHover, onPick });
    bindForm();
    bindAnswer();
    bindTransport();
    bindTools();
    bindKeyboard();
    renderHistory();

    setInput(PRESETS.slide);
    run({ animate: false });
  }

  global.LISUI = { init };
})(window);
