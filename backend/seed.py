"""Seed the demo data that shipped inside the React prototype.
All users share the password `demo1234` for the demo. Change on the server.
"""

USERS = [
    (1, "Алексей Иванов",  "АИ", "admin",    "a.ivanov@factory.ru",   "#818cf8", True),
    (2, "Мария Смирнова",  "МС", "engineer", "m.smirnova@factory.ru", "#34d399", True),
    (3, "Дмитрий Козлов",  "ДК", "operator", "d.kozlov@factory.ru",   "#f59e0b", True),
    (4, "Елена Попова",    "ЕП", "engineer", "e.popova@factory.ru",   "#60a5fa", True),
    (5, "Николай Волков",  "НВ", "operator", "n.volkov@factory.ru",   "#f472b6", False),
]

CATALOGS = [
    ("c1", "Цех №1",           None),
    ("c2", "Цех №2",           None),
    ("c3", "Линия сборки А",   "c1"),
    ("c4", "Линия сборки Б",   "c1"),
    ("c5", "Линия сборки В",   "c2"),
    ("c6", "Станция контроля", "c3"),
    ("c7", "Склад",            None),
]

TAGS = [
    ("t1", "Сварка",       "#dbeafe", "#1d4ed8"),
    ("t2", "Электрика",    "#fef3c7", "#92400e"),
    ("t3", "Механика",     "#d1fae5", "#065f46"),
    ("t4", "ПО",           "#ede9fe", "#5b21b6"),
    ("t5", "Безопасность", "#fee2e2", "#991b1b"),
    ("t6", "Гидравлика",   "#fce7f3", "#9d174d"),
]

# (id, title, status, priority, catalogId, assigneeId, authorId, tagIds, createdAt, description, comments[(userId,text,createdAt)])
ISSUES = [
    ("ERR-1042", "Перегрев двигателя на участке 3А", "in_progress", "critical", "c3", 2, 3, ["t1", "t3"], "2024-06-18",
     "Зафиксирован перегрев привода конвейера. Температура превышает норму на 18°C. Требуется замена охлаждающей жидкости и проверка термостата.",
     [(2, "Взяла в работу, вызвала механика.", "2024-06-18 14:02"), (3, "Обнаружил утечку в патрубке.", "2024-06-18 15:30")]),
    ("ERR-1041", "Сбой датчика давления на гидравлике", "new", "high", "c4", None, 3, ["t6"], "2024-06-17",
     "Датчик P-204 показывает нулевое давление при нормальной работе системы. Возможна неисправность самого датчика или кабеля.", []),
    ("ERR-1040", "Смещение подшипника ротора", "review", "high", "c3", 4, 2, ["t3"], "2024-06-16",
     "Выявлено смещение подшипника ротора двигателя М-7 на 2.3 мм. Вибрация превышает допустимые значения.",
     [(4, "Провела замеры, подтверждаю дефект.", "2024-06-17 09:15")]),
    ("ERR-1039", "Ошибка ПЛК — цикл остановки линии", "resolved", "critical", "c5", 2, 1, ["t4"], "2024-06-15",
     "ПЛК Siemens S7-300 генерирует код ошибки 0x8001. Линия останавливается каждые ~40 минут.",
     [(2, "Обновила прошивку. Ошибка не повторяется 24 ч.", "2024-06-16 11:00")]),
    ("ERR-1038", "Трещина на сварном шве секции B7", "new", "critical", "c6", 3, 3, ["t1", "t5"], "2024-06-14",
     "При визуальном осмотре обнаружена трещина длиной 12 мм на сварном шве рамы конвейера.", []),
    ("ERR-1037", "Износ зубчатой передачи редуктора", "in_progress", "medium", "c4", 4, 2, ["t3"], "2024-06-13",
     "Повышенный шум и вибрация редуктора R-12. Рекомендуется замена шестерни при ближайшем ТО.", []),
    ("ERR-1036", "Короткое замыкание щита 4Б", "closed", "high", "c1", 1, 3, ["t2", "t5"], "2024-06-10",
     "Произошло кз в распределительном щите. Автомат сработал. Причина — окисление контактов.",
     [(1, "Заменены контакты. Проверена изоляция. Инцидент закрыт.", "2024-06-12 16:45")]),
    ("ERR-1035", "Некалиброванный манометр линии сжатого воздуха", "resolved", "low", "c7", 5, 3, ["t6"], "2024-06-08",
     "Манометр в зоне хранения показывает +0.4 бар избытка. Заменён на поверенный прибор.", []),
    ("ERR-1034", "Смещение конвейерной ленты вправо", "in_progress", "medium", "c3", 2, 2, ["t3"], "2024-06-07",
     "Лента смещается на 15–20 мм вправо при полной нагрузке. Регулировка натяжения не помогает.", []),
    ("ERR-1033", "Некорректная маркировка деталей партии 440", "closed", "low", "c7", 1, 3, [], "2024-06-05",
     "Партия 440 промаркирована кодом предыдущей партии. Решено перемаркировать вручную.", []),
]

NOTIFS = [
    (1, False, "Вам назначена проблема ERR-1041", "10 мин назад", "assign"),
    (2, False, "Статус ERR-1040 изменён на «На проверке»", "1 ч назад", "status"),
    (3, False, "Новый комментарий в ERR-1042 от Дмитрия Козлова", "2 ч назад", "comment"),
    (4, True,  "ERR-1039 отмечена как решённая", "вчера", "resolve"),
    (5, True,  "Вам назначена проблема ERR-1037", "2 дня назад", "assign"),
]

AUDIT = [
    (2, "Статус изменён",        "ERR-1042", "in_progress", "18.06.2024 14:02"),
    (3, "Создана проблема",      "ERR-1041", "",            "17.06.2024 11:45"),
    (4, "Добавлен комментарий",  "ERR-1040", "3 слова",     "17.06.2024 09:15"),
    (2, "Статус изменён",        "ERR-1039", "resolved",    "16.06.2024 11:00"),
    (1, "Назначен ответственный","ERR-1039", "Мария С.",    "15.06.2024 09:30"),
    (3, "Создана проблема",      "ERR-1038", "",            "14.06.2024 16:20"),
    (1, "Статус изменён",        "ERR-1036", "closed",      "12.06.2024 16:45"),
    (3, "Создана проблема",      "ERR-1036", "",            "10.06.2024 08:00"),
]

DEMO_PASSWORD = "demo1234"


def seed(db, User, Catalog, Tag, Issue, Comment, Notification, Audit):
    if User.query.first():
        return  # already seeded

    for uid, name, initials, role, email, color, active in USERS:
        u = User(id=uid, name=name, initials=initials, role=role,
                 email=email, color=color, active=active)
        u.set_password(DEMO_PASSWORD)
        db.session.add(u)

    for cid, name, parent in CATALOGS:
        db.session.add(Catalog(id=cid, name=name, parent_id=parent))

    tag_map = {}
    for tid, name, bg, text in TAGS:
        t = Tag(id=tid, name=name, bg=bg, text=text)
        tag_map[tid] = t
        db.session.add(t)

    db.session.flush()

    for iid, title, status, priority, cat, assignee, author, tag_ids, created, desc, comments in ISSUES:
        issue = Issue(id=iid, title=title, status=status, priority=priority,
                      catalog_id=cat, assignee_id=assignee, author_id=author,
                      created_at=created, description=desc)
        for tid in tag_ids:
            issue.tags.append(tag_map[tid])
        for uid, text, ts in comments:
            issue.comments.append(Comment(user_id=uid, text=text, created_at=ts))
        db.session.add(issue)

    for nid, read, text, time, icon in NOTIFS:
        db.session.add(Notification(id=nid, user_id=1, read=read, text=text,
                                    time=time, icon=icon))

    for uid, action, resource, detail, time in AUDIT:
        db.session.add(Audit(user_id=uid, action=action, resource=resource,
                             detail=detail, time=time))

    db.session.commit()
