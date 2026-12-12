# Last Bot Standing: Arena 2

Realistic 3D combat robot game in the browser. 500 g robots, no hit points: batteries sag, motors overheat, parts break off. The last robot still moving wins.

Прототип v0.1. Подробно для разработки — `CLAUDE.md`.

## Запуск у себя
```
node dev/server.mjs 8790
```
Открыть http://localhost:8790

## Cloudflare (позже, всё бесплатно)
1. **Worker с комнатами:** Workers & Pages → Create → Workers → Import a repository → этот репозиторий. Project name `lbs-arena2-rooms`, Advanced settings → Root directory `rooms`. Deploy.
2. **Сайт игры:** Workers & Pages → Create → Pages → Connect to Git → этот репозиторий. Framework: None, Build command пусто, Build output directory `public`.
3. **Связать:** Pages-проект → Settings → Bindings → Add → Durable Object namespace: имя `ROOMS`, namespace `lbs-arena2-rooms_Room`. Потом Deployments → Retry deployment.

Графика и физика считаются на компьютере игрока, Cloudflare только раздаёт файлы и знакомит двух игроков для онлайна.
