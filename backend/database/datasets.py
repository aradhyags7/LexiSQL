"""Create versioned, fictional SQLite datasets without altering an existing snapshot."""

import argparse
import os
import random
import sqlite3
import tempfile
import time
from contextlib import closing
from datetime import date, timedelta
from pathlib import Path

from backend.config import ROOT
from backend.validation.sql_policy import TABLES


PROFILES = {"small": 600, "medium": 10_000, "large": 100_000, "stress": 1_000_000}
STATES = ("Delhi", "Maharashtra", "Karnataka", "Tamil Nadu", "Uttar Pradesh", "West Bengal")
STATUS = ("PENDING", "DISPOSED", "ADJOURNED", "RESERVED_FOR_JUDGMENT", "HEARING")
CASE_TYPES = ("Bail Application", "Writ Petition", "Criminal Appeal", "Civil Suit", "Special Leave Petition",
              "Public Interest Litigation")
ACTS = (
    ("Code of Criminal Procedure", "Section 439", "Historical criminal procedure reference"),
    ("Code of Criminal Procedure", "Section 436A", "Historical criminal procedure reference"),
    ("Indian Penal Code", "Section 302", "Historical penal code reference"),
    ("Constitution of India", "Article 226", "Constitutional provision"),
    ("Code of Civil Procedure", "Section 96", "Civil appeals reference"),
)
SCHEMA = ROOT / "database" / "schema.sql"
INSERTIONS = {
    "cases": "case_id,case_number,cnr_number,court_id,judge_id,case_type,filing_date,registration_date,status,stage,matter_nature",
    "parties": "case_id,party_type,name,advocate_name,state",
    "hearings": "case_id,hearing_date,court_hall,purpose_of_hearing,business_recorded,next_hearing_date",
    "orders_judgments": "case_id,judge_id,order_date,order_type,disposal_nature,verdict_summary,relief_granted",
    "acts_sections": "case_id,act_name,section_number,description",
}


def table_counts(connection: sqlite3.Connection) -> dict[str, int]:
    return {table: connection.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in sorted(TABLES)}


def build_dataset(path: Path, profile: str = "small", seed: int = 42) -> dict:
    count = PROFILES[profile]
    start = time.perf_counter()
    path = path.resolve()
    if path.exists():
        raise FileExistsError(path.name)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, suffix=".sqlite.tmp", delete=False) as file:
        temporary = Path(file.name)
    randomizer = random.Random(seed)
    try:
        with closing(sqlite3.connect(temporary)) as connection:
            connection.executescript(SCHEMA.read_text(encoding="utf-8"))
            connection.execute("CREATE TABLE dataset_info (kind TEXT, profile TEXT, random_seed INTEGER)")
            with connection:
                connection.execute("INSERT INTO dataset_info VALUES ('synthetic', ?, ?)", (profile, seed))
                connection.executemany(
                    "INSERT INTO courts (court_id,name,jurisdiction,state,court_type) VALUES (?,?,?,?,?)",
                    [(index, f"Fictional Court {index:02}", "State", STATES[(index - 1) % len(STATES)], "High Court")
                     for index in range(1, 11)],
                )
                connection.executemany(
                    "INSERT INTO judges (judge_id,court_id,name,designation,appointment_date) VALUES (?,?,?,?,?)",
                    [(index, (index - 1) // 2 + 1, f"Fictional Judge {index:02}", "Judge", "2019-01-01")
                     for index in range(1, 21)],
                )
                for begin in range(1, count + 1, 2000):
                    batch = {table: [] for table in INSERTIONS}
                    for index in range(begin, min(begin + 2000, count + 1)):
                        court = randomizer.randint(1, 10)
                        judge = 2 * court - randomizer.randint(0, 1)
                        filed = date(2020, 1, 1) + timedelta(days=randomizer.randrange(1826))
                        registered = filed + timedelta(days=randomizer.randint(1, 15))
                        status = randomizer.choices(STATUS, weights=(35, 35, 12, 8, 10))[0]
                        case_type = randomizer.choice(CASE_TYPES)
                        nature = ("Criminal" if case_type in {"Criminal Appeal", "Bail Application"}
                                  else randomizer.choice(("Civil", "Constitutional", "Commercial")))
                        batch["cases"].append((index, f"SYN/{filed.year}/{index}", f"SYN{court:02}{index:010}", court,
                                               judge, case_type, filed.isoformat(), registered.isoformat(), status,
                                               "Judgment Pronouncement" if status == "DISPOSED" else "Initial Hearing", nature))
                        for role in ("PETITIONER", "RESPONDENT"):
                            batch["parties"].append((index, role, f"Fictional {role.title()} {index}",
                                                     f"Fictional Counsel {randomizer.randint(1, 100):03}",
                                                     randomizer.choice(STATES)))
                        for number in range(randomizer.randint(0, 4)):
                            listed = registered + timedelta(days=28 * (number + 1))
                            next_date = listed + timedelta(days=28)
                            batch["hearings"].append((index, listed.isoformat(), f"Hall {court}", "Admission",
                                                      "Synthetic listing.", next_date.isoformat()))
                        if status == "DISPOSED" or randomizer.random() < 0.30:
                            order = "FINAL_JUDGMENT" if status == "DISPOSED" else (
                                "BAIL_ORDER" if case_type == "Bail Application" else "INTERIM_STAY"
                            )
                            outcome = randomizer.choice(("DISMISSED", "ALLOWED", "QUASHED") if status == "DISPOSED"
                                                        else ("ALLOWED", "DISMISSED"))
                            batch["orders_judgments"].append((index, judge, (registered + timedelta(days=90)).isoformat(),
                                                               order, outcome, "Synthetic order.", int(outcome != "DISMISSED")))
                        for citation in randomizer.sample(ACTS, randomizer.randint(1, 2)):
                            batch["acts_sections"].append((index, *citation))
                    for table, columns in INSERTIONS.items():
                        placeholders = ",".join("?" for _ in columns.split(","))
                        connection.executemany(f"INSERT INTO {table} ({columns}) VALUES ({placeholders})", batch[table])
            counts = table_counts(connection)
        if os.name == "nt":
            temporary.rename(path)
        else:
            os.link(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)
    return {"filename": path.name, "profile": profile, "seed": seed, "origin": "synthetic",
            "counts": counts, "bytes": path.stat().st_size, "elapsed_ms": round((time.perf_counter() - start) * 1000, 2)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--profile", choices=tuple(PROFILES), default="small")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    print(build_dataset(args.destination, args.profile, args.seed))
