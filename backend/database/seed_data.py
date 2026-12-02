"""Compatibility entry point for creating a new fictional SQLite dataset."""

if __package__ in {None, ""}:
    import sys
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.config import settings
from backend.database.datasets import build_dataset


def init_database():
    return build_dataset(settings.database)["counts"]


if __name__ == "__main__":
    print(init_database())
