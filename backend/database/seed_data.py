"""
Seed Data Generator for LegalNL2SQL Database
Creates SQLite database `legal_cases.db` with 1,000+ realistic court records.
"""

import os
import sqlite3
import random
from datetime import datetime, timedelta

DB_PATH = os.path.join(os.path.dirname(__file__), "legal_cases.db")
SCHEMA_PATH = os.path.join(os.path.dirname(__file__), "schema.sql")

random.seed(42)  # Deterministic seed for reproducible benchmarks

COURTS = [
    ("Supreme Court of India", "National", "New Delhi", "Supreme Court", 1950),
    ("Delhi High Court", "State", "Delhi", "High Court", 1966),
    ("Bombay High Court", "State", "Maharashtra", "High Court", 1862),
    ("Madras High Court", "State", "Tamil Nadu", "High Court", 1862),
    ("Karnataka High Court", "State", "Karnataka", "High Court", 1884),
    ("Calcutta High Court", "State", "West Bengal", "High Court", 1862),
    ("Allahabad High Court", "State", "Uttar Pradesh", "High Court", 1866),
    ("National Green Tribunal", "Tribunal", "New Delhi", "Tribunal", 2010),
    ("District & Sessions Court, Patiala House", "District", "Delhi", "District Court", 1977),
    ("City Civil and Sessions Court, Bengaluru", "District", "Karnataka", "District Court", 1980),
]

JUDGES_DATA = [
    ("Justice D. Y. Chandrachud", "Chief Justice", "2016-05-13", "2024-11-10", "ACTIVE", 1),
    ("Justice B. V. Nagarathna", "Senior Judge", "2021-08-31", "2027-10-29", "ACTIVE", 1),
    ("Justice S. Ravindra Bhat", "Senior Judge", "2019-09-23", "2023-10-20", "RETIRED", 1),
    ("Justice Sanjay Kishan Kaul", "Senior Judge", "2017-02-17", "2023-12-25", "RETIRED", 1),
    ("Justice Hima Kohli", "Senior Judge", "2021-08-31", "2024-09-01", "RETIRED", 1),
    ("Justice Abhay S. Oka", "Senior Judge", "2021-08-31", "2025-05-24", "ACTIVE", 1),
    ("Justice Vikram Nath", "Puisne Judge", "2021-08-31", "2027-09-23", "ACTIVE", 1),
    ("Justice P. S. Narasimha", "Puisne Judge", "2021-08-31", "2028-05-02", "ACTIVE", 1),
    ("Justice Manmohan", "Chief Justice", "2008-03-13", "2024-12-16", "ACTIVE", 2),
    ("Justice Pratibha M. Singh", "Senior Judge", "2017-05-15", "2030-07-19", "ACTIVE", 2),
    ("Justice Rajiv Shakdher", "Senior Judge", "2008-04-11", "2024-10-18", "ACTIVE", 2),
    ("Justice Devendra Kumar Upadhyaya", "Chief Justice", "2011-11-21", "2027-06-15", "ACTIVE", 3),
    ("Justice G. S. Patel", "Senior Judge", "2013-06-21", "2024-04-25", "RETIRED", 3),
    ("Justice K. R. Shriram", "Senior Judge", "2013-06-21", "2025-09-27", "ACTIVE", 3),
    ("Justice Sanjay V. Gangapurwala", "Chief Justice", "2010-03-17", "2024-05-23", "ACTIVE", 4),
    ("Justice N. Anand Venkatesh", "Senior Judge", "2018-06-04", "2031-07-03", "ACTIVE", 4),
    ("Justice Prasanna B. Varale", "Chief Justice", "2008-07-18", "2024-01-24", "ELEVATED", 5),
    ("Justice N. V. Anjaria", "Chief Justice", "2011-11-21", "2027-03-22", "ACTIVE", 5),
    ("Justice T. S. Sivagnanam", "Chief Justice", "2009-03-31", "2025-09-15", "ACTIVE", 6),
    ("Justice Arun Bhansali", "Chief Justice", "2013-01-08", "2029-10-14", "ACTIVE", 7),
    ("Justice Prakash Shrivastava", "Chairperson", "2008-01-18", "2026-03-30", "ACTIVE", 8),
    ("Judge Rakesh Kumar", "District Magistrate", "2015-04-10", "2032-05-01", "ACTIVE", 9),
    ("Judge Sunita Sharma", "District Magistrate", "2017-08-15", "2034-11-12", "ACTIVE", 9),
    ("Judge M. K. Gowda", "District Magistrate", "2014-06-01", "2030-08-15", "ACTIVE", 10),
]

CASE_TYPES = [
    "Writ Petition",
    "Criminal Appeal",
    "Civil Suit",
    "Special Leave Petition",
    "Bail Application",
    "Public Interest Litigation",
    "Arbitration Petition",
    "Commercial Appeal"
]

STATUSES = ["PENDING", "DISPOSED", "ADJOURNED", "RESERVED_FOR_JUDGMENT", "HEARING"]
STAGES = ["Initial Hearing", "Evidence", "Arguments", "Judgment Pronouncement", "Notice Issued", "Framing of Issues"]
MATTER_NATURES = ["Civil", "Criminal", "Constitutional", "Commercial", "Taxation", "Environmental"]

ADVOCATES = [
    "Harish Salve", "Kapil Sibal", "Mukul Rohatgi", "Indira Jaising",
    "Abhishek Manu Singhvi", "Dushyant Dave", "Gopal Subramanium", "Menaka Guruswamy",
    "K. K. Venugopal", "C. U. Singh", "Arvind Datar", "Prashant Bhushan",
    "Sidharth Luthra", "Pinky Anand", "Maninder Singh", "Gaurav Bhatia"
]

CORPORATIONS = [
    "Reliance Industries Ltd.", "Tata Consultancy Services", "State Bank of India",
    "HDFC Bank Ltd.", "Infosys Limited", "Bharat Petroleum Corp.",
    "Larsen & Toubro", "Bharti Airtel Ltd.", "National Highways Authority of India",
    "Securities and Exchange Board of India", "Reserve Bank of India",
    "Union of India", "State of Maharashtra", "State of Karnataka", "Government of NCT of Delhi"
]

INDIVIDUALS = [
    "Anand Verma", "Pooja Malhotra", "Rajesh Khurana", "Meenakshi Sundaram",
    "Vikramaditya Rao", "Farhan Akhtar", "Dr. Shalini Kulkarni", "Amitabh Sen",
    "Kavita Deshmukh", "Gurpreet Singh", "Sunil Narang", "Deepa Krishnan",
    "Tarun Majumdar", "Ritu Agrawal", "Naveen Reddy", "Sanjay Hegde"
]

ACTS = [
    ("Constitution of India", "Article 226", "Power of High Courts to issue certain writs"),
    ("Constitution of India", "Article 32", "Right to Constitutional Remedies"),
    ("Constitution of India", "Article 14", "Right to Equality before law"),
    ("Indian Penal Code", "Section 482", "Inherent powers of High Court to prevent abuse of process"),
    ("Indian Penal Code", "Section 420", "Cheating and dishonestly inducing delivery of property"),
    ("Indian Penal Code", "Section 302", "Punishment for murder"),
    ("Code of Criminal Procedure", "Section 439", "Special powers of High Court/Sessions Court regarding bail"),
    ("Code of Criminal Procedure", "Section 438", "Direction for grant of bail to person apprehending arrest"),
    ("Code of Civil Procedure", "Order 39 Rule 1", "Temporary injunctions and interlocutory orders"),
    ("Code of Civil Procedure", "Section 96", "Appeal from original decree"),
    ("Arbitration and Conciliation Act", "Section 9", "Interim measures by Court"),
    ("Arbitration and Conciliation Act", "Section 34", "Application for setting aside arbitral awards"),
    ("Companies Act", "Section 241", "Application to Tribunal for relief in cases of oppression"),
    ("National Green Tribunal Act", "Section 14", "Tribunal to settle environmental disputes"),
]


def init_database():
    """Initializes and seeds the database."""
    CASE_SUMMARY_TEMPLATES = {
        "Writ Petition": [
            "Constitutional writ petition challenging arbitrary administrative action and violation of natural justice.",
            "Petition seeking mandamus directing statutory authority to process pending regulatory clearances.",
        ],
        "Criminal Appeal": [
            "Appeal against conviction challenging appreciation of circumstantial evidence and witness reliability.",
            "Criminal appeal seeking suspension of sentence and re-evaluation of forensic record.",
        ],
        "Civil Suit": [
            "Civil suit for specific performance of commercial contract and recovery of unpaid dues.",
            "Title declaration and permanent injunction dispute over immovable urban property.",
        ],
        "Special Leave Petition": [
            "SLP challenging High Court judgment on substantial question of statutory interpretation.",
            "Petition seeking leave to appeal against interlocutory stay order in commercial litigation.",
        ],
        "Bail Application": [
            "Regular bail application citing prolonged undertrial custody and completion of investigation.",
            "Bail plea seeking release on personal bond with undertaking to cooperate with trial proceedings.",
        ],
        "Public Interest Litigation": [
            "PIL seeking judicial directions on municipal waste management and river pollution control.",
            "Public interest petition highlighting prison overcrowding and delayed legal-aid representation.",
        ],
        "Arbitration Petition": [
            "Petition under Section 34 challenging arbitral award on grounds of patent illegality.",
            "Application seeking interim protective measures pending constitution of arbitral tribunal.",
        ],
        "Commercial Appeal": [
            "Commercial appellate dispute over software licensing royalties and breach of SLA terms.",
            "Appeal against Commercial Court decree regarding infrastructure bank guarantee invocation.",
        ],
    }

    if os.path.exists(DB_PATH):
        try:
            os.remove(DB_PATH)
        except Exception:
            pass

    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        schema_sql = f.read()

    cursor.executescript(schema_sql)

    # 1. Insert Courts
    cursor.executemany("""
        INSERT INTO courts (name, jurisdiction, state, court_type, established_year)
        VALUES (?, ?, ?, ?, ?)
    """, COURTS)

    # 2. Insert Judges
    cursor.executemany("""
        INSERT INTO judges (name, designation, appointment_date, retirement_date, status, court_id)
        VALUES (?, ?, ?, ?, ?, ?)
    """, JUDGES_DATA)

    # 3. Generate 600 Cases
    case_ids = []
    parties = []
    start_date = datetime(2020, 1, 1)

    for i in range(1, 601):
        case_type = random.choice(CASE_TYPES)
        court_id = random.randint(1, len(COURTS))
        # Find judges belonging to this court, or fallback to any judge
        court_judges = [idx + 1 for idx, j in enumerate(JUDGES_DATA) if j[5] == court_id]
        judge_id = random.choice(court_judges) if court_judges else random.randint(1, len(JUDGES_DATA))

        filing_dt = start_date + timedelta(days=random.randint(0, 1800))
        reg_dt = filing_dt + timedelta(days=random.randint(2, 20))
        
        status = random.choices(
            STATUSES,
            weights=[35, 35, 12, 8, 10],  # higher weights for PENDING & DISPOSED
            k=1
        )[0]
        
        stage = "Judgment Pronouncement" if status == "DISPOSED" else random.choice(STAGES)
        nature = random.choice(MATTER_NATURES)
        year = filing_dt.year
        case_num = f"{case_type[:3].upper()}/{i:04d}/{year}"
        cnr_num = f"IN{court_id:02d}01{i:06d}{year}"

        petitioner_name = random.choice(CORPORATIONS if random.random() > 0.5 else INDIVIDUALS)
        petitioner_adv = random.choice(ADVOCATES)
        resp_pool = [c for c in CORPORATIONS if c != petitioner_name]
        respondent_name = random.choice(resp_pool if random.random() > 0.4 else INDIVIDUALS)
        resp_adv = random.choice([a for a in ADVOCATES if a != petitioner_adv])

        case_title = f"{petitioner_name} vs. {respondent_name}"
        case_summary = random.choice(CASE_SUMMARY_TEMPLATES.get(case_type, ["Judicial matter pending adjudication."]))
        priority = "URGENT" if case_type in ("Bail Application", "Public Interest Litigation") and status == "PENDING" else random.choices(["HIGH", "NORMAL"], weights=[30, 70], k=1)[0]

        cursor.execute("""
            INSERT INTO cases (case_number, cnr_number, case_title, case_summary, priority, court_id, judge_id, case_type, filing_date, registration_date, status, stage, matter_nature)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            case_num,
            cnr_num,
            case_title,
            case_summary,
            priority,
            court_id,
            judge_id,
            case_type,
            filing_dt.strftime("%Y-%m-%d"),
            reg_dt.strftime("%Y-%m-%d"),
            status,
            stage,
            nature
        ))
        case_ids.append((i, filing_dt, status, judge_id, case_type))
        parties.append((i, "PETITIONER", petitioner_name, petitioner_adv, "Delhi"))
        parties.append((i, "RESPONDENT", respondent_name, resp_adv, "Maharashtra"))

    # 4. Insert Parties (Petitioners & Respondents)
    cursor.executemany("""
        INSERT INTO parties (case_id, party_type, name, advocate_name, state)
        VALUES (?, ?, ?, ?, ?)
    """, parties)

    # 5. Insert Hearings (2 to 5 hearings per case)
    hearings = []
    purposes = ["Admission", "Final Hearing", "Bail Consideration", "Notice Return", "Arguments", "Interim Relief"]
    for c_id, f_dt, status, judge_id, c_type in case_ids:
        num_hearings = random.randint(1, 5)
        curr_dt = f_dt + timedelta(days=random.randint(15, 45))
        for h in range(num_hearings):
            hall = f"Court Hall {random.randint(1, 24)}"
            purpose = random.choice(purposes)
            is_last = (h == num_hearings - 1)
            next_dt = None if (status == "DISPOSED" and is_last) else (curr_dt + timedelta(days=random.randint(14, 60))).strftime("%Y-%m-%d")
            business = f"Arguments heard on {purpose.lower()}. Matter {'reserved for judgment' if status == 'RESERVED_FOR_JUDGMENT' and is_last else 'adjourned for further consideration'}."

            hearings.append((
                c_id,
                curr_dt.strftime("%Y-%m-%d"),
                hall,
                purpose,
                business,
                next_dt
            ))
            curr_dt = curr_dt + timedelta(days=random.randint(20, 60))

    cursor.executemany("""
        INSERT INTO hearings (case_id, hearing_date, court_hall, purpose_of_hearing, business_recorded, next_hearing_date)
        VALUES (?, ?, ?, ?, ?, ?)
    """, hearings)

    # 6. Insert Orders & Judgments (for Disposed cases + some Interim Orders)
    orders = []
    disposal_natures = ["DISMISSED", "ALLOWED", "QUASHED", "COMPROMISED", "DECREED", "PARTLY_ALLOWED"]
    for c_id, f_dt, status, judge_id, c_type in case_ids:
        if status == "DISPOSED":
            order_dt = f_dt + timedelta(days=random.randint(60, 400))
            disposal = random.choice(disposal_natures)
            relief = 1 if disposal in ["ALLOWED", "QUASHED", "DECREED"] else 0
            summary = f"Case adjudicated on merits. The petition was {disposal.lower()} with detailed directions issued to parties."
            orders.append((
                c_id,
                judge_id,
                order_dt.strftime("%Y-%m-%d"),
                "FINAL_JUDGMENT",
                disposal,
                summary,
                relief
            ))
        elif random.random() < 0.25:
            # Interim stay or bail order on pending case
            order_dt = f_dt + timedelta(days=random.randint(20, 100))
            order_type = "BAIL_ORDER" if "Bail" in c_type else "INTERIM_STAY"
            disposal = "ALLOWED" if random.random() > 0.4 else "DISMISSED"
            relief = 1 if disposal == "ALLOWED" else 0
            summary = f"Interim application considered. {order_type.replace('_', ' ').title()} was {disposal.lower()} until next hearing."
            orders.append((
                c_id,
                judge_id,
                order_dt.strftime("%Y-%m-%d"),
                order_type,
                disposal,
                summary,
                relief
            ))

    cursor.executemany("""
        INSERT INTO orders_judgments (case_id, judge_id, order_date, order_type, disposal_nature, verdict_summary, relief_granted)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, orders)

    # 7. Insert Acts & Sections
    case_acts = []
    for c_id, f_dt, status, judge_id, c_type in case_ids:
        # Assign 1 to 2 applicable acts
        num_acts = random.randint(1, 2)
        chosen_acts = random.sample(ACTS, num_acts)
        for act, sec, desc in chosen_acts:
            case_acts.append((c_id, act, sec, desc))

    cursor.executemany("""
        INSERT INTO acts_sections (case_id, act_name, section_number, description)
        VALUES (?, ?, ?, ?)
    """, case_acts)

    conn.commit()

    # Verify counts
    counts = {}
    for table in ["courts", "judges", "cases", "parties", "hearings", "orders_judgments", "acts_sections"]:
        cursor.execute(f"SELECT count(*) FROM {table}")
        counts[table] = cursor.fetchone()[0]

    conn.close()
    return counts


if __name__ == "__main__":
    print(f"Initializing and seeding database at {DB_PATH}...")
    counts = init_database()
    print("Database seeding completed successfully:")
    for tbl, cnt in counts.items():
        print(f" - {tbl:16}: {cnt} records")
