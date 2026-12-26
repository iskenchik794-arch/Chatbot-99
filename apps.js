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
      el('div', { textContent: 'Токены: ' + tokens }),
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
  const W = 600, H = 220, ground = 182;
  const canvas = el('canvas', { width: W, height: H, className: 'in', tabIndex: 0, ariaLabel: 'Игра Бегун: прыжок и пригибание' });
  const duckButton = el('button', { className: 'btn', textContent: 'Пригнуться (держать)' });
  const jumpButton = el('button', { className: 'btn go', textContent: 'Прыжок' });
  body.append(canvas, el('div', { className: 'tools' }, jumpButton, duckButton),
    el('div', { textContent: 'Пробел или ↑: прыжок. ↓: пригнуться. Кактусы перепрыгивай, под орлами пригибайся.' }));
  const g = canvas.getContext('2d');
  let y = 0, speed = 0, duck = false, things = [], gap = 0, points = 0, state = 'ready', last = 0, step = 0, run = 0;
  let record = load('chatbot-99-record', 0);
  const C = ['#111111', '#444444', '#777777', '#aaaaaa', '#d6d6d6', '#f4f4f4'];
  const box = (c, x, top, w, h) => { g.fillStyle = C[c]; g.fillRect(Math.round(x), Math.round(top), w, h); };
  // Пиксельные спрайты: цифра в строке означает оттенок, точка означает пустоту.
  const sprite = (rows, x, top, size = 3) => rows.forEach((row, j) => [...row].forEach((c, i) => {
    if (c !== '.') box(+c, x + i * size, top + j * size, size, size);
  }));
  const HEAD = ['..11..', '.1111.', '055550', '055050', '055553', '055511', '05550.'];
  const BODY = ['00.........0000.', '0500......05555.', '055000000005555.', '05555555555555..', '05555000055555..', '05553333305555..', '.0555333355550..', '..05555555550...', '...000000000....'];
  const LEGS = [['....1.....1.....', '....1.....1.....', '...111....111...'], ['...1.......1....', '..1.........1...', '..111.......111.']];
  const EAGLE = [
    ['......00............', '......000...........', '.......000..........', '.......0000.........', '..555...00000.......', '.55055000000000.....', '33555500000000000...', '3..55.0000000000000.', '.......000000..0.0.0'],
    ['....................', '....................', '....................', '..555...............', '.55055000000000.....', '33555500000000000...', '3..55.0000000000000.', '.......00000...0.0.0', '.......0000.........', '......000...........', '......00............']
  ];
  function jump() {
    if (state !== 'run') { state = 'run'; y = speed = points = 0; duck = false; things = []; gap = 60; return; }
    if (y === 0) { duck = false; speed = 11.5; play(sounds.send); }
  }
  const crouch = (on) => { duck = on; if (on && y > 0) speed = Math.min(speed, -7); };
  canvas.onpointerdown = (e) => { e.preventDefault(); canvas.focus(); jump(); };
  jumpButton.onpointerdown = (e) => { e.preventDefault(); canvas.focus(); jump(); };
  duckButton.onpointerdown = (e) => { e.preventDefault(); canvas.focus(); duckButton.setPointerCapture(e.pointerId); crouch(true); };
  duckButton.onpointerup = duckButton.onpointercancel = () => crouch(false);
  canvas.onkeydown = (e) => {
    if (!['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) return;
    e.preventDefault();
    if (e.code === 'ArrowDown') crouch(true);
    else if (!e.repeat) jump();
  };
  canvas.onkeyup = (e) => { if (e.code === 'ArrowDown') crouch(false); };

  function scenery() {
    const sky = g.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, '#bbbbbb'); sky.addColorStop(1, '#f4f4f4');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const circle = (c, x, top, r) => { g.fillStyle = C[c]; g.beginPath(); g.arc(x, top, r, 0, 7); g.fill(); };
    circle(5, 500, 48, 24); circle(4, 492, 42, 5); circle(4, 508, 56, 7);
    for (let i = 0; i < 4; i++) {
      const x = ((i * 190 - run * 0.15) % 760 + 760) % 760 - 80, top = 34 + (i % 3) * 18;
      box(5, x, top, 56, 12); box(5, x + 12, top - 8, 28, 8); box(3, x + 4, top + 12, 48, 3);
    }
    // Дальние и ближние горы движутся с разной скоростью.
    for (const [c, pace, width, height] of [[3, 0.3, 240, 70], [2, 0.6, 170, 40]]) {
      for (let x = -((run * pace) % width); x < W + width; x += width) {
        g.fillStyle = C[c]; g.beginPath(); g.moveTo(x - 20, ground); g.lineTo(x + width * 0.45, ground - height); g.lineTo(x + width + 20, ground); g.fill();
      }
    }
    box(4, 0, ground, W, H - ground); box(0, 0, ground, W, 2);
    for (let i = 0; i < 44; i++) {
      const x = ((i * 47 - run) % 660 + 660) % 660 - 30;
      box(i % 3 ? 2 : 1, x, ground + 6 + (i * 13) % 28, 2 + (i % 4) * 3, 2);
    }
  }
  function cactus(t) {
    for (let n = 0; n < t.count; n++) {
      const x = t.x + n * 26, h = t.h - (n % 2) * 8, top = ground - h;
      box(0, x + 7, top, 12, h); box(2, x + 9, top + 2, 4, h - 2);
      box(0, x, top + 10, 5, 16); box(0, x, top + 21, 9, 5); box(0, x + 21, top + 6, 5, 14); box(0, x + 17, top + 15, 9, 5);
      for (let k = 6; k < h - 4; k += 9) { box(5, x + 16, top + k, 2, 2); }
    }
  }
  function chicken() {
    const flying = y > 0;
    const top = ground - 36 - y;
    const frame = state === 'run' && !flying ? Math.floor(step / 6) % 2 : 0;
    sprite(BODY, 36, top);
    sprite(LEGS[frame], 36, top + 27);
    if (duck && !flying) sprite(HEAD, 74, top + 6);
    else sprite(HEAD, 69, top - 15);
    if (flying && Math.floor(step / 4) % 2) { box(0, 48, top + 2, 18, 4); box(5, 51, top - 3, 12, 5); }
    if (!flying && state === 'run') { box(2, 30 - (step % 18), ground - 4, 4, 3); box(3, 20 - (step % 14), ground - 9, 3, 3); }
  }
  // Прямоугольники столкновений.
  const hitbox = () => duck && y === 0
    ? { x: 44, w: 44, bottom: 0, top: 30 }
    : { x: 46, w: 36, bottom: y, top: y + 48 };
  function frame(now) {
    if (!canvas.isConnected) return;
    const k = Math.min(2.5, (now - last) / 16.7 || 1);
    last = now;
    if (state === 'run' && $('bsod').hidden) {
      step += k;
      const pace = 5 + Math.min(6, points / 250);
      run += pace * k;
      y = Math.max(0, y + speed * k);
      speed = y ? speed - 0.62 * k : 0;
      things.forEach((t) => { t.x -= (t.type === 'eagle' ? pace * 1.15 : pace) * k; });
      things = things.filter((t) => t.x > -90);
      gap -= k;
      if (gap <= 0) {
        if (points > 60 && Math.random() < 0.3) {
          // Низкий орёл: пригнись. Высокий пролетает над головой: не прыгай.
          things.push({ type: 'eagle', x: W, w: 60, bottom: Math.random() < 0.7 ? 34 : 68, h: 24 });
          gap = 80 + Math.random() * 40;
        } else {
          const count = Math.random() < 0.25 ? 2 : 1;
          things.push({ type: 'cactus', x: W, w: count * 26, bottom: 0, h: 34 + Math.floor(Math.random() * 3) * 7, count });
          gap = 58 + Math.random() * 55;
        }
      }
      points += 0.2 * k;
      const me = hitbox();
      if (things.some((t) => t.x + 6 < me.x + me.w && t.x + t.w - 6 > me.x && me.bottom < t.bottom + t.h - 4 && me.top > t.bottom + 4)) {
        state = 'over';
        record = Math.max(record, Math.floor(points));
        save('chatbot-99-record', record);
        play(sounds.error);
      }
    }
    scenery();
    for (const t of things) {
      if (t.type === 'cactus') cactus(t);
      else sprite(EAGLE[Math.floor(now / 160) % 2], t.x, ground - t.bottom - 24 - 6);
    }
    chicken();
    g.font = '18px "Pixelify Sans", monospace'; g.fillStyle = C[0]; g.textAlign = 'right';
    g.fillText('Рекорд ' + record + '   Счёт ' + Math.floor(points), 590, 22);
    if (state !== 'run') {
      box(5, 130, 80, 340, 34); box(0, 130, 114, 340, 3);
      g.textAlign = 'center'; g.fillStyle = C[0];
      g.fillText(state === 'over' ? 'Ко-ко... Нажми, чтобы заново' : 'Нажми, чтобы побежать', 300, 103);
    }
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

let durakGame = null;
function durak(body) {
  const status = el('div', { className: 'lcd' });
  const botRow = el('div', { className: 'cards' });
  const info = el('div', { className: 'deckinfo' });
  const table = el('div', { className: 'felt' });
  const hand = el('div', { className: 'cards' });
  const action = el('button', { className: 'btn go' });
  const again = el('button', { className: 'btn', textContent: 'Новая игра', onclick: () => {
    if (durakGame && !durakGame.over && !confirm('Начать заново? Эта партия пропадёт.')) return;
    durakGame = Durak.create();
    draw();
    next();
  } });
  const face = (c) => el('span', { className: 'card' + ('♥♦'.includes(c.s) ? ' red' : '') }, el('b', { textContent: Durak.RANKS[c.r] }), el('i', { textContent: c.s + '\uFE0E' }));
  function draw() {
    const g = durakGame;
    botRow.replaceChildren(...g.hands[1].map(() => el('span', { className: 'card back' })));
    info.replaceChildren(el('span', { textContent: 'Колода: ' + g.deck.length + ' · Козырь ' + g.trump }), ...(g.deck.length ? [face(g.trumpCard)] : []));
    table.replaceChildren(...g.table.map((p) => el('div', { className: 'pair' }, face(p.a), ...(p.d ? [face(p.d)] : []))));
    hand.replaceChildren(...[...g.hands[0]].sort((a, b) => (a.s === g.trump) - (b.s === g.trump) || a.r - b.r).map((c) => {
      const button = el('button', { className: 'pick', ariaLabel: Durak.RANKS[c.r] + c.s, disabled: !Durak.canPlay(g, 0, c), onclick: () => {
        if (!Durak.play(g, 0, c)) return;
        play(sounds.send);
        draw();
        next();
      } }, face(c));
      return button;
    }));
    const attacking = g.attacker === 0;
    let label = '';
    if (!g.over && attacking && g.taking) label = 'Пусть берёт';
    else if (!g.over && attacking && g.table.length && !Durak.open(g)) label = 'Бито';
    else if (!g.over && !attacking && Durak.open(g) && !g.taking) label = 'Взять';
    action.hidden = !label;
    action.textContent = label;
    status.textContent = g.over ? { win: 'Победа! +10 токенов', lose: 'Ты в дураках', draw: 'Ничья' }[g.over]
      : attacking ? (g.taking ? 'Бот берёт. Подкинь ещё' : g.table.length ? (Durak.open(g) ? 'Бот отбивается…' : 'Подкинь или нажми «Бито»') : 'Твой ход')
        : Durak.open(g) ? 'Отбивайся' : 'Ходит бот…';
  }
  function settle() {
    const g = durakGame;
    if (!g.over || g.paid) return;
    g.paid = true;
    if (g.over === 'win') { addTokens(10); play(sounds.boot); }
    if (g.over === 'lose') crash('Ты остался в дураках!', 'Игрок не отвечает.');
  }
  function next() {
    const g = durakGame;
    settle();
    setTimeout(() => {
      if (g !== durakGame || !table.isConnected) return;
      if (Durak.bot(g)) { draw(); next(); }
    }, 700);
  }
  action.onclick = () => {
    const g = durakGame;
    if (g.attacker === 0) Durak.finish(g, g.taking);
    else g.taking = true;
    draw();
    next();
  };
  durakGame ??= Durak.create();
  body.append(status, botRow, info, table, hand, el('div', { className: 'tools' }, action, again));
  draw();
  next();
}

const APPS = {
  computer: ['Мой компьютер', 340, computer],
  bin: ['Корзина', 380, bin],
  mines: ['Сапёр', 360, mines],
  runner: ['Бегун', 620, runner],
  chess: ['Шахматы', 420, chess],
  durak: ['Дурак', 460, durak]
};
const start = () => { $('menu').hidden = !$('menu').hidden; };
document.querySelectorAll('[data-app]').forEach((b) => {
  b.onclick = () => openWindow(b.dataset.app, ...APPS[b.dataset.app]);
});
$('startmenu').onclick = start;
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#menu, #startmenu')) $('menu').hidden = true;
});
