(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const COLORS = { X: '#5eead4', O: '#ff7a9c' };

  const boardEl = document.getElementById('board');
  const statusEl = document.getElementById('status');
  const threatLayer = document.getElementById('threatLayer');
  const winLayer = document.getElementById('winLayer');
  const fx = document.getElementById('fx');
  const hintEl = document.getElementById('hint');

  let board, over, busy, cells = [], bolts = [], boltTimer = null;
  const score = { X: 0, O: 0, D: 0 };

  const center = i => ({ x: (i % 3) * 100 + 50, y: Math.floor(i / 3) * 100 + 50 });
  const svg = (tag, attrs = {}) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  };
  const markSvg = m => m === 'X'
    ? '<svg class="mark x" viewBox="0 0 100 100"><path d="M26 26 L74 74 M74 26 L26 74"/></svg>'
    : '<svg class="mark o" viewBox="0 0 100 100"><circle cx="50" cy="50" r="26"/></svg>';

  /* ---------- 建立棋盤 ---------- */
  function build() {
    boardEl.innerHTML = ''; cells = [];
    for (let i = 0; i < 9; i++) {
      const b = document.createElement('button');
      b.className = `cell r${Math.floor(i / 3)} c${i % 3}`;
      b.setAttribute('aria-label', `第 ${Math.floor(i / 3) + 1} 列第 ${(i % 3) + 1} 欄`);
      b.innerHTML = `<div class="ghost">${markSvg('X')}</div>`;
      b.addEventListener('click', () => humanMove(i));
      boardEl.appendChild(b); cells.push(b);
    }
  }

  function reset() {
    board = Array(9).fill(null); over = false; busy = false;
    clearThreats(); winLayer.innerHTML = '';
    build();
    boardEl.classList.add('can-play');
    setStatus('輪到你下 X');
  }

  function setStatus(t) { statusEl.textContent = t; }

  /* ---------- 落子 ---------- */
  function place(i, mark) {
    board[i] = mark;
    const c = cells[i];
    c.classList.add('filled'); c.disabled = true;
    const p = document.createElement('div');
    p.className = 'piece'; p.innerHTML = markSvg(mark);
    c.appendChild(p);
    spawnDust(c, COLORS[mark]);
    Sound.place(mark);
    updateThreats();
  }

  function spawnDust(cell, color) {
    const made = [];
    const ring = document.createElement('div');
    ring.className = 'ripple'; ring.style.setProperty('--fx', color);
    made.push(ring);
    for (let k = 0; k < 8; k++) {
      const d = document.createElement('span');
      const a = (Math.PI * 2 * k) / 8 + Math.random() * 0.5, r = 26 + Math.random() * 22;
      d.className = 'dust';
      d.style.setProperty('--fx', color);
      d.style.setProperty('--dx', Math.cos(a) * r + 'px');
      d.style.setProperty('--dy', Math.sin(a) * r + 'px');
      made.push(d);
    }
    made.forEach(e => cell.appendChild(e));
    setTimeout(() => made.forEach(e => e.remove()), 750);
  }

  function humanMove(i) {
    if (over || busy || board[i]) return;
    Sound.unlock();
    place(i, 'X');
    if (afterMove()) return;
    busy = true;
    boardEl.classList.remove('can-play');
    setStatus('電腦思考中…');
    setTimeout(() => {
      place(bestMove(board), 'O');
      busy = false;
      if (afterMove()) return;
      boardEl.classList.add('can-play');
      setStatus('輪到你下 X');
    }, 650);
  }

  // 回傳 true 代表遊戲結束
  function afterMove() {
    const w = checkWinner(board);
    if (w) { finish(w); return true; }
    if (isFull(board)) { finish(null); return true; }
    return false;
  }

  /* ---------- 聽牌警告:電流連線 + 空格閃爍 ---------- */
  function boltPath(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux, trim = 22;
    const A = { x: a.x + ux * trim, y: a.y + uy * trim };
    const B = { x: b.x - ux * trim, y: b.y - uy * trim };
    const segs = 9;
    let d = `M${A.x.toFixed(1)} ${A.y.toFixed(1)}`;
    for (let i = 1; i < segs; i++) {
      const t = i / segs, off = (Math.random() - 0.5) * 10;
      d += ` L${(A.x + (B.x - A.x) * t + nx * off).toFixed(1)} ${(A.y + (B.y - A.y) * t + ny * off).toFixed(1)}`;
    }
    return d + ` L${B.x.toFixed(1)} ${B.y.toFixed(1)}`;
  }

  function clearThreats() {
    threatLayer.innerHTML = ''; bolts = [];
    clearInterval(boltTimer); boltTimer = null;
    cells.forEach(c => c.classList.remove('threat'));
  }

  function updateThreats() {
    clearThreats();
    if (over) return;
    for (const line of LINES) {
      for (const m of ['X', 'O']) {
        const mine = line.filter(i => board[i] === m);
        const empty = line.filter(i => !board[i]);
        if (mine.length !== 2 || empty.length !== 1) continue;
        const glow = svg('path', { class: 'bolt-glow', stroke: COLORS[m] });
        const core = svg('path', { class: 'bolt-core' });
        threatLayer.append(glow, core);
        bolts.push({ a: center(mine[0]), b: center(mine[1]), glow, core });
        const c = cells[empty[0]];
        c.classList.add('threat'); c.style.setProperty('--tc', COLORS[m]);
      }
    }
    if (bolts.length) {
      const jitter = () => bolts.forEach(o => {
        const d = boltPath(o.a, o.b);
        o.glow.setAttribute('d', d); o.core.setAttribute('d', d);
      });
      jitter();
      boltTimer = setInterval(jitter, 75);
    }
  }

  /* ---------- 結算 ---------- */
  function finish(w) {
    over = true; busy = true;
    boardEl.classList.remove('can-play');
    clearThreats();
    cells.forEach(c => c.disabled = true);

    if (!w) {
      score.D++; setStatus('平手 🤝');
      Sound.draw();
    } else {
      const humanWon = w.mark === 'X';
      score[w.mark]++;
      setStatus(humanWon ? '你贏了!🎉' : '電腦獲勝,再試一次吧 😢');
      humanWon ? Sound.win() : Sound.lose();
      drawWinLine(w);
      cells.forEach((c, i) => {
        const k = w.line.indexOf(i);
        if (k >= 0) { c.classList.add('win'); c.style.setProperty('--k', k); }
        else if (board[i]) c.classList.add('dim');
      });
    }
    document.getElementById('scoreX').textContent = score.X;
    document.getElementById('scoreO').textContent = score.O;
    document.getElementById('scoreDraw').textContent = score.D;
  }

  function drawWinLine(w) {
    const a = center(w.line[0]), b = center(w.line[2]);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, ext = 24;
    const p1 = { x: a.x - ux * ext, y: a.y - uy * ext }, p2 = { x: b.x + ux * ext, y: b.y + uy * ext };
    const total = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const color = COLORS[w.mark];

    // 漸層:尾端透明 → 顏色 → 頭端亮白,形成發光拖尾
    const grad = svg('linearGradient', { id: 'winGrad', gradientUnits: 'userSpaceOnUse', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
    [['0', color, '0.15'], ['0.65', color, '1'], ['1', '#ffffff', '1']].forEach(([o, c, op]) =>
      grad.appendChild(svg('stop', { offset: o, 'stop-color': c, 'stop-opacity': op })));
    winLayer.appendChild(svg('defs')).appendChild(grad);

    const mk = (attrs) => {
      const l = svg('line', Object.assign({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: 'winline' }, attrs));
      l.style.strokeDasharray = total; l.style.strokeDashoffset = total;
      winLayer.appendChild(l);
      l.getBoundingClientRect();
      l.style.transition = 'stroke-dashoffset .7s cubic-bezier(.3,.7,.2,1)';
      requestAnimationFrame(() => { l.style.strokeDashoffset = 0; });
      return l;
    };
    mk({ stroke: color, 'stroke-width': 26, opacity: 0.55, filter: 'url(#blur)' });  // 外圍光暈
    mk({ stroke: 'url(#winGrad)', 'stroke-width': 10, filter: 'url(#glow)' });         // 粗線本體
  }

  /* ---------- 控制鈕 ---------- */
  document.getElementById('btnRestart').addEventListener('click', () => { Sound.unlock(); reset(); });
  const toggle = (id, label, fn) => {
    const b = document.getElementById(id);
    b.addEventListener('click', () => {
      Sound.unlock();
      const on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on); b.classList.toggle('off', !on);
      b.textContent = `${label}:${on ? '開' : '關'}`;
      fn(on);
    });
  };
  toggle('btnMusic', '音樂', on => Sound.setMusic(on));
  toggle('btnSfx', '音效', on => Sound.setSfx(on));

  // 瀏覽器規定要有使用者操作才能發聲,第一次互動時啟動音樂
  const firstGesture = () => { Sound.unlock(); hintEl.style.visibility = 'hidden';
    ['pointerdown', 'keydown'].forEach(e => document.removeEventListener(e, firstGesture)); };
  ['pointerdown', 'keydown'].forEach(e => document.addEventListener(e, firstGesture));
  
    /* ---------- 盲猜硬幣:決定先後手 ---------- */
  const startEl = document.getElementById('start');
  const coinWrap = document.getElementById('coinWrap');
  const coinEl = document.getElementById('coin');
  const cupEl = document.getElementById('cup');
  const coinResult = document.getElementById('coinResult');
  const btnEnter = document.getElementById('btnEnter');
  const guessButtons = document.querySelectorAll('#guessBtns button');
  const faceName = s => (s === 'heads' ? '正面' : '反面');

  // 電腦丟硬幣,丟完後用杯子蓋住
  function tossCoin() {
    coinWrap.classList.add('toss');
    coinEl.classList.add('spin');
    setTimeout(() => {
      coinWrap.classList.remove('toss');
      coinEl.classList.remove('spin');
      cupEl.classList.remove('up');
      coinResult.textContent = '硬幣已經蓋住了,猜猜是正面還是反面?';
      guessButtons.forEach(b => b.disabled = false);
    }, 1150);
  }

  // 玩家猜的永遠是錯的:硬幣一定是玩家沒猜的那一面
  function guess(choice) {
    guessButtons.forEach(b => b.disabled = true);
    Sound.unlock();
    const actual = choice === 'heads' ? 'tails' : 'heads';
    coinEl.style.transform = actual === 'heads' ? 'rotateY(0deg)' : 'rotateY(180deg)';
    Sound.place('O');
    cupEl.classList.add('lift');
    setTimeout(() => {
      coinResult.textContent =
        `你猜${faceName(choice)},結果是${faceName(actual)}。猜錯了,你先手!`;
      Sound.draw();
      btnEnter.hidden = false;
      btnEnter.focus();
    }, 700);
  }

  document.getElementById('guessHeads').addEventListener('click', () => guess('heads'));
  document.getElementById('guessTails').addEventListener('click', () => guess('tails'));
  btnEnter.addEventListener('click', () => {
    startEl.remove();
    hintEl.style.visibility = 'hidden';
  });
  tossCoin();
  reset();
})();
