-- LegalNL2SQL Relational Database Schema for PostgreSQL

-- 1. Courts Table
CREATE TABLE IF NOT EXISTS courts (
    court_id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    jurisdiction VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    court_type VARCHAR(100) NOT NULL,
    established_year INTEGER
);

-- 2. Judges Table
CREATE TABLE IF NOT EXISTS judges (
    judge_id SERIAL PRIMARY KEY,
    court_id INTEGER NOT NULL,
    name VARCHAR(255) NOT NULL,
    designation VARCHAR(100) NOT NULL,
    appointment_date DATE NOT NULL,
    retirement_date DATE,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    FOREIGN KEY (court_id) REFERENCES courts(court_id) ON DELETE CASCADE
);

-- 3. Cases Table
CREATE TABLE IF NOT EXISTS cases (
    case_id SERIAL PRIMARY KEY,
    case_number VARCHAR(100) NOT NULL UNIQUE,
    cnr_number VARCHAR(100) NOT NULL UNIQUE,
    court_id INTEGER NOT NULL,
    judge_id INTEGER,
    case_type VARCHAR(100) NOT NULL,
    filing_date DATE NOT NULL,
    registration_date DATE NOT NULL,
    status VARCHAR(50) NOT NULL,
    stage VARCHAR(100) NOT NULL,
    matter_nature VARCHAR(100) NOT NULL,
    FOREIGN KEY (court_id) REFERENCES courts(court_id) ON DELETE RESTRICT,
    FOREIGN KEY (judge_id) REFERENCES judges(judge_id) ON DELETE SET NULL
);

-- 4. Parties Table
CREATE TABLE IF NOT EXISTS parties (
    party_id SERIAL PRIMARY KEY,
    case_id INTEGER NOT NULL,
    party_type VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    advocate_name VARCHAR(255) NOT NULL,
    state VARCHAR(100),
    FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE CASCADE
);

-- 5. Hearings Table
CREATE TABLE IF NOT EXISTS hearings (
    hearing_id SERIAL PRIMARY KEY,
    case_id INTEGER NOT NULL,
    hearing_date DATE NOT NULL,
    court_hall VARCHAR(100) NOT NULL,
    purpose_of_hearing VARCHAR(255) NOT NULL,
    business_recorded TEXT,
    next_hearing_date DATE,
    FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE CASCADE
);

-- 6. Orders and Judgments Table
CREATE TABLE IF NOT EXISTS orders_judgments (
    order_id SERIAL PRIMARY KEY,
    case_id INTEGER NOT NULL,
    judge_id INTEGER NOT NULL,
    order_date DATE NOT NULL,
    order_type VARCHAR(100) NOT NULL,
    disposal_nature VARCHAR(100),
    verdict_summary TEXT NOT NULL,
    relief_granted INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE CASCADE,
    FOREIGN KEY (judge_id) REFERENCES judges(judge_id) ON DELETE RESTRICT
);

-- 7. Acts and Sections Table
CREATE TABLE IF NOT EXISTS acts_sections (
    act_id SERIAL PRIMARY KEY,
    case_id INTEGER NOT NULL,
    act_name VARCHAR(255) NOT NULL,
    section_number VARCHAR(100) NOT NULL,
    description TEXT,
    FOREIGN KEY (case_id) REFERENCES cases(case_id) ON DELETE CASCADE
);

-- Strategic Indexes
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
