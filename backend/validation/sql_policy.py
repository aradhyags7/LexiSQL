"""Structural rules for SQLite queries before they reach the database."""

import re
from dataclasses import dataclass

import sqlglot
from sqlglot import exp
from sqlglot.errors import SqlglotError
from sqlglot.optimizer.scope import Scope, traverse_scope


TABLES = frozenset({
    "courts", "judges", "cases", "parties", "hearings", "orders_judgments", "acts_sections"
})


@dataclass(frozen=True)
class QueryError(Exception):
    code: str
    message: str

    def __str__(self) -> str:
        return self.message


@dataclass(frozen=True)
class ValidatedSQL:
    sql: str
    tree: exp.Expression


def validate_sql(raw_sql: str) -> ValidatedSQL:
    if len(raw_sql) > 24_000 or "\x00" in raw_sql:
        raise QueryError("invalid_sql", "SQL exceeds the input limits or contains an invalid character.")
    fenced = re.fullmatch(r"\s*```(?:sql)?\s*(.*?)\s*```\s*", raw_sql, re.IGNORECASE | re.DOTALL)
    sql = (fenced.group(1) if fenced else raw_sql).strip()
    try:
        statements = [stmt for stmt in sqlglot.parse(sql, read="sqlite") if stmt is not None]
    except (SqlglotError, RecursionError) as error:
        raise QueryError("parse_error", "Could not parse the SQL as SQLite.") from error

    if len(statements) != 1:
        raise QueryError("statement_count", "Provide exactly one SQL statement.")
    tree = statements[0]
    if not isinstance(tree, (exp.Select, exp.SetOperation)):
        raise QueryError("read_only", "Only SELECT queries and read-only CTEs are allowed.")
    for node in tree.walk():
        if isinstance(node, (exp.DDL, exp.DML, exp.Into, exp.Command)):
            raise QueryError("read_only", "A query cannot contain a data-changing operation.")
        if isinstance(node, exp.With) and node.args.get("recursive"):
            raise QueryError("recursive_query", "Recursive CTEs are disabled.")
        if isinstance(node, exp.CTE) and not isinstance(node.this, (exp.Select, exp.SetOperation)):
            raise QueryError("read_only", "Every CTE must contain a SELECT query.")

    try:
        scopes = traverse_scope(tree)
        for scope in scopes:
            for table in scope.tables:
                if not isinstance(table.this, exp.Identifier) or table.catalog or table.db:
                    raise QueryError("unauthorized_source", "Only unqualified judicial tables and CTEs are allowed.")
                if not isinstance(scope.sources.get(table.alias_or_name), Scope) and table.name.lower() not in TABLES:
                    raise QueryError("unknown_table", f"Table '{table.name}' is outside the judicial schema.")

            query = scope.expression
            from_clause = query.args.get("from_")
            joined_aliases = {from_clause.this.alias_or_name.lower()} if from_clause else set()
            for join in query.args.get("joins") or ():
                alias = join.this.alias_or_name.lower()
                condition = join.args.get("on")
                if join.kind == "CROSS" or (condition is None and not join.args.get("using")):
                    raise QueryError("invalid_join", "Use an explicit relational JOIN with ON or USING.")
                if condition is not None:
                    match = any(
                        alias in {left.table.lower(), right.table.lower()}
                        and bool({left.table.lower(), right.table.lower()} & joined_aliases)
                        for equality in condition.find_all(exp.EQ)
                        if isinstance(left := equality.this, exp.Column)
                        and isinstance(right := equality.expression, exp.Column)
                        and not equality.find_ancestor(exp.Or, exp.Not)
                    )
                    if not match:
                        raise QueryError("invalid_join", "An ON clause must equate columns from the joined sources.")
                joined_aliases.add(alias)
    except (SqlglotError, RecursionError) as error:
        raise QueryError("invalid_scope", "The query sources could not be resolved.") from error
    return ValidatedSQL(sql, tree)
