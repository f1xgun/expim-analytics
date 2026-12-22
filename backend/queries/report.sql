-- =============================================================================
-- @name: sales_pnl
-- Отчётный SQL-запрос №1: Финансовые показатели по продажам за период
-- =============================================================================
-- Предварительная агрегация fifo_allocations и expenses в отдельных CTE
-- защищает от декартова размножения строк (у одной продажи может быть
-- несколько партий FIFO и несколько статей расходов).
-- Фильтр периода применяется ПОСЛЕ хронологического расчёта FIFO.
-- Расходы, привязанные к продаже (sale_id IS NOT NULL), относятся к периоду
-- самой продажи (sales.sold_on). Если FIFO неполный или отсутствует, продажа
-- не пропадает из выручки, а cogs_kopecks и profit_kopecks возвращаются как NULL
-- с флагом is_fifo_complete = 0.

WITH fifo_cost AS (
    SELECT
        sale_id,
        SUM(quantity) AS allocated_quantity,
        SUM(quantity * unit_cost_kopecks) AS cogs_kopecks
    FROM fifo_allocations
    GROUP BY sale_id
),
sale_expenses AS (
    SELECT
        sale_id,
        SUM(amount_kopecks) AS expense_kopecks,
        SUM(CASE WHEN kind = 'commission' THEN amount_kopecks ELSE 0 END) AS commission_kopecks,
        SUM(CASE WHEN kind = 'logistics' THEN amount_kopecks ELSE 0 END) AS logistics_kopecks,
        SUM(CASE WHEN kind = 'advertising' THEN amount_kopecks ELSE 0 END) AS advertising_kopecks,
        SUM(
            CASE
                WHEN kind NOT IN ('commission', 'logistics', 'advertising') THEN amount_kopecks
                ELSE 0
            END
        ) AS other_expense_kopecks
    FROM expenses
    WHERE sale_id IS NOT NULL
    GROUP BY sale_id
)
SELECT
    sales.id AS sale_id,
    sales.sold_on,
    accounts.id AS account_id,
    accounts.marketplace,
    accounts.name AS account_name,
    products.id AS product_id,
    products.sku,
    products.name AS product_name,
    sales.quantity,
    sales.unit_price_kopecks,
    sales.quantity * sales.unit_price_kopecks AS revenue_kopecks,
    COALESCE(fifo_cost.allocated_quantity, 0) AS allocated_quantity,
    CASE WHEN COALESCE(fifo_cost.allocated_quantity, 0) = sales.quantity THEN 1 ELSE 0 END AS is_fifo_complete,
    CASE WHEN COALESCE(fifo_cost.allocated_quantity, 0) = sales.quantity THEN fifo_cost.cogs_kopecks ELSE NULL END AS cogs_kopecks,
    COALESCE(sale_expenses.expense_kopecks, 0) AS expense_kopecks,
    COALESCE(sale_expenses.commission_kopecks, 0) AS commission_kopecks,
    COALESCE(sale_expenses.logistics_kopecks, 0) AS logistics_kopecks,
    COALESCE(sale_expenses.advertising_kopecks, 0) AS advertising_kopecks,
    COALESCE(sale_expenses.other_expense_kopecks, 0) AS other_expense_kopecks,
    CASE
        WHEN COALESCE(fifo_cost.allocated_quantity, 0) = sales.quantity
        THEN (sales.quantity * sales.unit_price_kopecks) - fifo_cost.cogs_kopecks - COALESCE(sale_expenses.expense_kopecks, 0)
        ELSE NULL
    END AS profit_kopecks
FROM sales
JOIN products ON products.id = sales.product_id
JOIN marketplace_accounts AS accounts ON accounts.id = sales.account_id
LEFT JOIN fifo_cost ON fifo_cost.sale_id = sales.id
LEFT JOIN sale_expenses ON sale_expenses.sale_id = sales.id
WHERE sales.sold_on BETWEEN :date_from AND :date_to
ORDER BY sales.sold_on, sales.id;


-- =============================================================================
-- @name: inventory_as_of
-- Отчётный SQL-запрос №2: Остатки товаров и их FIFO-оценка на дату :date_to
-- =============================================================================
-- Поскольку приход из будущего никогда не списывается в более раннюю продажу,
-- остаток каждой партии на дату :date_to равен исходному количеству партии
-- за вычетом списаний только тех продаж, которые произошли не позже :date_to.

WITH consumed_as_of AS (
    SELECT
        allocations.lot_id,
        SUM(allocations.quantity) AS consumed_quantity
    FROM fifo_allocations AS allocations
    JOIN sales ON sales.id = allocations.sale_id
    WHERE sales.sold_on <= :date_to
    GROUP BY allocations.lot_id
)
SELECT
    products.id AS product_id,
    products.sku,
    products.name AS product_name,
    lots.id AS lot_id,
    lots.received_on,
    lots.quantity AS initial_quantity,
    COALESCE(consumed_as_of.consumed_quantity, 0) AS consumed_quantity,
    lots.quantity - COALESCE(consumed_as_of.consumed_quantity, 0) AS remaining_quantity,
    lots.unit_cost_kopecks,
    (lots.quantity - COALESCE(consumed_as_of.consumed_quantity, 0)) * lots.unit_cost_kopecks AS remaining_value_kopecks,
    lots.note
FROM inventory_lots AS lots
JOIN products ON products.id = lots.product_id
LEFT JOIN consumed_as_of ON consumed_as_of.lot_id = lots.id
WHERE lots.received_on <= :date_to
ORDER BY products.id, lots.received_on, lots.id;


-- =============================================================================
-- @name: non_sale_expenses
-- Отчётный SQL-запрос №3: Расходы без привязки к продаже (уровень SKU и кабинета)
-- =============================================================================
-- Реклама на товар (product_id IS NOT NULL, sale_id IS NULL) и общие расходы
-- кабинета вроде хранения и штрафов (product_id IS NULL, sale_id IS NULL)
-- учитываются по дате начисления incurred_on в выбранном периоде и добавляются
-- в итоговую прибыль компании, площадки и товара (или строку нераспределённых).

SELECT
    expenses.account_id,
    accounts.marketplace,
    accounts.name AS account_name,
    expenses.product_id,
    products.sku,
    products.name AS product_name,
    expenses.kind,
    SUM(expenses.amount_kopecks) AS amount_kopecks
FROM expenses
JOIN marketplace_accounts AS accounts ON accounts.id = expenses.account_id
LEFT JOIN products ON products.id = expenses.product_id
WHERE expenses.sale_id IS NULL
  AND expenses.incurred_on BETWEEN :date_from AND :date_to
GROUP BY
    expenses.account_id,
    accounts.marketplace,
    accounts.name,
    expenses.product_id,
    products.sku,
    products.name,
    expenses.kind
ORDER BY expenses.account_id, expenses.product_id NULLS LAST, expenses.kind;


-- =============================================================================
-- @name: data_date_bounds
-- Границы дат операций в базе данных
-- =============================================================================
SELECT
    MIN(operation_date) AS min_date,
    MAX(operation_date) AS max_date
FROM (
    SELECT received_on AS operation_date FROM inventory_lots
    UNION ALL
    SELECT sold_on AS operation_date FROM sales
    UNION ALL
    SELECT incurred_on AS operation_date FROM expenses
);


-- =============================================================================
-- @name: catalog_products
-- Справочник внутренних товаров (SKU)
-- =============================================================================
SELECT id, sku, name
FROM products
ORDER BY id ASC;


-- =============================================================================
-- @name: catalog_accounts
-- Справочник кабинетов маркетплейсов
-- =============================================================================
SELECT id, marketplace, external_account_id, name
FROM marketplace_accounts
ORDER BY id ASC;


-- =============================================================================
-- @name: catalog_mappings
-- Сопоставление внешних идентификаторов Ozon / Wildberries с внутренними SKU
-- =============================================================================
SELECT
    mappings.product_id,
    accounts.marketplace,
    accounts.name AS account_name,
    mappings.identifier_type,
    mappings.external_id
FROM marketplace_product_mappings AS mappings
JOIN marketplace_accounts AS accounts ON accounts.id = mappings.account_id
ORDER BY mappings.product_id, accounts.id, mappings.id;


-- =============================================================================
-- @name: sale_allocations_by_ids
-- Расшифровка партий FIFO для набора продаж (передаётся JSON-массив sale_ids)
-- =============================================================================
SELECT
    allocations.sale_id,
    allocations.lot_id,
    lots.received_on,
    lots.note AS lot_note,
    allocations.quantity,
    allocations.unit_cost_kopecks,
    allocations.quantity * allocations.unit_cost_kopecks AS line_cost_kopecks
FROM fifo_allocations AS allocations
JOIN inventory_lots AS lots ON lots.id = allocations.lot_id
WHERE allocations.sale_id IN (SELECT value FROM json_each(:sale_ids_json))
ORDER BY allocations.sale_id, lots.received_on, lots.id;


-- =============================================================================
-- @name: sale_expenses_by_ids
-- Расшифровка расходов для набора продаж (передаётся JSON-массив sale_ids)
-- =============================================================================
SELECT id, sale_id, kind, incurred_on, amount_kopecks
FROM expenses
WHERE sale_id IN (SELECT value FROM json_each(:sale_ids_json))
ORDER BY sale_id, id;


-- =============================================================================
-- @name: lot_allocations_by_ids
-- Расшифровка списаний по партиям на дату :date_to (передаётся JSON-массив lot_ids)
-- =============================================================================
SELECT
    allocations.lot_id,
    allocations.sale_id,
    sales.sold_on,
    accounts.marketplace,
    accounts.name AS account_name,
    allocations.quantity,
    allocations.unit_cost_kopecks,
    allocations.quantity * allocations.unit_cost_kopecks AS line_cost_kopecks
FROM fifo_allocations AS allocations
JOIN sales ON sales.id = allocations.sale_id
JOIN marketplace_accounts AS accounts ON accounts.id = sales.account_id
WHERE allocations.lot_id IN (SELECT value FROM json_each(:lot_ids_json))
  AND sales.sold_on <= :date_to
ORDER BY allocations.lot_id, sales.sold_on, sales.id;


-- =============================================================================
-- @name: non_sale_expense_details
-- Детальный список внепродажных расходов за период
-- =============================================================================
SELECT
    expenses.id,
    expenses.account_id,
    accounts.marketplace,
    accounts.name AS account_name,
    expenses.product_id,
    products.sku,
    products.name AS product_name,
    expenses.incurred_on,
    expenses.kind,
    expenses.amount_kopecks
FROM expenses
JOIN marketplace_accounts AS accounts ON accounts.id = expenses.account_id
LEFT JOIN products ON products.id = expenses.product_id
WHERE expenses.sale_id IS NULL
  AND expenses.incurred_on BETWEEN :date_from AND :date_to
ORDER BY expenses.incurred_on, expenses.id;


-- =============================================================================
-- @name: fifo_audit_as_of
-- Независимый аудит полноты FIFO-списаний по всем продажам до :date_to
-- =============================================================================
SELECT
    sales.product_id,
    sales.quantity AS sale_quantity,
    COALESCE(allocations.allocated_quantity, 0) AS allocated_quantity,
    COALESCE(allocations.allocated_cost_kopecks, 0) AS allocated_cost_kopecks
FROM sales
LEFT JOIN (
    SELECT
        sale_id,
        SUM(quantity) AS allocated_quantity,
        SUM(quantity * unit_cost_kopecks) AS allocated_cost_kopecks
    FROM fifo_allocations
    GROUP BY sale_id
) AS allocations ON allocations.sale_id = sales.id
WHERE sales.sold_on <= :date_to
  AND (:product_id IS NULL OR sales.product_id = :product_id);
