// Окна программ: Мой компьютер, Корзина, Сапёр, Бегун, Шахматы.
function el(tag, props, ...kids) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...kids);
  return node;
}

let topZ = 1;
function openWindow(id, title, width, build) {
  $('menu').hidden = true;
  let win = $('win-' + id);
  if (win) win.remove();
  const close = el('button', { className: 'cap', textContent: '×', ariaLabel: 'Закрыть', onclick: () => win.remove() });
  const bar = el('div', { className: 'bar drag' }, el('span', { textContent: title }), close);
  const body = el('div', { className: 'appbody' });
  win = el('section', { className: 'win appwin', id: 'win-' + id }, bar, body);
  win.style.width = width + 'px';
  win.style.left = Math.max(0, (innerWidth - width) / 2) + 'px';
  win.style.top = '40px';
  const raise = () => { win.style.zIndex = ++topZ; };
  win.addEventListener('pointerdown', raise);
  raise();
  bar.onpointerdown = (e) => {
    if (e.target === close || innerWidth <= 860) return;
    const dx = e.clientX - win.offsetLeft, dy = e.clientY - win.offsetTop;
    bar.setPointerCapture(e.pointerId);
    bar.onpointermove = (m) => {
      win.style.left = Math.min(innerWidth - 80, Math.max(80 - width, m.clientX - dx)) + 'px';
      win.style.top = Math.min(innerHeight - 100, Math.max(0, m.clientY - dy)) + 'px';
    };
    bar.onpointerup = () => { bar.onpointermove = null; };
  };
  $('windows').append(win);
  build(body);
}

function computer(body) {
  const messages = chats.reduce((n, c) => n + c.messages.length, 0);
  body.append(
    el('div', { className: 'in info' },
      el('b', { textContent: 'Локальный диск (C:)' }),
      el('div', { textContent: 'Чатов: ' + chats.length }),
      el('div', { textContent: 'Сообщений: ' + messages }),
      el('div', { textContent: 'В корзине: ' + trash.length }),
      el('div', { textContent: 'Модель: ' + $('model').selectedOptions[0].text })),
    el('button', { className: 'btn', textContent: 'Сыграть мелодию запуска', onclick: () => play(sounds.boot) }),
    el('button', { className: 'btn', textContent: 'Проверить синий экран', onclick: () => crash('Проверка синего экрана. Всё в порядке :)') })
  );
}

function bin(body) {
  const draw = () => {
    body.replaceChildren();
    if (!trash.length) return body.append(el('div', { className: 'in info', textContent: 'Корзина пуста' }));
    for (const chat of trash) {
      body.append(el('div', { className: 'binrow' },
        el('span', { textContent: chat.title }),
        el('button', { className: 'btn', textContent: 'Вернуть', onclick: () => { restoreChat(chat); draw(); } })));
    }
    body.append(el('button', { className: 'btn', textContent: 'Очистить корзину', onclick: () => {
      if (!confirm('Удалить чаты из корзины навсегда?')) return;
      emptyTrash();
      draw();
    } }));
  };
  draw();
}

function mines(body) {
  const size = 9, total = 10;
  let cells, started, over, flagMode = false, seconds, timer;
  const status = el('div', { className: 'lcd' });
  const grid = el('div', { className: 'mines' });
  const flag = el('button', { className: 'btn', onclick: () => { flagMode = !flagMode; label(); } });
  const label = () => { flag.textContent = flagMode ? 'Режим: флажок' : 'Режим: открыть'; };
  const near = (i) => {
    const out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = i % size + dx, y = Math.floor(i / size) + dy;
      if ((dx || dy) && x >= 0 && x < size && y >= 0 && y < size) out.push(y * size + x);
    }
    return out;
  };
  const show = (text) => {
    status.textContent = text || 'Мины: ' + (total - cells.filter((c) => c.flag).length) + '   Время: ' + seconds;
  };
  const paint = () => cells.forEach((c) => {
    c.node.className = 'cell' + (c.open ? ' open' : '') + (c.open && c.mine ? ' boom' : '') + (c.count ? ' n' + c.count : '');
    c.node.textContent = c.open ? (c.mine ? '✹' : c.count || '') : c.flag ? '⚑' : '';
  });
  const stop = () => clearInterval(timer);
  function plant(safe) {
    const spots = cells.map((_, i) => i).filter((i) => i !== safe && !near(safe).includes(i));
    for (let n = 0; n < total; n++) cells[spots.splice(Math.floor(Math.random() * spots.length), 1)[0]].mine = true;
    cells.forEach((c, i) => { c.count = c.mine ? 0 : near(i).filter((j) => cells[j].mine).length; });
    started = true;
    timer = setInterval(() => {
      if (!grid.isConnected) return stop();
      seconds++;
      show();
    }, 1000);
  }
  function reveal(i) {
    const c = cells[i];
    if (c.open || c.flag) return;
    c.open = true;
    if (!c.mine && !c.count) near(i).forEach(reveal);
  }
  function mark(i) {
    if (over || cells[i].open) return;
    cells[i].flag = !cells[i].flag;
    paint();
    show();
  }
  function hit(i) {
    if (over) return;
    if (flagMode) return mark(i);
    if (cells[i].flag) return;
    if (!started) plant(i);
    reveal(i);
    const lost = cells.some((c) => c.open && c.mine);
    const won = !lost && cells.filter((c) => c.open).length === size * size - total;
    if (lost || won) {
      over = true;
      stop();
      if (lost) cells.forEach((c) => { if (c.mine) c.open = true; });
      play(lost ? sounds.error : sounds.answer);
    }
    paint();
    show(lost ? 'Бум! Попробуй ещё раз' : won ? 'Победа за ' + seconds + ' с' : '');
  }
  function reset() {
    stop();
    started = over = false;
    seconds = 0;
    cells = Array.from({ length: size * size }, (_, i) => {
      const node = el('button', { ariaLabel: 'Клетка ' + (i + 1), onclick: () => hit(i) });
      node.oncontextmenu = (e) => { e.preventDefault(); mark(i); };
      return { node, mine: false, open: false, flag: false, count: 0 };
    });
    grid.replaceChildren(...cells.map((c) => c.node));
    paint();
    show();
  }
  label();
  body.append(status, grid, el('div', { className: 'tools' }, el('button', { className: 'btn go', textContent: 'Заново', onclick: reset }), flag));
  reset();
}

function runner(body) {
  const canvas = el('canvas', { width: 600, height: 200, className: 'in', tabIndex: 0, ariaLabel: 'Игра Бегун: пробел или касание для прыжка' });
  body.append(canvas, el('div', { textContent: 'Пробел, стрелка вверх или касание: прыжок. Перепрыгивай дискеты и окна ошибок.' }));
  const g = canvas.getContext('2d');
  const ground = 170;
  let y = 0, speed = 0, things = [], gap = 0, points = 0, state = 'ready', last = 0, step = 0;
  let record = load('chatbot-99-record', 0);
  const box = (color, x, top, w, h) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(top), w, h); };
  function jump() {
    if (state !== 'run') { state = 'run'; y = 0; speed = 0; things = []; gap = 60; points = 0; return; }
    if (y === 0) { speed = 11.5; play(sounds.send); }
  }
  canvas.onpointerdown = (e) => { e.preventDefault(); canvas.focus(); jump(); };
  canvas.onkeydown = (e) => {
    if (e.code !== 'Space' && e.code !== 'ArrowUp') return;
    e.preventDefault();
    if (!e.repeat) jump();
  };
  function hero() {
    const top = ground - 46 - y, leg = y === 0 && state === 'run' && Math.floor(step / 7) % 2;
    box('#55606e', 40, top, 36, 32); box('#d4d0c8', 42, top + 2, 32, 28);
    box('#0a246a', 46, top + 6, 24, 18);
    box('#8edb3c', 51, top + 11, 4, 4); box('#8edb3c', 62, top + 11, 4, 4); box('#8edb3c', 53, top + 18, 11, 2);
    box('#55606e', 46, top + 32, 6, leg ? 8 : 14); box('#55606e', 64, top + 32, 6, leg ? 14 : 8);
  }
  function thing(t) {
    const top = ground - t.h;
    if (t.type === 'disk') {
      box('#0a246a', t.x, top, t.w, t.h); box('#d4d0c8', t.x + 6, top, t.w - 12, 10); box('#fff', t.x + 4, top + t.h - 14, t.w - 8, 12);
    } else {
      box('#55606e', t.x, top, t.w, t.h); box('#d4d0c8', t.x + 2, top + 2, t.w - 4, t.h - 4); box('#1668b8', t.x + 3, top + 3, t.w - 6, 8);
      box('#d23b2a', t.x + t.w / 2 - 5, top + 18, 10, 10);
    }
  }
  function frame(now) {
    if (!canvas.isConnected) return;
    const k = Math.min(2.5, (now - last) / 16.7 || 1);
    last = now;
    if (state === 'run' && $('bsod').hidden) {
      step += k;
      const pace = 5 + Math.min(6, points / 250);
      y = Math.max(0, y + speed * k);
      speed = y ? speed - 0.62 * k : 0;
      things.forEach((t) => { t.x -= pace * k; });
      things = things.filter((t) => t.x > -60);
      gap -= k;
      if (gap <= 0) {
        things.push(Math.random() < 0.5 ? { type: 'disk', x: 600, w: 28, h: 30 } : { type: 'error', x: 600, w: 36, h: 44 });
        gap = 55 + Math.random() * 55;
      }
      points += 0.2 * k;
      if (things.some((t) => t.x < 72 && t.x + t.w > 44 && y < t.h - 4)) {
        state = 'over';
        record = Math.max(record, Math.floor(points));
        save('chatbot-99-record', record);
        play(sounds.error);
      }
    }
    const sky = g.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, '#1d8fe0'); sky.addColorStop(1, '#d9f7ff');
    g.fillStyle = sky; g.fillRect(0, 0, 600, ground);
    g.fillStyle = 'rgba(255,255,255,.45)';
    for (const [bx, by, r] of [[120, 50, 18], [330, 80, 11], [520, 40, 24]]) { g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); }
    box('#6fcb26', 0, ground, 600, 30); box('#2f8a1c', 0, ground, 600, 5);
    things.forEach(thing);
    hero();
    g.font = '18px "Pixelify Sans", monospace'; g.fillStyle = '#fff'; g.textAlign = 'right';
    g.fillText('Рекорд ' + record + '   Счёт ' + Math.floor(points), 590, 24);
    if (state !== 'run') { g.textAlign = 'center'; g.fillStyle = '#0a246a'; g.fillText(state === 'over' ? 'Сбой! Нажми, чтобы начать заново' : 'Нажми, чтобы побежать', 300, 100); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  canvas.focus();
}

function chess(body) {
  const icons = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  let history, state, selected, vsBot = true, game = 0;
  const status = el('div', { className: 'lcd' });
  const boardEl = el('div', { className: 'board' });
  const mode = el('button', { className: 'btn', onclick: () => { vsBot = !vsBot; reset(); } });
  const key = (s) => s.board.join('') + s.white + s.castle + s.ep;
  function result() {
    if (!Chess.moves(state).length) return Chess.inCheck(state) ? 'Мат! Победили ' + (state.white ? 'чёрные' : 'белые') : 'Пат. Ничья';
    const rest = state.board.filter((p) => p !== '.' && p.toLowerCase() !== 'k');
    if (rest.length === 0 || (rest.length === 1 && 'nb'.includes(rest[0].toLowerCase()))) return 'Ничья: мало фигур';
    if (state.half >= 100) return 'Ничья: 50 ходов';
    if (history.filter((s) => key(s) === key(state)).length >= 2) return 'Ничья: повторение';
    return '';
  }
  const thinking = () => vsBot && !state.white && !result();
  function draw() {
    const end = result();
    const targets = selected === null ? [] : Chess.moves(state).filter((m) => m.from === selected).map((m) => m.to);
    status.textContent = end || (thinking() ? 'Бот думает…' : (state.white ? 'Ход белых' : 'Ход чёрных') + (Chess.inCheck(state) ? '. Шах!' : ''));
    mode.textContent = vsBot ? 'Против бота' : 'Вдвоём';
    boardEl.replaceChildren(...state.board.map((p, i) => {
      const dark = ((i % 8) + (i >> 3)) % 2;
      const node = el('button', {
        className: 'sq' + (dark ? ' dark' : '') + (i === selected ? ' sel' : '') + (targets.includes(i) ? ' target' : ''),
        ariaLabel: 'abcdefgh'[i % 8] + (8 - (i >> 3)) + (p === '.' ? '' : ' ' + p),
        onclick: () => tap(i)
      });
      if (p !== '.') node.append(el('span', { className: Chess.isWhite(p) ? 'pw' : 'pb', textContent: icons[p.toLowerCase()] + '\uFE0E' }));
      return node;
    }));
  }
  function make(move) {
    history.push(state);
    state = Chess.apply(state, move);
    selected = null;
    play(sounds.send);
    draw();
    if (result()) return play(sounds.answer);
    if (thinking()) {
      const now = game;
      setTimeout(() => { if (now === game && boardEl.isConnected) make(Chess.best(state)); }, 350);
    }
  }
  function tap(i) {
    if (result() || thinking()) return;
    const move = Chess.moves(state).find((m) => m.from === selected && m.to === i);
    if (move) return make(move);
    const p = state.board[i];
    selected = p !== '.' && Chess.isWhite(p) === state.white ? i : null;
    draw();
  }
  function reset() { game++; history = []; state = Chess.start(); selected = null; draw(); }
  function undo() {
    if (!history.length || thinking()) return;
    game++;
    state = history.pop();
    if (vsBot && !state.white && history.length) state = history.pop();
    selected = null;
    draw();
  }
  body.append(status, boardEl, el('div', { className: 'tools' },
    el('button', { className: 'btn go', textContent: 'Новая партия', onclick: reset }),
    el('button', { className: 'btn', textContent: 'Отменить ход', onclick: undo }), mode));
  reset();
}

const APPS = {
  computer: ['Мой компьютер', 340, computer],
  bin: ['Корзина', 380, bin],
  mines: ['Сапёр', 360, mines],
  runner: ['Бегун', 620, runner],
  chess: ['Шахматы', 420, chess]
};
const start = () => { $('menu').hidden = !$('menu').hidden; };
document.querySelectorAll('[data-app]').forEach((b) => {
  b.onclick = () => openWindow(b.dataset.app, ...APPS[b.dataset.app]);
});
$('startmenu').onclick = start;
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#menu, #startmenu')) $('menu').hidden = true;
});
