"""End-to-end REST API tests via FastAPI TestClient."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture()
def client(tmp_path: Path) -> Iterator[TestClient]:
    application = create_app(database_path=tmp_path / "test_expim.db")
    with TestClient(application) as test_client:
        yield test_client


def test_dashboard_endpoint_and_filters(client: TestClient) -> None:
    response = client.get("/api/dashboard")
    assert response.status_code == 200
    body = response.json()
    assert body["summary"]["profit_kopecks"] == 161_000
    assert body["summary"]["inventory_value_kopecks"] == 280_000
    assert len(body["sales"]) == 3
    assert len(body["sales"][0]["allocations"]) == 2
    assert len(body["sales"][0]["expenses"]) == 3

    invalid_period = client.get(
        "/api/dashboard", params={"date_from": "2026-12-07", "date_to": "2026-12-01"}
    )
    assert invalid_period.status_code == 422


def test_create_lot_and_sale_auto_recalculates_and_reset_restores(client: TestClient) -> None:
    lot_response = client.post(
        "/api/lots",
        json={
            "product_id": 1,
            "received_on": "2026-12-02",
            "quantity": 1,
            "unit_cost_rubles": "900.00",
            "note": "Партия из теста",
        },
    )
    assert lot_response.status_code == 201
    assert lot_response.json()["dashboard"]["summary"]["profit_kopecks"] == 171_000
    assert lot_response.json()["dashboard"]["summary"]["inventory_value_kopecks"] == 380_000

    sale_response = client.post(
        "/api/sales",
        json={
            "account_id": 2,
            "product_id": 1,
            "sold_on": "2026-12-08",
            "quantity": 1,
            "unit_price_rubles": 1600,
            "commission_rubles": "160.50",
            "logistics_rubles": 50,
            "advertising_rubles": 0,
        },
    )
    assert sale_response.status_code == 201
    summary = sale_response.json()["dashboard"]["summary"]
    assert summary["sales_count"] == 4
    assert summary["profit_kopecks"] == 209_950
    assert summary["inventory_value_kopecks"] == 280_000

    reset_response = client.post("/api/reset")
    assert reset_response.status_code == 200
    assert reset_response.json()["dashboard"]["summary"]["profit_kopecks"] == 161_000
    assert reset_response.json()["dashboard"]["summary"]["sales_count"] == 3


def test_sale_shortage_returns_409_and_validation_rejects_bad_input(client: TestClient) -> None:
    shortage_response = client.post(
        "/api/sales",
        json={
            "account_id": 1,
            "product_id": 1,
            "sold_on": "2026-12-08",
            "quantity": 2,
            "unit_price_rubles": 1500,
        },
    )
    assert shortage_response.status_code == 409
    assert shortage_response.json()["detail"]["shortage_quantity"] == 1

    bad_date = client.post(
        "/api/lots",
        json={
            "product_id": 1,
            "received_on": "2026-13-40",
            "quantity": 1,
            "unit_cost_rubles": 100,
        },
    )
    assert bad_date.status_code == 422

    bad_decimals = client.post(
        "/api/lots",
        json={
            "product_id": 1,
            "received_on": "2026-12-08",
            "quantity": 1,
            "unit_cost_rubles": "100.999",
        },
    )
    assert bad_decimals.status_code == 422

    bad_quantity = client.post(
        "/api/lots",
        json={
            "product_id": 1,
            "received_on": "2026-12-08",
            "quantity": 1.5,
            "unit_cost_rubles": 100,
        },
    )
    assert bad_quantity.status_code == 422


def test_delete_consumed_lot_blocked_and_unconsumed_allowed(client: TestClient) -> None:
    blocked = client.delete("/api/lots/2")
    assert blocked.status_code == 409
    assert client.get("/api/dashboard").json()["summary"]["profit_kopecks"] == 161_000

    created = client.post(
        "/api/lots",
        json={
            "product_id": 2,
            "received_on": "2026-12-08",
            "quantity": 2,
            "unit_cost_rubles": 700,
        },
    )
    lot_id = created.json()["lot_id"]
    deleted = client.delete(f"/api/lots/{lot_id}")
    assert deleted.status_code == 200
    assert deleted.json()["dashboard"]["summary"]["inventory_value_kopecks"] == 280_000


def test_backdated_sale_and_delete_sale_restore_exact_state(client: TestClient) -> None:
    """Backdated sale on 02.12 (1 unit A) shifts FIFO across 05.12/06.12; deleting restores it."""
    sale_response = client.post(
        "/api/sales",
        json={
            "account_id": 1,
            "product_id": 1,
            "sold_on": "2026-12-02",
            "quantity": 1,
            "unit_price_rubles": "1400",
            "commission_rubles": "140",
        },
    )
    assert sale_response.status_code == 201
    sale_id = sale_response.json()["sale_id"]
    by_product = {
        product["sku"]: product for product in sale_response.json()["dashboard"]["by_product"]
    }
    assert by_product["SKU-A"]["remaining_quantity"] == 0
    assert sale_response.json()["dashboard"]["summary"]["cogs_kopecks"] == 500_000

    delete_response = client.delete(f"/api/sales/{sale_id}")
    assert delete_response.status_code == 200
    assert delete_response.json()["dashboard"]["summary"]["cogs_kopecks"] == 400_000
    assert delete_response.json()["dashboard"]["summary"]["profit_kopecks"] == 161_000


def test_non_sale_expenses_endpoint_and_slice_filters(client: TestClient) -> None:
    """POST /api/expenses works for SKU & account levels; marketplace & product filters slice OK."""
    product_expense = client.post(
        "/api/expenses",
        json={
            "account_id": 1,
            "product_id": 1,
            "incurred_on": "2026-12-06",
            "kind": "advertising",
            "amount_rubles": "100",
        },
    )
    assert product_expense.status_code == 201
    account_expense = client.post(
        "/api/expenses",
        json={
            "account_id": 2,
            "product_id": None,
            "incurred_on": "2026-12-06",
            "kind": "storage",
            "amount_rubles": "200",
        },
    )
    assert account_expense.status_code == 201
    assert account_expense.json()["dashboard"]["summary"]["profit_kopecks"] == 131_000

    ozon_only = client.get("/api/dashboard", params={"marketplace": "ozon"}).json()
    assert ozon_only["summary"]["revenue_kopecks"] == 540_000
    assert ozon_only["summary"]["non_sale_expense_kopecks"] == 10_000
    assert ozon_only["summary"]["inventory_shared_across_marketplaces"] is True

    sku_a = client.get("/api/dashboard", params={"product_id": 1}).json()
    assert sku_a["summary"]["revenue_kopecks"] == 450_000
    assert sku_a["summary"]["non_sale_expense_kopecks"] == 10_000
    assert sku_a["unallocated_account_expenses_kopecks"] == 0


def test_blocker_regressions_empty_price_overflow_and_strict_schema(client: TestClient) -> None:
    """Reject null/empty sale price, huge overflow numbers, NaN, timestamp dates, extra fields."""
    for bad_price in (None, "", "   "):
        response = client.post(
            "/api/sales",
            json={
                "account_id": 1,
                "product_id": 1,
                "sold_on": "2026-12-08",
                "quantity": 1,
                "unit_price_rubles": bad_price,
            },
        )
        assert response.status_code == 422

    for payload in (
        {
            "account_id": 1,
            "product_id": 1,
            "sold_on": "2026-12-08",
            "quantity": 1,
            "unit_price_rubles": "50000000000000000",
        },
        {
            "account_id": 1,
            "product_id": 1,
            "sold_on": "2026-12-08",
            "quantity": 1,
            "unit_price_rubles": "1e999999",
        },
        {
            "account_id": 1,
            "product_id": 1,
            "sold_on": "2026-12-08",
            "quantity": 2**63,
            "unit_price_rubles": "100",
        },
        {
            "account_id": 1,
            "product_id": 1,
            "sold_on": 0,
            "quantity": 1,
            "unit_price_rubles": "100",
        },
    ):
        response = client.post("/api/sales", json=payload)
        assert response.status_code == 422

    raw_float_json = client.post(
        "/api/sales",
        content=(
            '{"account_id":1,"product_id":1,"sold_on":"2026-12-08",'
            '"quantity":1,"unit_price_rubles":1e-1000030}'
        ),
        headers={"Content-Type": "application/json"},
    )
    assert raw_float_json.status_code == 422

    raw_nan = client.post(
        "/api/sales",
        content=(
            '{"account_id":1,"product_id":1,"sold_on":"2026-12-08",'
            '"quantity":1,"unit_price_rubles":NaN}'
        ),
        headers={"Content-Type": "application/json"},
    )
    assert raw_nan.status_code == 422

    extra_field = client.post(
        "/api/expenses",
        json={
            "account_id": 1,
            "product_id": 1,
            "sale_id": 1,
            "incurred_on": "2026-12-06",
            "kind": "other",
            "amount_rubles": "100",
        },
    )
    assert extra_field.status_code == 422

    assert client.delete(f"/api/lots/{2**63}").status_code == 422

    for bad_money in (
        "1e1000000",
        "1e-1000030",
        "1.00000000000000000000000000001",
        "100000000.0000000000000000001",
        "١٠٠",
    ):
        response = client.post(
            "/api/lots",
            json={
                "product_id": 1,
                "received_on": "2026-12-08",
                "quantity": 1,
                "unit_cost_rubles": bad_money,
            },
        )
        assert response.status_code == 422

    assert client.get("/api/dashboard", params={"date_from": "0"}).status_code == 422
    assert (
        client.get("/api/dashboard", params={"date_from": "2026-12-01T00:00:00Z"}).status_code
        == 422
    )

    ok_response = client.get("/api/dashboard")
    assert ok_response.status_code == 200
    assert ok_response.json()["summary"]["profit_kopecks"] == 161_000


def test_compensating_expense_delete_expense_zero_price_and_early_lot_delete(
    client: TestClient,
) -> None:
    """Cover negative compensating expense, DELETE /api/expenses, 0-RUB sale, and early lot del."""
    compensating = client.post(
        "/api/expenses",
        json={
            "account_id": 1,
            "product_id": None,
            "incurred_on": "2026-12-06",
            "kind": "other",
            "amount_rubles": "-50.00",
        },
    )
    assert compensating.status_code == 201
    expense_id = compensating.json()["expense_id"]
    assert compensating.json()["dashboard"]["summary"]["profit_kopecks"] == 166_000
    deleted = client.delete(f"/api/expenses/{expense_id}")
    assert deleted.status_code == 200
    assert deleted.json()["dashboard"]["summary"]["profit_kopecks"] == 161_000

    promo = client.post(
        "/api/sales",
        json={
            "account_id": 1,
            "product_id": 2,
            "sold_on": "2026-12-08",
            "quantity": 1,
            "unit_price_rubles": "0",
        },
    )
    assert promo.status_code == 201
    promo_sale = promo.json()["dashboard"]["sales"][-1]
    assert promo_sale["revenue_kopecks"] == 0
    assert promo_sale["margin_percent"] is None
    client.delete(f"/api/sales/{promo.json()['sale_id']}")

    deleted_first_lot = client.delete("/api/lots/1")
    assert deleted_first_lot.status_code == 200
    assert deleted_first_lot.json()["dashboard"]["summary"]["cogs_kopecks"] == 420_000
    assert deleted_first_lot.json()["dashboard"]["summary"]["profit_kopecks"] == 141_000


def test_reset_preserves_monotonic_user_operation_ids(client: TestClient) -> None:
    """Post-reset user operations must get strictly greater IDs so stale tab deletes return 404."""
    old_lot_id = client.post(
        "/api/lots",
        json={
            "product_id": 1,
            "received_on": "2026-12-08",
            "quantity": 1,
            "unit_cost_rubles": "900",
        },
    ).json()["lot_id"]
    old_sale_id = client.post(
        "/api/sales",
        json={
            "account_id": 1,
            "product_id": 1,
            "sold_on": "2026-12-08",
            "quantity": 1,
            "unit_price_rubles": "1500",
        },
    ).json()["sale_id"]
    old_expense_id = client.post(
        "/api/expenses",
        json={
            "account_id": 1,
            "product_id": None,
            "incurred_on": "2026-12-07",
            "kind": "storage",
            "amount_rubles": "100",
        },
    ).json()["expense_id"]

    assert client.post("/api/reset").status_code == 200

    new_lot_id = client.post(
        "/api/lots",
        json={
            "product_id": 2,
            "received_on": "2026-12-08",
            "quantity": 1,
            "unit_cost_rubles": "700",
        },
    ).json()["lot_id"]
    new_sale_id = client.post(
        "/api/sales",
        json={
            "account_id": 1,
            "product_id": 2,
            "sold_on": "2026-12-08",
            "quantity": 1,
            "unit_price_rubles": "1200",
        },
    ).json()["sale_id"]
    new_expense_id = client.post(
        "/api/expenses",
        json={
            "account_id": 2,
            "product_id": None,
            "incurred_on": "2026-12-07",
            "kind": "storage",
            "amount_rubles": "200",
        },
    ).json()["expense_id"]

    assert new_lot_id > old_lot_id
    assert new_sale_id > old_sale_id
    assert new_expense_id > old_expense_id

    assert client.delete(f"/api/lots/{old_lot_id}").status_code == 404
    assert client.delete(f"/api/sales/{old_sale_id}").status_code == 404
    assert client.delete(f"/api/expenses/{old_expense_id}").status_code == 404
