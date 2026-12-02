"""Infrastructure shared by approved operations that may change judicial data."""

import sqlite3
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def write_transaction(path: Path, *, dry_run: bool = False):
    connection = sqlite3.connect(path.resolve().as_uri() + "?mode=rw", uri=True, timeout=5, isolation_level=None)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA trusted_schema = OFF")
        connection.execute("BEGIN IMMEDIATE")
        yield connection
        if dry_run:
            connection.rollback()
        else:
            connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        connection.close()
