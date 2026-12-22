# Архитектура и структура данных EXPIM Analytics

Документ описывает целевую архитектуру внутренней системы управленческой аналитики для торговли на Ozon и Wildberries и показывает, как эта модель упрощена в локальном прототипе.

## 1. Архитектурная схема

На старте и на горизонте первых модулей достаточно модульного монолита и одной БД PostgreSQL. Отдельные микросервисы, отдельный брокер сообщений и отдельное аналитическое хранилище на текущем объёме только усложнят сопровождение и отладку финансовых расхождений.

```mermaid
flowchart TD
    OZ["Ozon API"] --> C["Коннекторы Ozon / WB"]
    WB["Wildberries API"] --> C
    C --> RAW[("Слой загрузки: sync_runs, raw_operations")]
    RAW --> NORM["Нормализация и маппинг SKU"]
    NORM --> CORE
    UI_IN["Ручной ввод (закупки, корректировки)"] --> CORE

    subgraph CORE["Ядро учёта"]
        P["Единый каталог SKU (products)"]
        L["Партии поступлений (inventory_lots)"]
        S["Продажи и возвраты (sales, returns)"]
        E["Расходы (expenses)"]
        F["Движок FIFO (fifo_allocations)"]
        P --> L
        P --> S
        L --> F
        S --> F
    end

    CORE --> DB[("PostgreSQL")]
    DB --> SQL["Отчётные SQL-запросы и витрины"]
    SQL --> WEB["Веб-интерфейс руководителя"]
    SQL --> AI["ИИ-ассистент (read-only API / MCP)"]
    CORE --> OUT["Transactional Outbox"]
    OUT --> WH["Модуль склада"]
    OUT --> PROC["Модуль закупок и автозаказа"]
```

### Ключевые принципы

- **Единица учёта — внутренний SKU.** Один товар на Ozon и Wildberries хранится как одна запись в `products` и расходует общие партии закупки. Площадки и кабинеты выступают каналами продаж.
- **Прозрачность до первичной операции.** Любую итоговую цифру в отчёте можно развернуть до конкретной продажи, списанных партий FIFO и статей расходов.
- **Разделение фактов и расчётного слоя.** Поступления, продажи, возвраты и расходы являются источником истины. Таблица `fifo_allocations` хранит воспроизводимый результат расчёта себестоимости, который можно безопасно пересчитать при правках задним числом.
- **Точная денежная арифметика без float.** Все суммы хранятся в копейках (`BIGINT` в PostgreSQL, `INTEGER` в SQLite). Парсинг пользовательского ввода и расчёт процентов выполняются через `Decimal` с округлением только при отображении.

## 2. Структура данных (ER-диаграмма)

```mermaid
erDiagram
    products ||--o{ marketplace_product_mappings : "имеет внешние ID"
    marketplace_accounts ||--o{ marketplace_product_mappings : "сопоставляет"
    products ||--o{ inventory_lots : "поступает партиями"
    products ||--o{ sales : "продаётся"
    marketplace_accounts ||--o{ sales : "канал продажи"
    sales ||--o{ fifo_allocations : "списывает по FIFO"
    inventory_lots ||--o{ fifo_allocations : "расходуется"
    sales ||--o{ returns : "может вернуться"
    returns ||--o{ return_allocations : "восстанавливает"
    fifo_allocations ||--o{ return_allocations : "ссылка на списание"
    marketplace_accounts ||--o{ expenses : "расходы кабинета"
    products |o--o{ expenses : "расходы на SKU"
    sales |o--o{ expenses : "расходы на продажу"
    sync_runs ||--o{ raw_operations : "журнал загрузок"
```

### Основные сущности

| Таблица | Назначение | В прототипе |
|---|---|---|
| `products` | Единый внутренний каталог товаров (1 строка = 1 SKU) | Да |
| `marketplace_accounts` | Кабинеты продавца на Ozon и Wildberries | Да |
| `marketplace_product_mappings` | Привязка внешних идентификаторов площадок к внутреннему SKU | Да |
| `inventory_lots` | Партии закупок с датой, количеством и закупочной ценой | Да |
| `sales` | Продажи с датой, площадкой, товаром, количеством и ценой продажи | Да |
| `fifo_allocations` | Расшифровка списания каждой продажи по конкретным партиям закупки | Да |
| `expenses` | Комиссии, логистика, реклама, хранение, штрафы (3 уровня привязки) | Да |
| `returns`, `return_allocations` | Возвраты и связь с исходными списаниями FIFO (`restock` / `write_off`) | Целевая БД |
| `sync_runs`, `raw_operations` | История синхронизаций и сырые JSON-версии операций с хешами | Целевая БД |
| `outbox_events` | Исходящие доменные события для модулей склада, закупок и уведомлений | Дальнейшее расширение |

### Целевая SQL-схема (PostgreSQL)

Исполняемая SQLite-схема прототипа находится в [backend/schema.sql](../backend/schema.sql), а отчётные SQL-запросы в [backend/queries/report.sql](../backend/queries/report.sql). Ниже приведены целевые расширения для PostgreSQL, включая возвраты и слой сырых загрузок.

```sql
-- 1. Каталог и маппинг внешних идентификаторов Ozon / WB
CREATE TABLE products (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
);

CREATE TABLE marketplace_accounts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    marketplace TEXT NOT NULL CHECK (marketplace IN ('ozon', 'wb')),
    external_account_id TEXT NOT NULL,
    name TEXT NOT NULL,
    UNIQUE (marketplace, external_account_id)
);

CREATE TABLE marketplace_product_mappings (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES marketplace_accounts(id),
    product_id BIGINT NOT NULL REFERENCES products(id),
    identifier_type TEXT NOT NULL CHECK (identifier_type IN (
        'sku', 'offer_id', 'nm_id', 'barcode'
    )),
    external_id TEXT NOT NULL,
    UNIQUE (account_id, identifier_type, external_id, product_id)
);

-- Точные идентификаторы Ozon уникальны в рамках кабинета, чтобы исключить коллизии
CREATE UNIQUE INDEX unique_mapping_precise_identifier
ON marketplace_product_mappings (account_id, identifier_type, external_id)
WHERE identifier_type IN ('sku', 'offer_id');

-- 2. Партии закупок, продажи и FIFO-аллокации
CREATE TABLE inventory_lots (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES products(id),
    received_on DATE NOT NULL,
    occurred_at TIMESTAMPTZ,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost_kopecks BIGINT NOT NULL CHECK (unit_cost_kopecks >= 0),
    note TEXT NOT NULL DEFAULT '',
    UNIQUE (id, product_id)
);

CREATE TABLE sales (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES marketplace_accounts(id),
    product_id BIGINT NOT NULL REFERENCES products(id),
    external_line_id TEXT,
    sold_on DATE NOT NULL,
    occurred_at TIMESTAMPTZ,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_kopecks BIGINT NOT NULL CHECK (unit_price_kopecks >= 0),
    UNIQUE (account_id, external_line_id),
    UNIQUE (id, product_id),
    UNIQUE (id, account_id, product_id)
);

-- Составные FK гарантируют на уровне БД, что продажа товара А
-- физически не может списаться из партии товара Б
CREATE TABLE fifo_allocations (
    sale_id BIGINT NOT NULL,
    lot_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost_kopecks BIGINT NOT NULL CHECK (unit_cost_kopecks >= 0),
    PRIMARY KEY (sale_id, lot_id),
    FOREIGN KEY (sale_id, product_id) REFERENCES sales(id, product_id) ON DELETE CASCADE,
    FOREIGN KEY (lot_id, product_id) REFERENCES inventory_lots(id, product_id)
);

-- 3. Возвраты и три уровня привязки расходов
CREATE TABLE returns (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sale_id BIGINT NOT NULL REFERENCES sales(id),
    external_line_id TEXT,
    returned_on DATE NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    refund_kopecks BIGINT NOT NULL CHECK (refund_kopecks >= 0),
    disposition TEXT NOT NULL CHECK (disposition IN ('restock', 'write_off')),
    UNIQUE (sale_id, external_line_id),
    UNIQUE (id, sale_id)
);

CREATE TABLE return_allocations (
    return_id BIGINT NOT NULL,
    sale_id BIGINT NOT NULL,
    lot_id BIGINT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (return_id, lot_id),
    FOREIGN KEY (return_id, sale_id) REFERENCES returns(id, sale_id),
    FOREIGN KEY (sale_id, lot_id) REFERENCES fifo_allocations(sale_id, lot_id)
);

CREATE TABLE expenses (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES marketplace_accounts(id),
    product_id BIGINT REFERENCES products(id),
    sale_id BIGINT,
    external_line_id TEXT,
    incurred_on DATE NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN (
        'commission', 'logistics', 'advertising', 'storage', 'penalty', 'other'
    )),
    amount_kopecks BIGINT NOT NULL CHECK (amount_kopecks <> 0),
    UNIQUE (account_id, external_line_id),
    CHECK (sale_id IS NULL OR product_id IS NOT NULL),
    FOREIGN KEY (sale_id, account_id, product_id)
        REFERENCES sales(id, account_id, product_id) ON DELETE CASCADE
);

-- 4. Слой загрузки данных маркетплейсов (идемпотентность и ретро-правки)
CREATE TABLE sync_runs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES marketplace_accounts(id),
    entity_type TEXT NOT NULL,
    period_from DATE NOT NULL,
    period_to DATE NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
    cursor TEXT,
    fetched_rows INTEGER NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ
);

CREATE TABLE raw_operations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sync_run_id BIGINT NOT NULL REFERENCES sync_runs(id),
    account_id BIGINT NOT NULL REFERENCES marketplace_accounts(id),
    operation_type TEXT NOT NULL,
    external_operation_id TEXT NOT NULL,
    line_id TEXT NOT NULL DEFAULT '',
    source_updated_at TIMESTAMPTZ,
    payload JSONB NOT NULL,
    payload_hash TEXT NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX index_inventory_lots_fifo ON inventory_lots (product_id, received_on, id);
CREATE INDEX index_sales_fifo ON sales (product_id, sold_on, id);
CREATE INDEX index_sales_period ON sales (sold_on, id);
CREATE INDEX index_fifo_allocations_lot ON fifo_allocations (lot_id);
CREATE INDEX index_fifo_allocations_product ON fifo_allocations (product_id);
CREATE INDEX index_expenses_sale ON expenses (sale_id);
CREATE INDEX index_expenses_incurred_on ON expenses (incurred_on);
CREATE INDEX index_raw_operations_key ON raw_operations (account_id, operation_type, external_operation_id, line_id, received_at DESC);
```

### Почему выбрана такая модель

1. **Маппинг внешних ID (`TEXT`, без склейки по названиям):** для базового учёта достаточно четырёх основных идентификаторов: на Ozon это `sku` (ID товара на площадке) и `offer_id` (артикул продавца), на WB — `nm_id` (артикул WB) и `barcode` (штрихкод). Если в ассортименте появятся товары с размерной сеткой на WB, в ограничение `CHECK` таблицы маппинга простой миграцией добавляется `chrt_id` (ID размера) и при необходимости артикул продавца (`vendor_code` / `sa_name`) без изменения самой структуры. Хранение в `TEXT` сохраняет ведущие нули штрихкодов и символьные артикулы. Неоднозначные или неизвестные ID уходят в очередь разбора, а не объединяются эвристикой по названию.
2. **Три уровня расходов и дата признания:** комиссия и логистика привязаны к конкретной продаже (`account_id + product_id + sale_id`) и относятся к периоду продажи (`sales.sold_on`). Реклама часто приходит на уровень товара за день (`account_id + product_id`) и относится напрямую к этому SKU, а хранение и штрафы — на уровень кабинета (`account_id`, без `product_id`). Расходы без `sale_id` учитываются по дате начисления (`incurred_on`) отдельным запросом: товарные расходы попадают в прибыль компании, площадки и соответствующего SKU, а общие расходы кабинета без `product_id` попадают в прибыль компании и площадки и выводятся в разрезе товаров отдельной строкой "Нераспределённые расходы кабинета", чтобы не искажать юнит-экономику SKU произвольной базой распределения. Отрицательный `amount_kopecks` фиксирует отмену начисления (отдельная запись с минусом) или компенсацию площадки.
3. **Защита от задвоения сумм и потерь в SQL:** у одной продажи может быть несколько списанных партий FIFO и несколько статей расходов (как в первой продаже от 05.12: 2 партии и 3 расхода). В отчётных запросах `fifo_allocations` и `expenses` предварительно агрегируются в отдельных CTE по `sale_id` до `LEFT JOIN` с `sales`. При этом проверяется полнота списания (`allocated_quantity = sales.quantity`): продажа без FIFO не исчезает из выручки, а её себестоимость и прибыль явно помечаются как неполные (`NULL`), не подменяясь нулём.

## 3. Логика FIFO, возвратов и правок задним числом

### Правила расчёта FIFO

- Для каждого `product_id` хронология партий и продаж обрабатывается независимо.
- Внутри одного дня сначала учитываются поступления, затем продажи, а при совпадении дат порядок фиксируется по `(date, id)`. При наличии точного времени операции в рабочей системе используется `(occurred_at, id)`.
- **Приход из будущего не покрывает более раннюю продажу.** Составные внешние ключи защищают принадлежность товара и кабинета на уровне БД, а правила хронологии (`received_on <= sold_on`), достаточности остатка по каждой партии и точности цены партии проверяются внутри транзакции расчёта FIFO до фиксации изменений. Если при ручном вводе в прототипе остатка на дату продажи не хватает (или новая продажа задним числом ломает баланс последующих продаж), операция отклоняется с понятной ошибкой и откатом транзакции. В рабочей системе при импорте API такая операция сохраняется с флагом расхождения остатков, чтобы не потерять факт продажи до подгрузки поступлений.
- **Фильтрация по периоду применяется после расчёта FIFO.** Например, за период `06.12–07.12` продажа Товара А от `06.12` списывается из партии `03.12` по `1 000 ₽`, потому что партия `01.12` по `800 ₽` уже израсходована продажей от `05.12`. Остатки на складе считаются на конец выбранного периода (`date_to`).

### Возвраты (целевая модель)

- **Единое правило частичного возврата:** если маркетплейс не указал конкретную партию, возврат привязывается к списаниям исходной продажи в обратном порядке (LIFO относительно `fifo_allocations` этой продажи). Внутри транзакции проверяются три условия: суммарно возвращённое количество по продаже не превышает `sales.quantity`, по каждой партии не превышает списанное в `fifo_allocations.quantity`, а сумма строк в `return_allocations` равна `returns.quantity`.
- **Годный товар (`restock`):** уменьшает выручку на `refund_kopecks`, отменяет ранее списанную себестоимость (отдельной записью с минусом) и возвращает единицы в исходную партию по первоначальной закупочной цене (доступны к продаже с даты возврата).
- **Брак или утилизация (`write_off`):** уменьшает выручку, отменяет списанную себестоимость продажи (записью с минусом) и отражает равную ей потерю от списания, не увеличивая доступный остаток.

### Обновления задним числом

- Источником истины остаются первичные операции (`inventory_lots`, `sales`, `returns`, `expenses`).
- При добавлении или изменении операции задним числом в одной транзакции (в прототипе `BEGIN IMMEDIATE`, в рабочей системе с блокировкой по `product_id`) сначала удаляются зависимые `return_allocations`, затем `fifo_allocations`, после чего выполняется единый хронологический проход по поступлениям, продажам и возвратам `restock` (чтобы возвращённый годный товар мог корректно списаться в последующие повторные продажи).
- Если задним числом изменилась только комиссия или логистика, обновляется запись в `expenses` без пересчёта FIFO.

## 4. Интеграция с Ozon и Wildberries

1. **Коннекторы по кабинетам:** отдельные адаптеры Ozon и WB загружают данные с пагинацией, повторными попытками, ограничением частоты запросов (rate limiting) и сохранением состояния в `sync_runs`.
2. **Сырой слой (`raw_operations`) и устойчивый внешний ключ:** исходный JSON и `payload_hash` сохраняются по логическому ключу `(account_id, operation_type, external_operation_id, line_id)`. Для каждого типа импортируемой операции (`sales`, `expenses`, `returns`) этот детерминированный ключ записывается в `external_line_id` и защищается `UNIQUE`-ограничением, чтобы при обновлении исходного JSON всегда точно находить и обновлять нужную строку (`NULL` в `external_line_id` допускается только для ручного ввода).
   - Новый ключ — создаём нормализованную операцию.
   - Тот же ключ и тот же хеш — пропускаем повтор (идемпотентность).
   - Тот же ключ, новый хеш и более свежая версия — сохраняем ревизию в `raw_operations`, обновляем нормализованную операцию по `external_line_id` и запускаем пересчёт зависимых показателей.
   - Неизвестный SKU — кладём в очередь сопоставления до привязки менеджером.
3. **Период повторной загрузки:** ежедневный прогон забирает не только последние сутки, но и перепроверяет скользящее окно (14–30 дней назад) и сверяет итоги с закрывающими финансовыми отчётами маркетплейсов.

## 5. Подключение новых модулей без переработки основы

Единое ядро остаётся единственным владельцем каталога SKU, партий и финансовых фактов, а новые модули подключаются поверх него через два контракта:

- **Чтение:** SQL-представления, запросы с параметрами и read-only API / MCP-инструменты (например, для ИИ-ассистента руководителя, который отвечает на вопросы по марже, проблемным SKU и расходам, опираясь на расчёты из БД, а не на вычисления модели).
- **Реакция на события (`outbox_events`, дальнейшее расширение):** при подключении первых фоновых модулей в схему добавляется таблица `outbox_events`, куда ядро в той же транзакции пишет события `lot_received`, `sale_recorded`, `valuation_recalculated`. На них подписываются модули склада (межскладские перемещения, резервы), автозаказа закупок (расчёт точки перезаказа по скорости продаж и остаткам) и уведомлений о падении маржи.

## 6. Проверка математики на тестовых данных

| Период | Выручка | FIFO COGS | Расходы | Прибыль | Маржа | Остатки на конец периода |
|---|---:|---:|---:|---:|---:|---:|
| `01.12–07.12` (весь период) | 6 900 ₽ | 4 000 ₽ | 1 290 ₽ | 1 610 ₽ | 23,33% | 2 800 ₽ (4 шт.) |
| `06.12–07.12` (фильтр с сохранением FIFO) | 3 900 ₽ | 2 200 ₽ | 740 ₽ | 960 ₽ | 24,62% | 2 800 ₽ (4 шт.) |
| `01.12–05.12` (исторический срез) | 3 000 ₽ | 1 800 ₽ | 550 ₽ | 650 ₽ | 21,67% | 5 000 ₽ (7 шт.) |

Контрольный инвариант сохранения стоимости за весь период: `6 800 ₽ (закуплено) = 4 000 ₽ (списано в COGS) + 2 800 ₽ (остаток на складе)`.

## 7. Что упрощено в локальном прототипе

| Компонент | Целевой прод | Локальный прототип |
|---|---|---|
| СУБД | PostgreSQL | SQLite (`PRAGMA foreign_keys = ON`, `BEGIN IMMEDIATE`) |
| Даты тестовых данных | Реальные даты с временем (`TIMESTAMPTZ`) | Зафиксирован декабрь 2026 (`2026-12-01` .. `2026-12-07`) |
| Внешние API Ozon / WB | Фоновые коннекторы + `sync_runs` / `raw_operations` | Seed-загрузка тестовых данных + таблица маппинга внешних ID |
| Возвраты | Таблицы `returns` и `return_allocations` | Описаны в архитектуре, в прототипе не вынесены в UI |
| Расходы | Все 3 уровня привязки (продажа / товар / кабинет) | Расходы из ТЗ привязаны к продажам (схема поддерживает все 3 уровня) |
| Пересчёт FIFO | Инкрементально от ранней затронутой даты с блокировкой по SKU | Полный пересчёт затронутого SKU в одной транзакции |
