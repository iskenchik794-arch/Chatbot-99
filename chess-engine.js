// Правила шахмат и простой бот. Доска: 64 клетки, 0 = a8. Белые фигуры заглавные.
const Chess = (() => {
  const start = () => ({ board: [...('rnbqkbnr' + 'pppppppp' + '.'.repeat(32) + 'PPPPPPPP' + 'RNBQKBNR')], white: true, castle: 'KQkq', ep: -1, half: 0 });
  const isWhite = (p) => p !== '.' && p === p.toUpperCase();
  const DIRS = {
    n: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]],
    b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
    r: [[1, 0], [-1, 0], [0, 1], [0, -1]]
  };
  DIRS.q = DIRS.k = [...DIRS.b, ...DIRS.r];
  const at = (x, y) => (x >= 0 && x < 8 && y >= 0 && y < 8 ? y * 8 + x : -1);

  function attacked(board, sq, byWhite) {
    const x = sq % 8, y = sq >> 3;
    const is = (i, types) => i >= 0 && board[i] !== '.' && isWhite(board[i]) === byWhite && types.includes(board[i].toLowerCase());
    const py = y + (byWhite ? 1 : -1);
    if (is(at(x - 1, py), 'p') || is(at(x + 1, py), 'p')) return true;
    if (DIRS.n.some(([dx, dy]) => is(at(x + dx, y + dy), 'n'))) return true;
    if (DIRS.k.some(([dx, dy]) => is(at(x + dx, y + dy), 'k'))) return true;
    for (const [dirs, types] of [[DIRS.b, 'bq'], [DIRS.r, 'rq']]) {
      for (const [dx, dy] of dirs) {
        for (let n = 1; n < 8; n++) {
          const i = at(x + dx * n, y + dy * n);
          if (i < 0) break;
          if (board[i] !== '.') { if (is(i, types)) return true; break; }
        }
      }
    }
    return false;
  }
  const inCheck = (s, white = s.white) => attacked(s.board, s.board.indexOf(white ? 'K' : 'k'), !white);

  function pseudo(s) {
    const out = [], b = s.board;
    for (let from = 0; from < 64; from++) {
      const p = b[from];
      if (p === '.' || isWhite(p) !== s.white) continue;
      const t = p.toLowerCase(), x = from % 8, y = from >> 3;
      const add = (to, extra) => out.push({ from, to, ...extra });
      if (t === 'p') {
        const d = s.white ? -1 : 1;
        const push = (to) => add(to, to < 8 || to > 55 ? { promo: s.white ? 'Q' : 'q' } : {});
        const one = at(x, y + d);
        if (one >= 0 && b[one] === '.') {
          push(one);
          const two = at(x, y + 2 * d);
          if (y === (s.white ? 6 : 1) && b[two] === '.') add(two, { double: true });
        }
        for (const dx of [-1, 1]) {
          const to = at(x + dx, y + d);
          if (to < 0) continue;
          if (b[to] !== '.' && isWhite(b[to]) !== s.white) push(to);
          else if (to === s.ep) add(to, { enPassant: true });
        }
        continue;
      }
      const slides = 'brq'.includes(t);
      for (const [dx, dy] of DIRS[t]) {
        for (let n = 1; n < 8; n++) {
          const to = at(x + dx * n, y + dy * n);
          if (to < 0) break;
          if (b[to] === '.') add(to);
          else { if (isWhite(b[to]) !== s.white) add(to); break; }
          if (!slides) break;
        }
      }
      const home = s.white ? 60 : 4;
      if (t === 'k' && from === home && !attacked(b, home, !s.white)) {
        const rook = s.white ? 'R' : 'r';
        const [short, long] = s.white ? ['K', 'Q'] : ['k', 'q'];
        if (s.castle.includes(short) && b[home + 3] === rook && b[home + 1] === '.' && b[home + 2] === '.' && !attacked(b, home + 1, !s.white)) add(home + 2, { rook: [home + 3, home + 1] });
        if (s.castle.includes(long) && b[home - 4] === rook && b[home - 1] === '.' && b[home - 2] === '.' && b[home - 3] === '.' && !attacked(b, home - 1, !s.white)) add(home - 2, { rook: [home - 4, home - 1] });
      }
    }
    return out;
  }

  function apply(s, m) {
    const board = s.board.slice();
    const p = board[m.from], capture = board[m.to] !== '.';
    board[m.to] = m.promo || p;
    board[m.from] = '.';
    if (m.enPassant) board[m.to + (s.white ? 8 : -8)] = '.';
    if (m.rook) { board[m.rook[1]] = board[m.rook[0]]; board[m.rook[0]] = '.'; }
    let castle = s.castle;
    for (const [sq, lost] of [[60, 'KQ'], [4, 'kq'], [63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) {
      if (m.from === sq || m.to === sq) castle = [...castle].filter((c) => !lost.includes(c)).join('');
    }
    return { board, white: !s.white, castle, ep: m.double ? (m.from + m.to) / 2 : -1, half: capture || p.toLowerCase() === 'p' ? 0 : s.half + 1 };
  }

  const moves = (s) => pseudo(s).filter((m) => !inCheck(apply(s, m), s.white));

  const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  function score(s) {
    let total = 0;
    s.board.forEach((p, i) => {
      if (p === '.') return;
      const t = p.toLowerCase();
      let v = VALUE[t];
      if (t !== 'k') v += (7 - Math.abs((i % 8) - 3.5) - Math.abs((i >> 3) - 3.5)) * (t === 'r' || t === 'q' ? 1 : 5);
      if (t === 'p') v += (isWhite(p) ? 6 - (i >> 3) : (i >> 3) - 1) * 6;
      total += isWhite(p) === s.white ? v : -v;
    });
    return total;
  }
  function search(s, depth, alpha, beta) {
    if (!depth) return score(s);
    const list = moves(s);
    if (!list.length) return inCheck(s) ? -100000 - depth : 0;
    list.sort((a, b) => (s.board[b.to] !== '.') - (s.board[a.to] !== '.'));
    for (const m of list) {
      const v = -search(apply(s, m), depth - 1, -beta, -alpha);
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
  function best(s, depth = 3) {
    let top = -Infinity, pick = [];
    for (const m of moves(s)) {
      const v = -search(apply(s, m), depth - 1, -Infinity, Infinity);
      if (v > top) { top = v; pick = [m]; } else if (v === top) pick.push(m);
    }
    return pick[Math.floor(Math.random() * pick.length)];
  }
  function fromFen(fen) {
    const [rows, side, castle, ep] = fen.split(' ');
    return { board: [...rows.replace(/\d/g, (n) => '.'.repeat(+n)).replace(/\//g, '')], white: side === 'w', castle: castle === '-' ? '' : castle, ep: ep === '-' ? -1 : (8 - +ep[1]) * 8 + ep.charCodeAt(0) - 97, half: 0 };
  }
  return { start, moves, apply, inCheck, best, isWhite, fromFen };
})();
if (typeof module !== 'undefined') module.exports = Chess;
