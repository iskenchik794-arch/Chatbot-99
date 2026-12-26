# Chatbot 99

## Как запустить
1. github.com -> New repository -> имя `chatbot-99` -> Create.
2. "uploading an existing file": загрузи `index.html`, `app.js`, `package.json`, `README.md` -> Commit changes.
3. Add file -> Create new file. В поле имени напиши `api/chat.js` (косая черта создаст папку),
   вставь содержимое файла chat.js -> Commit changes.
4. vercel.com -> войти через GitHub -> Add New -> Project -> Import `chatbot-99`.
5. До нажатия Deploy открой Environment Variables:
   - `GEMINI_API_KEY` = твой ключ из Google AI Studio
   - `SITE_PASSWORD` = пароль на чат (по желанию)
6. Deploy. Vercel покажет ссылку на сайт.

## Если что-то не так
- Изменил переменные: Deployments -> Redeploy, иначе они не применятся.
- "не задан GEMINI_API_KEY": проверь имя переменной и сделай Redeploy.
- Ошибка 400 или 403 от Gemini: проверь ключ. Ошибка 404: модель переименовали.
- Подробности: проект в Vercel -> Logs.

История чатов хранится только в браузере каждого посетителя.
Ключ нигде в файлах не пиши.
