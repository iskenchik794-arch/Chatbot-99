// Справочник, шкалы лимитов и защита кода.
let ownerPass = ''; // хранится только в памяти: после обновления страницы нужен новый код
let codeId = '';

const RULES = [
  'Не отправляй слишком много запросов: не больше 5 в минуту и 50 в день.',
  'Не трать лимиты впустую: без спама, пустых и повторяющихся сообщений.',
  'Не пытайся взломать сайт, подобрать пароль или код доступа.',
  'Не накручивай себе токены и рекорды.',
  'Не пытайся открыть, изменить или скопировать код сайта без разрешения владельца.',
  'Не используй бота для оскорблений, обмана и всего, что нарушает закон.',
  'Не пиши личные данные, пароли и номера карт: сообщения уходят в Google или Groq.',
  'Бот может ошибаться. Важную информацию перепроверяй.'
];

function helpWindow() {
  openWindow('help', 'Справочник', 520, (body) => {
    const list = el('ol', { className: 'rules' }, ...RULES.map((t) => el('li', { textContent: t })));
    body.append(
      el('div', { className: 'in info' }, el('b', { textContent: 'Правила пользования' }), list,
        el('div', { textContent: 'Нарушения могут привести к ограничению доступа.' }),
        el('b', { textContent: 'Как пользоваться' }),
        el('div', { textContent: 'Пиши в окно чата, прикрепляй фото, открывай игры значками или через «Пуск». Одно сообщение стоит 1 токен, победа в «Дураке» даёт 10.' })),
      el('button', { className: 'btn go', textContent: 'Понятно, принимаю', onclick: () => $('win-help').remove() }),
      el('button', { className: 'btn', textContent: 'Вход для владельца', onclick: () => lockWindow() }));
  });
}

async function codeRequest(body) {
  try {
    const res = await fetch('/api/code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({ error: 'Сервер не отвечает (' + res.status + ')' }));
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: 'Нет связи с сервером.' } };
  }
}

function lockWindow(reason = 'Доступ только для владельца.') {
  if (ownerPass) return codeWindow();
  openWindow('lock', 'Защита', 380, (body) => {
    const status = el('div', { className: 'lcd wrap', textContent: reason });
    const input = el('input', { className: 'in codein', inputMode: 'numeric', maxLength: 5, placeholder: '00000', ariaLabel: 'Код из 5 цифр', autocomplete: 'one-time-code' });
    const send = el('button', { className: 'btn', textContent: 'Прислать код владельцу' });
    const check = el('button', { className: 'btn go', textContent: 'Войти' });
    let timer;
    const pause = (seconds, text) => {
      clearInterval(timer);
      let left = seconds;
      const tick = () => {
        if (!status.isConnected || left <= 0) {
          clearInterval(timer);
          send.disabled = check.disabled = false;
          status.textContent = 'Можно запросить новый код.';
          return;
        }
        send.disabled = check.disabled = true;
        status.textContent = `${text} Подожди ${left} с.`;
        left--;
      };
      timer = setInterval(tick, 1000);
      setTimeout(tick, 0);
    };
    input.oninput = () => { input.value = input.value.replace(/\D/g, ''); };
    send.onclick = async () => {
      send.disabled = true;
      const { ok, data } = await codeRequest({ action: 'send' });
      send.disabled = false;
      if (ok) { codeId = data.id; status.textContent = 'Код отправлен на почту владельца.'; input.focus(); }
      else if (data.wait) pause(data.wait, data.error);
      else status.textContent = data.error;
    };
    check.onclick = async () => {
      if (input.value.length !== 5) { status.textContent = 'Нужны 5 цифр.'; return; }
      if (!codeId) { status.textContent = 'Сначала запроси код.'; return; }
      check.disabled = true;
      const { ok, data } = await codeRequest({ action: 'check', id: codeId, code: input.value });
      check.disabled = false;
      input.value = '';
      if (ok) {
        ownerPass = data.pass;
        codeId = '';
        $('win-lock').remove();
        codeWindow();
      } else if (data.wait) { codeId = ''; pause(data.wait, data.error); }
      else status.textContent = data.error;
    };
    input.onkeydown = (e) => { if (e.key === 'Enter') check.click(); };
    body.append(status, input, check, send);
  });
}

function codeWindow() {
  openWindow('code', 'Код сайта (владелец)', 640, (body) => {
    const view = el('textarea', { className: 'in source', readOnly: true, ariaLabel: 'Содержимое файла' });
    const files = ['index.html', 'app.js', 'apps.js', 'security.js', 'chess-engine.js', 'durak.js'];
    const tabs = el('div', { className: 'tools' }, ...files.map((name) => el('button', { className: 'btn', textContent: name, onclick: async () => {
      view.value = 'Загрузка…';
      try { view.value = await (await fetch(name)).text(); } catch { view.value = 'Не удалось загрузить.'; }
    } })));
    body.append(el('div', { textContent: 'Лимиты для тебя сняты на 30 минут, клавиши разработчика открыты.' }), tabs, view);
  });
}

// Перехват обычных способов открыть код.
document.addEventListener('keydown', (e) => {
  if (ownerPass) return;
  const mod = e.ctrlKey || e.metaKey;
  const devtools = e.code === 'F12' || (mod && (e.shiftKey || e.altKey) && ['KeyI', 'KeyJ', 'KeyC'].includes(e.code));
  if (devtools || (mod && ['KeyU', 'KeyS'].includes(e.code))) {
    e.preventDefault();
    lockWindow('Код сайта защищён.');
  }
}, true);
document.addEventListener('contextmenu', (e) => {
  if (ownerPass || e.defaultPrevented || e.target.closest('textarea, input')) return;
  e.preventDefault();
  lockWindow('Код сайта защищён.');
});

async function refreshUsage() {
  let models = null;
  try { models = (await (await fetch('/api/usage')).json()).models; } catch {}
  if (!models) { $('usage').replaceChildren(el('div', { textContent: 'Счётчик пока не настроен' })); return; }
  $('usage').replaceChildren(...models.map((m) => {
    const used = m.exhausted ? m.day : Math.min(m.used, m.day);
    const share = used / m.day;
    const fill = el('i', { className: share >= 0.9 ? 'red' : share >= 0.6 ? 'yellow' : '' });
    fill.style.width = share * 100 + '%';
    return el('div', {}, el('div', { className: 'ulabel', textContent: `${m.name}: ${m.exhausted ? 'лимит' : used + ' из ' + m.day}` }), el('div', { className: 'meter' }, fill));
  }));
}
$('help').onclick = helpWindow;
$('start').addEventListener('click', helpWindow);
refreshUsage();
setInterval(() => { if (!document.hidden) refreshUsage(); }, 60000);
