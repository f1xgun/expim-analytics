-- EXPIM Analytics — Исполняемая схема прототипа (SQLite 3)
-- Все денежные значения хранятся в копейках (INTEGER), даты в ISO YYYY-MM-DD.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS marketplace_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    marketplace TEXT NOT NULL CHECK (marketplace IN ('ozon', 'wb')),
    external_account_id TEXT NOT NULL,
    name TEXT NOT NULL,
    UNIQUE (marketplace, external_account_id)
);

CREATE TABLE IF NOT EXISTS marketplace_product_mappings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES marketplace_accounts(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    identifier_type TEXT NOT NULL CHECK (identifier_type IN (
        'sku', 'offer_id', 'nm_id', 'barcode'
    )),
    external_id TEXT NOT NULL,
    UNIQUE (account_id, identifier_type, external_id, product_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS unique_mapping_precise_identifier
ON marketplace_product_mappings (account_id, identifier_type, external_id)
WHERE identifier_type IN ('sku', 'offer_id');

CREATE TABLE IF NOT EXISTS inventory_lots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id),
    received_on TEXT NOT NULL CHECK (received_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    quantity INTEGER NOT NULL CHECK (typeof(quantity) = 'integer' AND quantity > 0),
    unit_cost_kopecks INTEGER NOT NULL CHECK (typeof(unit_cost_kopecks) = 'integer' AND unit_cost_kopecks >= 0),
    note TEXT NOT NULL DEFAULT '',
    UNIQUE (id, product_id)
);

CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES marketplace_accounts(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    external_line_id TEXT,
    sold_on TEXT NOT NULL CHECK (sold_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    quantity INTEGER NOT NULL CHECK (typeof(quantity) = 'integer' AND quantity > 0),
    unit_price_kopecks INTEGER NOT NULL CHECK (typeof(unit_price_kopecks) = 'integer' AND unit_price_kopecks >= 0),
    UNIQUE (account_id, external_line_id),
    UNIQUE (id, product_id),
    UNIQUE (id, account_id, product_id)
);

CREATE TABLE IF NOT EXISTS fifo_allocations (
    sale_id INTEGER NOT NULL,
    lot_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (typeof(quantity) = 'integer' AND quantity > 0),
    unit_cost_kopecks INTEGER NOT NULL CHECK (typeof(unit_cost_kopecks) = 'integer' AND unit_cost_kopecks >= 0),
    PRIMARY KEY (sale_id, lot_id),
    FOREIGN KEY (sale_id, product_id) REFERENCES sales(id, product_id) ON DELETE CASCADE,
    FOREIGN KEY (lot_id, product_id) REFERENCES inventory_lots(id, product_id)
);

CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id INTEGER NOT NULL REFERENCES marketplace_accounts(id),
    product_id INTEGER REFERENCES products(id),
    sale_id INTEGER,
    external_line_id TEXT,
    incurred_on TEXT NOT NULL CHECK (incurred_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    kind TEXT NOT NULL CHECK (kind IN (
        'commission', 'logistics', 'advertising', 'storage', 'penalty', 'other'
    )),
    amount_kopecks INTEGER NOT NULL CHECK (typeof(amount_kopecks) = 'integer' AND amount_kopecks <> 0),
    UNIQUE (account_id, external_line_id),
    CHECK (sale_id IS NULL OR product_id IS NOT NULL),
    FOREIGN KEY (sale_id, account_id, product_id)
        REFERENCES sales(id, account_id, product_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS index_inventory_lots_fifo ON inventory_lots (product_id, received_on, id);
CREATE INDEX IF NOT EXISTS index_sales_fifo ON sales (product_id, sold_on, id);
CREATE INDEX IF NOT EXISTS index_sales_period ON sales (sold_on, id);
CREATE INDEX IF NOT EXISTS index_fifo_allocations_lot ON fifo_allocations (lot_id);
CREATE INDEX IF NOT EXISTS index_fifo_allocations_product ON fifo_allocations (product_id);
CREATE INDEX IF NOT EXISTS index_expenses_sale ON expenses (sale_id);
CREATE INDEX IF NOT EXISTS index_expenses_incurred_on ON expenses (incurred_on);
