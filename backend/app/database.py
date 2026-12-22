"""SQLite connection management, transaction guards, schema setup, and demo seeding."""

from __future__ import annotations

import os
import sqlite3
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

from app.fifo import recalculate_all_fifo

BACKEND_DIRECTORY = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIRECTORY.parent
SCHEMA_PATH = BACKEND_DIRECTORY / "schema.sql"
DEFAULT_DATABASE_PATH = PROJECT_ROOT / "data" / "expim_analytics.db"


def get_database_path() -> Path:
    environment_path = os.environ.get("EXPIM_DB_PATH")
    if environment_path:
        return Path(environment_path)
    return DEFAULT_DATABASE_PATH


def connect_database(database_path: Path | str | None = None) -> sqlite3.Connection:
    target = str(database_path) if database_path is not None else str(get_database_path())
    if target != ":memory:":
        Path(target).parent.mkdir(parents=True, exist_ok=True)
    # isolation_level=None puts sqlite3 in autocommit so we explicitly control BEGIN IMMEDIATE
    connection = sqlite3.connect(target, isolation_level=None, check_same_thread=False)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON;")
    connection.execute("PRAGMA synchronous = NORMAL;")
    connection.execute("PRAGMA temp_store = MEMORY;")
    connection.execute("PRAGMA busy_timeout = 5000;")
    return connection


@contextmanager
def read_transaction(connection: sqlite3.Connection) -> Generator[sqlite3.Connection, None, None]:
    """Run a snapshot-consistent SQLite read transaction to prevent torn multi-query reads."""
    if connection.in_transaction:
        yield connection
        return
    connection.execute("BEGIN DEFERRED;")
    try:
        yield connection
    finally:
        if connection.in_transaction:
            connection.execute("COMMIT;")


@contextmanager
def write_transaction(connection: sqlite3.Connection) -> Generator[sqlite3.Connection, None, None]:
    """Run an atomic serialized SQLite write transaction with rollback on body or commit error."""
    connection.execute("BEGIN IMMEDIATE;")
    try:
        yield connection
        if connection.in_transaction:
            connection.execute("COMMIT;")
    except BaseException:
        if connection.in_transaction:
            connection.execute("ROLLBACK;")
        raise


def initialize_schema(connection: sqlite3.Connection) -> None:
    database_file = connection.execute("PRAGMA database_list").fetchone()[2]
    if database_file:
        connection.execute("PRAGMA journal_mode = WAL;")
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    connection.executescript(schema_sql)
    connection.execute("PRAGMA foreign_keys = ON;")


def _insert_demo_dataset(connection: sqlite3.Connection) -> None:
    """Insert the exact EXPIM assignment dataset (December 2026)."""
    connection.executemany(
        "INSERT INTO products (id, sku, name) VALUES (?, ?, ?)",
        [
            (1, "SKU-A", "Товар А"),
            (2, "SKU-B", "Товар Б"),
        ],
    )
    connection.executemany(
        """
        INSERT INTO marketplace_accounts (id, marketplace, external_account_id, name)
        VALUES (?, ?, ?, ?)
        """,
        [
            (1, "ozon", "ozon-main", "Ozon"),
            (2, "wb", "wb-main", "Wildberries"),
        ],
    )
    connection.executemany(
        """
        INSERT INTO marketplace_product_mappings (
            account_id, product_id, identifier_type, external_id
        )
        VALUES (?, ?, ?, ?)
        """,
        [
            (1, 1, "sku", "104829101"),
            (1, 1, "offer_id", "SKU-A"),
            (2, 1, "nm_id", "219481022"),
            (2, 1, "barcode", "4607001234561"),
            (1, 2, "sku", "104829202"),
            (1, 2, "offer_id", "SKU-B"),
            (2, 2, "nm_id", "219481088"),
            (2, 2, "barcode", "4607001234578"),
        ],
    )
    # Test purchases:
    # 01.12 Товар А: 1 x 800 ₽
    # 03.12 Товар А: 3 x 1 000 ₽
    # 04.12 Товар Б: 5 x 600 ₽
    connection.executemany(
        """
        INSERT INTO inventory_lots (id, product_id, received_on, quantity, unit_cost_kopecks, note)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        [
            (1, 1, "2026-12-01", 1, 80_000, "Стартовая закупка"),
            (2, 1, "2026-12-03", 3, 100_000, "Дозакупка по новой цене"),
            (3, 2, "2026-12-04", 5, 60_000, "Основная партия"),
        ],
    )
    # Test sales:
    # 05.12 Ozon Товар А: 2 x 1 500 ₽
    # 06.12 WB   Товар А: 1 x 1 500 ₽
    # 07.12 Ozon Товар Б: 2 x 1 200 ₽
    connection.executemany(
        """
        INSERT INTO sales (
            id, account_id, product_id, external_line_id,
            sold_on, quantity, unit_price_kopecks
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (1, 1, 1, "demo-ozon-001", "2026-12-05", 2, 150_000),
            (2, 2, 1, "demo-wb-001", "2026-12-06", 1, 150_000),
            (3, 1, 2, "demo-ozon-002", "2026-12-07", 2, 120_000),
        ],
    )
    # Test expenses (commission, logistics, advertising per sale):
    connection.executemany(
        """
        INSERT INTO expenses (
            id, account_id, product_id, sale_id, external_line_id,
            incurred_on, kind, amount_kopecks
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            (1, 1, 1, 1, "demo-expense-1-commission", "2026-12-05", "commission", 30_000),
            (2, 1, 1, 1, "demo-expense-1-logistics", "2026-12-05", "logistics", 10_000),
            (3, 1, 1, 1, "demo-expense-1-advertising", "2026-12-05", "advertising", 15_000),
            (4, 2, 1, 2, "demo-expense-2-commission", "2026-12-06", "commission", 15_000),
            (5, 2, 1, 2, "demo-expense-2-logistics", "2026-12-06", "logistics", 5_000),
            (6, 2, 1, 2, "demo-expense-2-advertising", "2026-12-06", "advertising", 10_000),
            (7, 1, 2, 3, "demo-expense-3-commission", "2026-12-07", "commission", 24_000),
            (8, 1, 2, 3, "demo-expense-3-logistics", "2026-12-07", "logistics", 12_000),
            (9, 1, 2, 3, "demo-expense-3-advertising", "2026-12-07", "advertising", 8_000),
        ],
    )


def ensure_initialized(connection: sqlite3.Connection) -> None:
    """Create schema and seed demo data if the database is empty."""
    initialize_schema(connection)
    if connection.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
        with write_transaction(connection):
            if connection.execute("SELECT COUNT(*) FROM products").fetchone()[0] == 0:
                _insert_demo_dataset(connection)
                recalculate_all_fifo(connection)


def reset_demo_data_in_transaction(connection: sqlite3.Connection) -> None:
    """Wipe all rows and restore the initial EXPIM dataset inside an active write transaction."""
    if not connection.in_transaction:
        raise RuntimeError("reset_demo_data_in_transaction должен вызываться внутри транзакции")
    for table_name in (
        "fifo_allocations",
        "expenses",
        "sales",
        "inventory_lots",
        "marketplace_product_mappings",
        "marketplace_accounts",
        "products",
    ):
        connection.execute(f"DELETE FROM {table_name}")
    # Preserve sqlite_sequence for transactional tables (inventory_lots, sales, expenses)
    # so post-reset operations never reuse IDs that another tab might still reference.
    connection.execute(
        """
        DELETE FROM sqlite_sequence
        WHERE name IN ('products', 'marketplace_accounts', 'marketplace_product_mappings')
        """
    )
    _insert_demo_dataset(connection)
    recalculate_all_fifo(connection)


def reset_demo_data(connection: sqlite3.Connection) -> None:
    """Ensure schema exists and atomically restore the exact initial EXPIM test dataset."""
    initialize_schema(connection)
    with write_transaction(connection):
        reset_demo_data_in_transaction(connection)
