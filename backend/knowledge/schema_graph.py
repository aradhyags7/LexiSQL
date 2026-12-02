"""Foreign-key graph for the judicial schema."""

import sqlite3
from collections import defaultdict, deque
from contextlib import closing
from dataclasses import asdict, dataclass
from functools import lru_cache
from pathlib import Path

from backend.validation.sql_policy import TABLES


@dataclass(frozen=True, order=True)
class Relationship:
    source: str
    source_column: str
    target: str
    target_column: str

    @property
    def key(self) -> str:
        return f"{self.source}.{self.source_column} -> {self.target}.{self.target_column}"

    def other(self, table: str) -> str:
        return self.target if table == self.source else self.source


class SchemaGraph:
    def __init__(self, connection: sqlite3.Connection):
        self.columns = {}
        self.adjacency = defaultdict(list)
        relationships = []
        for table in sorted(TABLES):
            self.columns[table] = {row[1]: row[2] for row in connection.execute(f'PRAGMA table_info("{table}")')}
            for row in connection.execute(f'PRAGMA foreign_key_list("{table}")'):
                edge = Relationship(table, row[3], row[2], row[4])
                relationships.append(edge)
                self.adjacency[edge.source].append(edge)
                self.adjacency[edge.target].append(edge)
        self.relationships = tuple(sorted(relationships))

    def paths(self, source: str, target: str, preferred: set[str] | None = None) -> list[tuple[Relationship, ...]]:
        """Rank short simple paths by length, then by evidence from the question."""
        if source == target:
            return [()]
        preferred = preferred or set()
        queue = deque([(source, frozenset({source}), ())])
        candidates = []
        while queue:
            node, visited, path = queue.popleft()
            if len(path) >= 4:
                continue
            for edge in self.adjacency[node]:
                next_table = edge.other(node)
                if next_table in visited:
                    continue
                next_path = (*path, edge)
                if next_table == target:
                    candidates.append(next_path)
                else:
                    queue.append((next_table, visited | {next_table}, next_path))
        return sorted(candidates, key=lambda path: (
            len(path), -sum(edge.key in preferred for edge in path), tuple(edge.key for edge in path)
        ))

    def explain(self) -> dict:
        return {"tables": self.columns, "relationships": [
            {**asdict(edge), "key": edge.key} for edge in self.relationships
        ]}


@lru_cache(maxsize=1)
def schema_graph() -> SchemaGraph:
    ddl = Path(__file__).resolve().parents[1] / "database" / "schema.sql"
    with closing(sqlite3.connect(":memory:")) as connection:
        connection.executescript(ddl.read_text(encoding="utf-8"))
        return SchemaGraph(connection)
