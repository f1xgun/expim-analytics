"""Loader for named SQL statements (-- @name: <key>) stored in backend/queries/*.sql."""

from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path

QUERIES_DIRECTORY = Path(__file__).resolve().parent.parent / "queries"
QUERY_HEADER_PATTERN = re.compile(r"^\s*--\s*@name:\s*([a-zA-Z0-9_]+)\s*$")


def _extract_executable_sql(lines: list[str], file_stem: str, query_name: str) -> str:
    statement = "\n".join(lines).strip().rstrip(";").strip()
    has_sql_line = any(
        line.strip() and not line.strip().startswith("--") for line in statement.splitlines()
    )
    if not has_sql_line:
        raise RuntimeError(
            f"Запрос '{query_name}' в queries/{file_stem}.sql не содержит исполняемого SQL"
        )
    return statement


@lru_cache(maxsize=8)
def load_sql_file(file_stem: str) -> dict[str, str]:
    """Parse all named SQL statements from backend/queries/<file_stem>.sql."""
    sql_path = QUERIES_DIRECTORY / f"{file_stem}.sql"
    raw_sql = sql_path.read_text(encoding="utf-8")
    queries: dict[str, str] = {}
    current_name: str | None = None
    buffer: list[str] = []

    def register(name: str, lines: list[str]) -> None:
        if name in queries:
            raise RuntimeError(f"Дублирующееся имя запроса '{name}' в queries/{file_stem}.sql")
        queries[name] = _extract_executable_sql(lines, file_stem, name)

    for line in raw_sql.splitlines():
        match = QUERY_HEADER_PATTERN.match(line)
        if match:
            if current_name is not None:
                register(current_name, buffer)
            current_name = match.group(1)
            buffer = []
            continue
        if current_name is not None:
            buffer.append(line)

    if current_name is not None:
        register(current_name, buffer)

    return queries


def get_sql(file_stem: str, query_name: str) -> str:
    """Return one named SQL statement from backend/queries/<file_stem>.sql."""
    queries = load_sql_file(file_stem)
    if query_name not in queries:
        raise RuntimeError(f"В файле queries/{file_stem}.sql отсутствует запрос '{query_name}'")
    return queries[query_name]
