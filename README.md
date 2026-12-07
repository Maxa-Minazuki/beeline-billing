<h1 align="center">Beeline Billing</h1>

<p align="center"><b>A billing system presented as a premium 3D scroll site, with a working customer cabinet.</b><br>
Three.js robot with a CRT-screen face · Spring Boot backend · Kazakh / Russian</p>

<p align="center"><img src="docs/screenshots/hero.png" width="860" alt="Hero: 3D robot greeting"></p>

<table>
<tr>
<td><img src="docs/screenshots/cabinet.png" alt="Customer cabinet with robot tips"></td>
<td><img src="docs/screenshots/chart.png" alt="Bill, tariffs and spending chart"></td>
<td width="22%"><img src="docs/screenshots/mobile.png" alt="Mobile cabinet"></td>
</tr>
</table>

**What it is.** A student billing project (tariffs, usage, invoices, payments) rebuilt as a polished website:
a 3D robot built entirely in code reacts to every section, counts the invoice on its screen and celebrates payments.

- **Frontend:** Three.js, GSAP + ScrollTrigger, Lenis; 3D intro (colliding spheres, shards, camera fly-through);
  one self-contained `index.html` that also works offline.
- **Cabinet:** sign-up/sign-in, password recovery via a secret question, balance top-up, usage simulation,
  invoice + payment (with an insufficient-funds case), receipts with print-to-PDF, 6-month spending chart,
  robot tips, settings, account deletion, CSV export.
- **Backend:** Java 21, Spring Boot 3.5, Spring Security with JWT + BCrypt, brute-force lockout,
  token revocation on password change, JPA (H2 locally, PostgreSQL in production), 15 tests.
- **Quality:** Playwright end-to-end test (desktop, mobile, offline), focus trap and keyboard access,
  Kazakh/Russian switch, Docker + Render blueprint.

Original project idea and billing rules: **Ayazhan** · site and backend: **Makhambet**.

---

## По-русски

Сайт-презентация биллинговой системы и рабочий личный кабинет абонента.
Фронтенд — HTML/CSS/JavaScript (Three.js, GSAP, Lenis), бэкенд — Java 21 + Spring Boot.

## Быстрый запуск

Двойной клик по **`start.bat`**: он соберёт сервер (только в первый раз), запустит его и откроет
http://localhost:8080. Чтобы остановить, закройте окно.

Демо-аккаунт: **87001234567 / Ayazhan2026** (секретный вопрос «Сүйікті түсіңіз?», ответ `сары`)

Нужна только Java 21+. Maven отдельно ставить не надо, в проекте есть `mvnw`.

## Что умеет личный кабинет

- регистрация (с секретным вопросом по желанию), вход, восстановление пароля по секретному вопросу;
- баланс, пополнение, симуляция использования, выставление и оплата счёта (монетки летят в робота,
  на его экране «ТӨЛЕНДІ ✓»);
- смена тарифа и Extra Internet, советы робота (например, «на Lite этот период стоил бы дешевле»);
- график расходов за 6 месяцев, история счетов и платежей, чек по каждому счёту (печать / PDF), CSV;
- настройки: имя, цвет аватара, смена пароля, секретный вопрос, звуки робота, удаление аккаунта;
- язык: казахский (основной) и русский — кнопка **RU / ҚАЗ** вверху.

## Два режима работы сайта

| Как открыт | Режим | Где хранятся данные |
|---|---|---|
| `http://localhost:8080` или хостинг | **Сервер**: запросы к Spring Boot | база данных (H2 локально, PostgreSQL на хостинге) |
| файл `index.html` двойным кликом | **Офлайн**: те же правила в браузере | `localStorage` этого устройства |

Режим выбирается сам (`src/api.js`), интерфейс в обоих одинаковый. Внизу окна входа написано,
какой режим сейчас работает.

## Структура

```
Beeline Billing Site/
├─ index.html          готовый сайт одним файлом (собирается, руками не править)
├─ start.bat           запуск сервера одним кликом
├─ src/                исходники фронтенда
│  ├─ page.html        разметка и стили
│  ├─ app.js           3D-робот, анимации, демо-калькулятор
│  ├─ intro.js         3D-интро
│  ├─ api.js           связь с сервером + офлайн-режим
│  ├─ cabinet.js       вход, регистрация, восстановление пароля, кабинет, настройки
│  ├─ insights.js      советы робота, график расходов, чек
│  ├─ i18n.js          казахский / русский (словарь + перевод на лету)
│  ├─ sound.js         звуки робота (WebAudio, без файлов)
│  ├─ a11y.js          доступность: фокус не выходит из открытого окна
│  └─ build.py         сборка → index.html (+ копия в backend/static)
├─ tests/e2e_cabinet.py  сквозной тест в браузере (Playwright)
├─ render.yaml         настройки хостинга Render (сайт + PostgreSQL)
└─ backend/            сервер Spring Boot
   └─ src/main/java/kz/beeline/billing/
      ├─ model/        Subscriber, Tariff, Invoice, Payment, BillBreakdown
      ├─ repository/   доступ к базе (Spring Data JPA)
      ├─ service/      AuthService, BillingService, AccountService — вся логика
      ├─ web/          REST-контроллеры
      ├─ security/     JWT, BCrypt, защита от подбора пароля
      ├─ exception/    InsufficientFundsException и единый формат ошибок
      └─ config/       DataSeeder — демо-аккаунт Аяжан
   └─ Dockerfile       сборка контейнера для хостинга
```

## API

| Метод | Адрес | Что делает |
|---|---|---|
| POST | `/api/auth/register` | регистрация (+2 000 ₸ бонус) |
| POST | `/api/auth/login` | вход → JWT-токен |
| POST | `/api/auth/question` | секретный вопрос по номеру |
| POST | `/api/auth/reset` | новый пароль по ответу на вопрос |
| GET | `/api/me` | профиль, баланс, использование, расчёт следующего счёта |
| POST | `/api/me/topup` | пополнить баланс |
| PUT | `/api/me/tariff` | сменить тариф |
| PUT | `/api/me/extra` | Extra Internet вкл/выкл |
| POST | `/api/me/usage` | добавить использование (симуляция) |
| GET | `/api/me/payments` | история движения баланса |
| PUT | `/api/me/profile` | имя и цвет аватара |
| PUT | `/api/me/password` | смена пароля → новый токен |
| PUT | `/api/me/secret` | секретный вопрос (с подтверждением паролем) |
| DELETE | `/api/me` | удалить аккаунт со всеми счетами (с паролем) |
| GET / POST | `/api/invoices` | список счетов / выставить счёт |
| POST | `/api/invoices/{id}/pay` | оплатить (402, если не хватает денег) |
| GET | `/api/invoices/export` | история счетов в CSV |
| GET | `/api/tariffs`, `/api/health` | тарифы, состояние сервера (без входа) |

**Правила счёта:** абонплата + 100 ₸ за каждый GB сверх лимита + 10 ₸ за каждую минуту сверх
лимита + 1 000 ₸ за Extra Internet (+5 GB к лимиту).

## Безопасность

- пароли хранятся только как хэш BCrypt;
- вход по JWT-токену, сервер без сессий;
- после 5 неверных паролей (или ответов на секретный вопрос) номер блокируется на 1 минуту;
- ответ на секретный вопрос тоже хранится как хэш BCrypt, без учёта регистра и пробелов;
- после смены пароля все старые токены перестают работать (выход на других устройствах);
- все суммы и проверки считаются на сервере, чужие счета недоступны;
- на хостинге обязательно задать переменную `BILLING_JWT_SECRET`.

## Разработка

```bash
# фронтенд: после правок в src/
cd src && python build.py

# бэкенд: тесты (15) и сборка
cd backend && ./mvnw test
cd backend && ./mvnw package
java -jar backend/target/beeline-billing.jar

# сквозной тест в браузере (нужны: pip install playwright, Microsoft Edge)
python tests/e2e_cabinet.py http://localhost:8080 1440 900 desk
python tests/e2e_cabinet.py http://localhost:8080 390 844 mob
python tests/e2e_cabinet.py "file:///полный/путь/к/index.html" 1440 900 offline
```

Скриншоты теста сохраняются в `tests/out/`.

## Хостинг на Render (бесплатно)

Всё уже настроено: `render.yaml` создаёт сайт и базу PostgreSQL, `backend/Dockerfile` собирает сервер.

1. Залейте проект на GitHub (весь репозиторий, вместе с `render.yaml`).
2. Зарегистрируйтесь на https://render.com (можно через GitHub).
3. **New → Blueprint** → выберите репозиторий → **Apply**.
4. Render спросит значение `BILLING_SEED_PASSWORD` — это пароль демо-аккаунта Аяжан
   (если оставить пустым, будет `Ayazhan2026`).
5. Подождите 5–10 минут (первая сборка) — появится адрес вида `https://beeline-billing.onrender.com`.

Что происходит само: секрет `BILLING_JWT_SECRET` генерируется Render'ом, адрес базы приходит в
`DATABASE_URL` и сервер сам переводит его в формат JDBC, профиль `prod` включён в Dockerfile.

Особенности бесплатного тарифа: сервер «засыпает» через 15 минут без посетителей, первое открытие
после этого ~1 минута; бесплатная база Render временная — срок действия виден в панели Render.

Вручную (без Blueprint) нужны переменные: `SPRING_PROFILES_ACTIVE=prod`, `BILLING_JWT_SECRET`
и либо `DATABASE_URL` (`postgres://user:pass@host:5432/db`), либо `SPRING_DATASOURCE_URL`,
`SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`.
