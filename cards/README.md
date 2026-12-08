# Полный каталог карточек

[Открыть каталог](https://loki239.github.io/cooperative-environments-demo/cards/)

В исходной базе 468 уникальных карточек: объединение 415 SQLite и 438 рабочих карточек. В каталоге сайта ещё четыре отдельные записи: скрытая сеть и три истории. 40 демонстраций главной связаны с 39 карточками, поскольку две версии жизнеобеспечения станции относятся к одной исходной карточке E082 (жизнеобеспечение станции).

В JSON сохранены полные карточки, все их опубликованные здесь исходные варианты, локализации и связанная разметка. Каталог не объявляет каждую идею реализованной средой. Новые домены — редакторское предложение; прежние 126 семейств — историческая группировка, не подтверждение общих правил движка.

## Источники и скачивание

Источник закреплён на коммите `20f423d7788fa8319790c067d351654195023b5a`, ветка `atovmian-dev`, `nortem/multi-agent-communication-envs`. ZIP и selection.json сохранены побайтно. В cards.sqlite3 перенесены все строки и поля 11 таблиц карточек и связанной разметки; таблицы запусков генератора, страницы исходного PDF и служебные пути документов не включены. Хэши оригинальных файлов и опубликованного экспорта перечислены в provenance.json. Исходный репозиторий может требовать доступа; опубликованные файлы скачиваются непосредственно с этого сайта.

Русские названия использованы как отдельные редакторские подписи из редакции 23.11.2026. Оригинальные названия и полные тексты остаются внутри вариантов. Каждой исходной карточке назначен один основной домен; другие тематические связи и общность механики не считаются доказанными.

- [Полный JSON](data.json)
- [SQLite карточек](sources/cards.sqlite3)
- [Рабочий архив](sources/working_cards.zip)
- [Прежние семейства и отбор](sources/selection.json)
- [Предложенная разметка](taxonomy.json)
- [Происхождение и SHA-256](provenance.json)

## Предложенные домены

Числа ниже относятся только к 468 исходным карточкам. В интерфейсе дополнительно учитываются четыре записи сайта.

| Домен | Карточек |
|---|---:|
| [Поездки, перелёты и бронирования](https://loki239.github.io/cooperative-environments-demo/cards/#domain=travel) | 11 |
| [Переправы, транспорт и перемещение](https://loki239.github.io/cooperative-environments-demo/cards/#domain=transport) | 26 |
| [Исследование, навигация и спасение](https://loki239.github.io/cooperative-environments-demo/cards/#domain=exploration) | 29 |
| [Доставка, снабжение и грузы](https://loki239.github.io/cooperative-environments-demo/cards/#domain=logistics) | 16 |
| [Сети, связь и цифровая инфраструктура](https://loki239.github.io/cooperative-environments-demo/cards/#domain=networks) | 17 |
| [Сервисы, сделки и учёт](https://loki239.github.io/cooperative-environments-demo/cards/#domain=services) | 37 |
| [Совместная работа и расписания](https://loki239.github.io/cooperative-environments-demo/cards/#domain=workflows) | 26 |
| [Сборка, строительство и ремонт](https://loki239.github.io/cooperative-environments-demo/cards/#domain=construction) | 14 |
| [Энергия, сети жизнеобеспечения и установки](https://loki239.github.io/cooperative-environments-demo/cards/#domain=infrastructure) | 21 |
| [Производство, кухня и обработка материалов](https://loki239.github.io/cooperative-environments-demo/cards/#domain=production) | 39 |
| [Наука, измерения и образцы](https://loki239.github.io/cooperative-environments-demo/cards/#domain=science) | 14 |
| [Медицина, общественное здоровье и безопасность](https://loki239.github.io/cooperative-environments-demo/cards/#domain=health) | 10 |
| [Спорт и физическая командная игра](https://loki239.github.io/cooperative-environments-demo/cards/#domain=sports) | 45 |
| [Настольные, карточные и видеоигры](https://loki239.github.io/cooperative-environments-demo/cards/#domain=games) | 81 |
| [Математические и логические задачи](https://loki239.github.io/cooperative-environments-demo/cards/#domain=reasoning) | 75 |
| [Тексты, документы и реконструкция событий](https://loki239.github.io/cooperative-environments-demo/cards/#domain=texts) | 7 |

## Воспроизведение экспорта

Из корня сайта:

```sh
python3 tools/export_cards.py --source-repo /path/to/source-checkout --taxonomy cards/taxonomy.json
python3 verification/cards-data.test.py
node --test verification/*.test.cjs
```

Экспорт читает git-объекты закреплённого коммита, а не изменяемые файлы рабочего дерева. Время сборки обновляется. Тесты сверяют все 438 карточек архива и 415 полных SQLite-записей с JSON, покрытие доменов, ссылки всех 40 демонстраций и хэши скачиваемых файлов. Статические страницы требуют HTTP, например `python3 -m http.server 8768`.

## Дополнение 9 декабря

Добавлены десять проверенных карточек визуализации и CPU-GIF в [отдельной галерее](../curated-ten/). Семь привязаны к прежним карточкам; CODE003, CODE006 и MAIL003 добавлены отдельно. Исходные payload и база468 не менялись. Полные версии, ограничения и хеши — в manifest галереи. Это CPU-повторы, не новые модельные результаты.
