"""Run the separate offline reference through the current evaluator."""

if __package__ in {None, ""}:
    import sys
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.research.experiment import main


if __name__ == "__main__":
    main(default_conditions=("offline",))
