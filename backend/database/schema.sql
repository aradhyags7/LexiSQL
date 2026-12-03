-- LegalNL2SQL Relational Database Schema
-- Standardized for SQLite (with compatibility for PostgreSQL / MySQL)

PRAGMA foreign_keys = ON;

-- 1. Courts Table
CREATE TABLE IF NOT EXISTS courts (
    court_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    jurisdiction TEXT NOT NULL, -- e.g. 'National', 'State', 'District'
    state TEXT NOT NULL,
    court_type TEXT NOT NULL, -- 'Supreme Court', 'High Court', 'District Court', 'Tribunal'
    established_year INTEGER
);

-- 2. Judges Table
CREATE TABLE IF NOT EXISTS judges (
    judge_id INTEGER PRIMARY KEY AUTOINCREMENT,
    court_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    designation TEXT NOT NULL, -- 'Chief Justice', 'Senior Judge', 'Puisne Judge', 'District Magistrate'
    appointment_date DATE NOT NULL,
    retirement_date DATE,
    status TEXT NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'RETIRED', 'ELEVATED'
    FOREIGN KEY (court_id) REFERENCES courts(court_id) ON DELETE CASCADE
);

-- 3. Cases Table
CREATE TABLE IF NOT EXISTS cases (
    case_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_number TEXT NOT NULL UNIQUE,
    cnr_number TEXT NOT NULL UNIQUE,
    case_title TEXT NOT NULL,
    case_summary TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'NORMAL', -- 'URGENT', 'HIGH', 'NORMAL'
    court_id INTEGER NOT NULL,
    judge_id INTEGER,
    case_type TEXT NOT NULL, -- 'Writ Petition', 'Criminal Appeal', 'Civil Suit', 'Special Leave Petition', 'Bail Application', 'Public Interest Litigation'
    filing_date DATE NOT NULL,
    registration_date DATE NOT NULL,
    status TEXT NOT NULL, -- 'PENDING', 'DISPOSED', 'ADJOURNED', 'RESERVED_FOR_JUDGMENT', 'HEARING'
    stage TEXT NOT NULL, -- 'Initial Hearing', 'Evidence', 'Arguments', 'Judgment Pronouncement', 'Notice Issued'
    matter_nature TEXT NOT NULL, -- 'Civil', 'Criminal', 'Constitutional', 'Commercial', 'Taxation'
    FOREIGN KEY (court_id) REFERENCES courts(court_id) ON DELETE RESTRICT,
    FOREIGN KEY (judge_id) REFERENCES judges(judge_id) ON DELETE SET NULL
);

-- 4. Parties Table (Petitioners and Respondents)
CREATE TABLE IF NOT EXISTS parties (
    party_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER NOT NULL,
    party_type TEXT NOT NULL, -- 'PETITIONER', 'RESPONDENT'
    name TEXT NOT NULL,
    advocate_name TEXT NOT NULL,
    state TEXT,
    FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE CASCADE
);

-- 5. Hearings Table
CREATE TABLE IF NOT EXISTS hearings (
    hearing_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER NOT NULL,
    hearing_date DATE NOT NULL,
    court_hall TEXT NOT NULL,
    purpose_of_hearing TEXT NOT NULL, -- 'Admission', 'Final Hearing', 'Bail Consideration', 'Notice Return', 'Framing of Issues'
    business_recorded TEXT,
    next_hearing_date DATE,
    FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE CASCADE
);

-- 6. Orders and Judgments Table
CREATE TABLE IF NOT EXISTS orders_judgments (
    order_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER NOT NULL,
    judge_id INTEGER NOT NULL,
    order_date DATE NOT NULL,
    order_type TEXT NOT NULL, -- 'FINAL_JUDGMENT', 'INTERIM_STAY', 'BAIL_ORDER', 'DIRECTION', 'PROCEDURAL'
    disposal_nature TEXT, -- 'DISMISSED', 'ALLOWED', 'QUASHED', 'COMPROMISED', 'DECREED', 'PARTLY_ALLOWED', 'TRANSFERRED'
    verdict_summary TEXT NOT NULL,
    relief_granted INTEGER NOT NULL DEFAULT 0, -- 1 if relief granted, 0 otherwise
    FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE CASCADE,
    FOREIGN KEY (judge_id) REFERENCES judges(judge_id) ON DELETE RESTRICT
);

-- 7. Acts and Sections Table
CREATE TABLE IF NOT EXISTS acts_sections (
    act_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER NOT NULL,
    act_name TEXT NOT NULL, -- 'Indian Penal Code', 'Code of Civil Procedure', 'Constitution of India', etc.
    section_number TEXT NOT NULL, -- 'Section 482', 'Article 226', 'Section 302', etc.
    description TEXT,
    FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE CASCADE
);

-- Strategic Indexes for Performance & Query Plan Analysis
CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
CREATE INDEX IF NOT EXISTS idx_cases_filing_date ON cases(filing_date);
CREATE INDEX IF NOT EXISTS idx_cases_court_judge ON cases(court_id, judge_id);
CREATE INDEX IF NOT EXISTS idx_cases_case_type ON cases(case_type);
CREATE INDEX IF NOT EXISTS idx_hearings_date ON hearings(hearing_date);
CREATE INDEX IF NOT EXISTS idx_hearings_case ON hearings(case_id);
CREATE INDEX IF NOT EXISTS idx_parties_case ON parties(case_id);
CREATE INDEX IF NOT EXISTS idx_parties_type ON parties(party_type);
CREATE INDEX IF NOT EXISTS idx_orders_case ON orders_judgments(case_id);
CREATE INDEX IF NOT EXISTS idx_orders_date ON orders_judgments(order_date);
CREATE INDEX IF NOT EXISTS idx_orders_disposal ON orders_judgments(disposal_nature);
CREATE INDEX IF NOT EXISTS idx_acts_case ON acts_sections(case_id);

-- ── View Level (Three-Schema Architecture / Data Abstraction) ──
CREATE VIEW IF NOT EXISTS v_undertrial_bail_pendency AS
SELECT c.case_number, c.case_type, c.filing_date, c.status, ct.name AS court_name, j.name AS judge_name
FROM cases c
JOIN courts ct ON c.court_id = ct.court_id
LEFT JOIN judges j ON c.judge_id = j.judge_id
WHERE c.case_type = 'Bail Application' AND c.status = 'PENDING';

CREATE VIEW IF NOT EXISTS v_court_backlog_summary AS
SELECT ct.court_id, ct.name AS court_name, ct.court_type,
       COUNT(c.case_id) AS total_cases,
       SUM(CASE WHEN c.status = 'PENDING' THEN 1 ELSE 0 END) AS pending_cases,
       SUM(CASE WHEN c.status = 'DISPOSED' THEN 1 ELSE 0 END) AS disposed_cases
FROM courts ct
LEFT JOIN cases c ON ct.court_id = c.court_id
GROUP BY ct.court_id, ct.name, ct.court_type;

-- ── Audit Log & Trigger (Advanced SQL / PL-SQL Equivalent) ──
CREATE TABLE IF NOT EXISTS order_audit_log (
    audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER NOT NULL,
    order_id INTEGER NOT NULL,
    action_taken TEXT NOT NULL,
    logged_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER IF NOT EXISTS trg_after_order_insert
AFTER INSERT ON orders_judgments
BEGIN
    UPDATE cases
    SET status = CASE
        WHEN NEW.order_type IN ('FINAL_JUDGMENT', 'BAIL_ORDER') THEN 'DISPOSED'
        WHEN NEW.order_type = 'ADJOURNMENT' THEN 'ADJOURNED'
        ELSE status
    END
    WHERE case_id = NEW.case_id;

    INSERT INTO order_audit_log (case_id, order_id, action_taken)
    VALUES (NEW.case_id, NEW.order_id, 'TRIGGER: Auto-synced case status for ' || NEW.order_type);
END;
