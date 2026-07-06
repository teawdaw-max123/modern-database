# Защищённая база знаний предприятия

Веб-приложение: дерево разделов произвольной вложенности со статьями
(текст, изображения, чертежи, вложения, ключевые слова), поиск и строгий
контроль доступа. Локально работает на SQLite, на сервере — на PostgreSQL
(меняется одной переменной окружения).

## Возможности
- 🔑 Вход по логину/паролю (хэши scrypt), сессии в защищённых cookie.
- 👑 Один администратор: создаёт/редактирует/удаляет пользователей и назначает им права.
- 🎚 Права по разделам: просмотр / редактирование / управление, с наследованием на вложенные.
- 🌳 Дерево разделов любой глубины; статьи с вложениями и ключевыми словами.
- 🔍 Поиск с выбором области: везде / названия / описания / ключевые слова.
- 🛡 CSRF-защита, secure-cookies, CSP и другие заголовки безопасности, троттлинг логина.

## Запуск локально

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python run.py
```

При первом запуске создаётся учётная запись администратора, логин и пароль
печатаются в консоль и сохраняются в `data/ADMIN_CREDENTIALS.txt`.
Откройте http://127.0.0.1:8000 и войдите — система попросит сменить пароль.

Настройки — через файл `.env` (см. `.env.example`).

## Первые шаги
1. Войдите как `admin`, смените пароль.
2. На главной создайте корневые ветки (доступно только админу).
3. Внутри веток добавляйте подразделы и статьи.
4. В разделе «Пользователи» создайте пользователей и на странице «Права»
   отметьте, какие разделы они видят/редактируют/управляют.

## Перенос на сервер (PostgreSQL + Linux)

Локаль и сервер используют один и тот же код. На сервере:

1. **PostgreSQL** — создайте БД и пользователя:
   ```sql
   CREATE ROLE app_user LOGIN PASSWORD 'СГЕНЕРИРУЙТЕ_ДЛИННЫЙ_ПАРОЛЬ';
   CREATE DATABASE companydb OWNER app_user;
   ```
2. **Драйвер**: `pip install "psycopg[binary]"`.
3. **`.env`** на сервере:
   ```
   SECRET_KEY=<python -c "import secrets;print(secrets.token_hex(32))">
   DATABASE_URL=postgresql+psycopg://app_user:ПАРОЛЬ@127.0.0.1:5432/companydb
   HOST=0.0.0.0
   COOKIE_SECURE=1
   ```
4. **WSGI-сервер** вместо dev-сервера:
   ```bash
   pip install waitress
   .venv/bin/python -c "from app import create_app, init_database; a=create_app(); init_database(a)"
   .venv/bin/waitress-serve --host 127.0.0.1 --port 8000 run:app
   ```
5. **Только локальная сеть** (главное требование конфиденциальности):
   ```bash
   sudo ufw default deny incoming
   sudo ufw allow from 192.168.1.0/24 to any port 443 proto tcp   # ваша подсеть
   sudo ufw allow from 192.168.1.0/24 to any port 22  proto tcp
   sudo ufw enable
   ```
6. **HTTPS**: поставьте nginx перед приложением, выдайте сертификат
   (внутренний CA или самоподписанный для LAN), проксируйте на 127.0.0.1:8000.
   Это включает шифрование трафика и активирует `Strict-Transport-Security`.
7. **PostgreSQL слушает только локально** (`listen_addresses='localhost'`),
   приложение и БД на одном сервере — наружу порт 5432 не открывается.

## Резервные копии (на сервере)
```bash
pg_dump -U app_user companydb | gzip > /backups/companydb_$(date +%F).sql.gz
```
Папку `data/uploads` (вложения) также включите в бэкап.

## Структура
```
app/
  __init__.py     фабрика, заголовки безопасности, создание админа
  extensions.py   db, login, csrf, limiter
  models.py       User, Section, Article, Attachment, Permission
  security.py     разрешения и их наследование
  auth.py         вход / выход / смена пароля
  tree.py         разделы, статьи, вложения
  admin.py        пользователи и права (только админ)
  search.py       поиск
  templates/      Jinja-шаблоны
  static/         CSS
config.py         конфигурация из .env
run.py            точка входа
data/             БД SQLite, загрузки, секреты (в .gitignore)
```
