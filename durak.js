// Карточный «Дурак» (подкидной, 36 карт). Игрок 0 это ты, игрок 1 это бот.
const Durak = (() => {
  const SUITS = ['♠', '♥', '♦', '♣'];
  const RANKS = { 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'В', 12: 'Д', 13: 'К', 14: 'Т' };
  function create(random = Math.random) {
    const deck = SUITS.flatMap((s) => Object.keys(RANKS).map((r) => ({ r: +r, s })));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = [deck.splice(0, 6), deck.splice(0, 6)];
    const trumpCard = deck[0];
    const lowest = (h) => Math.min(99, ...h.filter((c) => c.s === trumpCard.s).map((c) => c.r));
    const attacker = lowest(hands[1]) < lowest(hands[0]) ? 1 : 0;
    return { deck, hands, trump: trumpCard.s, trumpCard, attacker, table: [], taking: false, limit: 6, over: null };
  }
  const beats = (g, a, d) => (d.s === a.s && d.r > a.r) || (d.s === g.trump && a.s !== g.trump);
  const open = (g) => g.table.find((p) => !p.d);
  function canPlay(g, who, card) {
    if (g.over) return false;
    if (who === g.attacker) {
      if (open(g) && !g.taking) return false;
      if (g.table.length >= g.limit) return false;
      return !g.table.length || g.table.some((p) => p.a.r === card.r || p.d?.r === card.r);
    }
    const pair = open(g);
    return !!pair && !g.taking && beats(g, pair.a, card);
  }
  function play(g, who, card) {
    if (!canPlay(g, who, card)) return false;
    g.hands[who].splice(g.hands[who].indexOf(card), 1);
    if (who === g.attacker) g.table.push({ a: card, d: null });
    else open(g).d = card;
    checkEnd(g);
    return true;
  }
  // Конец кона: took = защищавшийся забрал карты.
  function finish(g, took) {
    const defender = 1 - g.attacker;
    if (took) g.hands[defender].push(...g.table.flatMap((p) => (p.d ? [p.a, p.d] : [p.a])));
    g.table = [];
    g.taking = false;
    for (const who of [g.attacker, defender]) {
      while (g.hands[who].length < 6 && g.deck.length) g.hands[who].push(g.deck.pop());
    }
    if (!took) g.attacker = defender;
    g.limit = Math.min(6, g.hands[1 - g.attacker].length);
    checkEnd(g);
  }
  function checkEnd(g) {
    if (g.deck.length) return;
    const [me, bot] = g.hands.map((h) => h.length);
    // Пока карты на столе не отбиты, отбивающийся ещё может закончить вничью.
    if (open(g) && !g.taking && g.hands[1 - g.attacker].length) return;
    if (!me && !bot) g.over = 'draw';
    else if (!me) g.over = 'win';
    else if (!bot) g.over = 'lose';
  }
  const cost = (g, c) => c.r + (c.s === g.trump ? 20 : 0);
  const cheapest = (g, cards) => [...cards].sort((a, b) => cost(g, a) - cost(g, b))[0];
  // Один ход бота. Возвращает false, когда ходить должен игрок.
  function bot(g) {
    if (g.over) return false;
    const usable = g.hands[1].filter((c) => canPlay(g, 1, c));
    if (g.attacker === 0) {
      if (!open(g) || g.taking) return false;
      const card = cheapest(g, usable);
      if (card) return play(g, 1, card);
      g.taking = true;
      checkEnd(g);
      return true;
    }
    if (g.taking) {
      const extra = cheapest(g, usable.filter((c) => c.s !== g.trump));
      if (extra) return play(g, 1, extra);
      finish(g, true);
      return true;
    }
    if (open(g)) return false;
    if (!g.table.length) return play(g, 1, cheapest(g, usable));
    const extra = cheapest(g, usable.filter((c) => c.s !== g.trump && c.r < 12));
    if (extra) return play(g, 1, extra);
    finish(g, false);
    return true;
  }
  return { create, canPlay, play, finish, bot, open, RANKS };
})();
if (typeof module !== 'undefined') module.exports = Durak;
