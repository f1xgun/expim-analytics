"""Thin FastAPI HTTP layer for EXPIM Analytics and static frontend serving."""

from __future__ import annotations

import math
import sqlite3
import time
from collections.abc import AsyncGenerator, Awaitable, Callable, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, status
from fastapi import Path as FastApiPath
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.database import (
    PROJECT_ROOT,
    connect_database,
    ensure_initialized,
    get_database_path,
    read_transaction,
)
from app.fifo import InsufficientStockError
from app.models import (
    DashboardResponse,
    ExpenseCreatedResponse,
    ExpenseDeletedResponse,
    HealthResponse,
    LotCreatedResponse,
    LotDeletedResponse,
    ResetResponse,
    SaleCreatedResponse,
    SaleDeletedResponse,
)
from app.money import MAX_ENTITY_ID
from app.operations import (
    EntityNotFoundError,
    delete_expense_record,
    delete_purchase_lot,
    delete_sale_record,
    record_expense,
    record_purchase_lot,
    record_sale,
    reset_demo_dataset,
)
from app.reports import build_dashboard
from app.schemas import CreateExpenseRequest, CreateLotRequest, CreateSaleRequest, parse_iso_date


def get_database_connection(request: Request) -> Iterator[sqlite3.Connection]:
    """Provide a request-scoped SQLite connection (or shared connection for :memory: tests)."""
    memory_connection: sqlite3.Connection | None = getattr(
        request.app.state, "memory_connection", None
    )
    if memory_connection is not None:
        yield memory_connection
        return
    connection = connect_database(request.app.state.database_path)
    try:
        yield connection
    finally:
        connection.close()


DatabaseConnection = Annotated[sqlite3.Connection, Depends(get_database_connection)]
EntityId = Annotated[int, FastApiPath(gt=0, le=MAX_ENTITY_ID)]


def _parse_query_date(raw_date: str | None) -> str | None:
    if raw_date is None:
        return None
    try:
        return parse_iso_date(raw_date).isoformat()
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(error),
        ) from error


def _sanitize_json_value(value: object) -> object:
    """Replace non-JSON-serializable values (e.g. float NaN/Inf) inside validation errors."""
    if isinstance(value, float) and not math.isfinite(value):
        return str(value)
    if isinstance(value, dict):
        return {str(key): _sanitize_json_value(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_sanitize_json_value(item) for item in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)


def _register_exception_handlers(application: FastAPI) -> None:
    @application.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, error: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={"detail": _sanitize_json_value(error.errors())},
        )

    @application.exception_handler(EntityNotFoundError)
    async def handle_not_found(_request: Request, error: EntityNotFoundError) -> JSONResponse:
        return JSONResponse(status_code=status.HTTP_404_NOT_FOUND, content={"detail": str(error)})

    @application.exception_handler(InsufficientStockError)
    async def handle_insufficient_stock(
        _request: Request, error: InsufficientStockError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={
                "detail": {
                    "message": str(error),
                    "product_id": error.product_id,
                    "sold_on": error.sold_on,
                    "requested_quantity": error.requested_quantity,
                    "available_quantity": error.available_quantity,
                    "shortage_quantity": error.shortage_quantity,
                }
            },
        )

    @application.exception_handler(sqlite3.IntegrityError)
    async def handle_sqlite_integrity(
        _request: Request, _error: sqlite3.IntegrityError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={"detail": "Операция нарушает ограничения целостности данных"},
        )

    @application.exception_handler(sqlite3.OperationalError)
    async def handle_sqlite_operational(
        _request: Request, _error: sqlite3.OperationalError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"detail": "База данных временно недоступна, повторите запрос"},
        )

    @application.exception_handler(OverflowError)
    async def handle_overflow(_request: Request, _error: OverflowError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={"detail": "Числовое значение превышает допустимый предел"},
        )


def _mount_frontend(application: FastAPI) -> None:
    frontend_build_directory = PROJECT_ROOT / "frontend" / "dist"
    if not frontend_build_directory.is_dir():
        return
    resolved_build_root = frontend_build_directory.resolve()
    assets_directory = frontend_build_directory / "assets"
    if assets_directory.is_dir():
        application.mount("/assets", StaticFiles(directory=str(assets_directory)), name="assets")

    @application.get("/", include_in_schema=False)
    def serve_index() -> FileResponse:
        return FileResponse(frontend_build_directory / "index.html")

    @application.get("/{file_path:path}", include_in_schema=False)
    def serve_static_file(file_path: str) -> FileResponse:
        if file_path.startswith("api/"):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not Found")
        candidate = (resolved_build_root / file_path).resolve()
        if candidate.is_file() and candidate.is_relative_to(resolved_build_root):
            return FileResponse(candidate)
        return FileResponse(frontend_build_directory / "index.html")


def create_app(database_path: Path | str | None = None) -> FastAPI:
    """Create configured FastAPI app bound to a specific SQLite path (or env default)."""
    resolved_database_path = database_path if database_path is not None else get_database_path()

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncGenerator[None, None]:
        application.state.database_path = resolved_database_path
        application.state.memory_connection = None
        application.state.wal_anchor_connection = None
        if str(resolved_database_path) == ":memory:":
            memory_connection = connect_database(":memory:")
            ensure_initialized(memory_connection)
            application.state.memory_connection = memory_connection
        else:
            anchor_connection = connect_database(resolved_database_path)
            ensure_initialized(anchor_connection)
            # Keep one idle connection open so SQLite WAL stays hot instead of
            # checkpointing and unlinking -wal/-shm on every HTTP request.
            application.state.wal_anchor_connection = anchor_connection
        yield
        if application.state.memory_connection is not None:
            application.state.memory_connection.close()
            application.state.memory_connection = None
        if application.state.wal_anchor_connection is not None:
            application.state.wal_anchor_connection.close()
            application.state.wal_anchor_connection = None

    application = FastAPI(
        title="EXPIM Analytics API",
        version="0.1.0",
        description="Внутренняя система управленческой аналитики Ozon / Wildberries с FIFO-учётом.",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @application.middleware("http")
    async def add_server_timing(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        started_at = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - started_at) * 1000
        response.headers["Server-Timing"] = f"app;dur={elapsed_ms:.2f}"
        return response

    _register_exception_handlers(application)

    @application.get("/api/health")
    def health() -> HealthResponse:
        return HealthResponse(status="ok")

    @application.get("/api/dashboard")
    def get_dashboard(
        connection: DatabaseConnection,
        date_from: Annotated[str | None, Query()] = None,
        date_to: Annotated[str | None, Query()] = None,
        product_id: Annotated[int | None, Query(gt=0, le=MAX_ENTITY_ID)] = None,
        marketplace: Annotated[Literal["ozon", "wb"] | None, Query()] = None,
    ) -> DashboardResponse:
        parsed_date_from = _parse_query_date(date_from)
        parsed_date_to = _parse_query_date(date_to)
        try:
            with read_transaction(connection):
                return build_dashboard(
                    connection,
                    date_from=parsed_date_from,
                    date_to=parsed_date_to,
                    product_id=product_id,
                    marketplace=marketplace,
                )
        except ValueError as error:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=str(error),
            ) from error

    @application.post("/api/lots", status_code=status.HTTP_201_CREATED)
    def create_lot(payload: CreateLotRequest, connection: DatabaseConnection) -> LotCreatedResponse:
        return record_purchase_lot(connection, payload)

    @application.delete("/api/lots/{lot_id}")
    def delete_lot(lot_id: EntityId, connection: DatabaseConnection) -> LotDeletedResponse:
        return delete_purchase_lot(connection, lot_id)

    @application.post("/api/sales", status_code=status.HTTP_201_CREATED)
    def create_sale(
        payload: CreateSaleRequest, connection: DatabaseConnection
    ) -> SaleCreatedResponse:
        return record_sale(connection, payload)

    @application.delete("/api/sales/{sale_id}")
    def delete_sale(sale_id: EntityId, connection: DatabaseConnection) -> SaleDeletedResponse:
        return delete_sale_record(connection, sale_id)

    @application.post("/api/expenses", status_code=status.HTTP_201_CREATED)
    def create_expense(
        payload: CreateExpenseRequest, connection: DatabaseConnection
    ) -> ExpenseCreatedResponse:
        return record_expense(connection, payload)

    @application.delete("/api/expenses/{expense_id}")
    def delete_expense(
        expense_id: EntityId, connection: DatabaseConnection
    ) -> ExpenseDeletedResponse:
        return delete_expense_record(connection, expense_id)

    @application.post("/api/reset")
    def reset_data(connection: DatabaseConnection) -> ResetResponse:
        return reset_demo_dataset(connection)

    _mount_frontend(application)
    return application


app = create_app()
