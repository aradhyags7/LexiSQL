"""Deterministic SQL rules retained as an offline reference."""

import re
from typing import Optional, Tuple

from backend.validation.sql_policy import QueryError, validate_sql


class SQLGenerator:
    def sanitize_and_validate_sql(self, raw_sql: str) -> Tuple[bool, str, Optional[str]]:
        try:
            return True, validate_sql(raw_sql).sql, None
        except QueryError as error:
            return False, "", error.message

    def generate_heuristic(self, query: str) -> str:
        sql = self._generate_heuristic_internal(query)

        # Dynamic user limit extraction (e.g. "top 5", "limit 3", "first 10", "show 5 cases", "5 disposed cases")
        q = query.lower().strip()
        limit_match = re.search(r'\b(?:top|first|limit|only|sample|show|fetch|get)\s+(\d+)\b|\b(\d+)\s+(?:[a-z_]+\s+){0,3}(?:cases|records|results|orders|hearings|courts|judges)\b', q)
        if limit_match:
            num = int(limit_match.group(1) or limit_match.group(2))
            if 1 <= num <= 200:
                if "LIMIT 50" in sql:
                    sql = sql.replace("LIMIT 50", f"LIMIT {num}")
                elif "LIMIT" not in sql and "COUNT(" not in sql:
                    sql = sql.strip() + f" LIMIT {num}"

        return sql

    def _generate_heuristic_internal(self, query: str) -> str:
        """Build SQL using the offline reference rules."""
        q = query.lower().strip()

        # Helper flags based on glossary grounding
        is_disposed = "disposed" in q or "closed" in q or "settled" in q or "resolved" in q
        is_pending = "pending" in q or "sub judice" in q or "ongoing" in q or "unresolved" in q
        is_quashed = "quash" in q or "quashed" in q or "annul" in q
        is_stay = "stay" in q or "injunction" in q or "interim relief" in q
        is_bail = "bail" in q
        is_adjourned = "adjourned" in q or "postponed" in q or "sine die" in q
        is_writ = "writ" in q or "wp" in q
        is_pil = "pil" in q or "public interest" in q
        is_crl_appeal = "criminal appeal" in q or "crl appeal" in q

        # Judge names extraction
        judge_match = None
        judge_names = [
            ("chandrachud", "Justice D. Y. Chandrachud"),
            ("nagarathna", "Justice B. V. Nagarathna"),
            ("bhat", "Justice S. Ravindra Bhat"),
            ("kaul", "Justice Sanjay Kishan Kaul"),
            ("kohli", "Justice Hima Kohli"),
            ("oka", "Justice Abhay S. Oka"),
            ("nath", "Justice Vikram Nath"),
            ("narasimha", "Justice P. S. Narasimha"),
            ("manmohan", "Justice Manmohan"),
            ("singh", "Justice Pratibha M. Singh"),
            ("patel", "Justice G. S. Patel"),
            ("shriram", "Justice K. R. Shriram")
        ]
        for key, full_name in judge_names:
            if key in q:
                judge_match = full_name
                break

        # Court names extraction
        court_match = None
        if "delhi high court" in q:
            court_match = "Delhi High Court"
        elif "bombay high court" in q:
            court_match = "Bombay High Court"
        elif "supreme court" in q:
            court_match = "Supreme Court of India"
        elif "karnataka high court" in q:
            court_match = "Karnataka High Court"
        elif "allahabad high court" in q:
            court_match = "Allahabad High Court"
        elif "green tribunal" in q or "ngt" in q:
            court_match = "National Green Tribunal"

        # Year / Date extraction
        year_match = re.search(r'\b(202[0-5])\b', q)
        year = year_match.group(1) if year_match else None

        # ── 1. Aggregations & Analytics ──
        if "count" in q or "how many" in q or "total number" in q or "distribution" in q or "average" in q:
            # Cases count per judge
            if "judge" in q and ("per" in q or "each" in q or "by" in q):
                return """SELECT j.name AS judge_name, j.designation, COUNT(c.case_id) AS total_cases
FROM judges j
LEFT JOIN cases c ON j.judge_id = c.judge_id
GROUP BY j.judge_id, j.name, j.designation
ORDER BY total_cases DESC"""

            # Cases count per court
            if "court" in q and ("per" in q or "each" in q or "by" in q):
                return """SELECT ct.name AS court_name, ct.court_type, COUNT(c.case_id) AS total_cases
FROM courts ct
LEFT JOIN cases c ON ct.court_id = c.court_id
GROUP BY ct.court_id, ct.name, ct.court_type
ORDER BY total_cases DESC"""

            # Status breakdown
            if "status" in q:
                return """SELECT status, COUNT(*) AS count 
FROM cases 
GROUP BY status 
ORDER BY count DESC"""

            # Case type breakdown
            if "type" in q:
                return """SELECT case_type, COUNT(*) AS count 
FROM cases 
GROUP BY case_type 
ORDER BY count DESC"""

            # General count of disposed cases
            if is_disposed:
                return "SELECT COUNT(*) AS disposed_cases_count FROM cases WHERE status = 'DISPOSED'"

            # General count of pending cases
            if is_pending:
                return "SELECT COUNT(*) AS pending_cases_count FROM cases WHERE status = 'PENDING'"

        # ── 2. Quashed / Orders Queries ──
        if is_quashed:
            return """SELECT c.case_number, c.case_type, j.name AS judge_name, o.order_date, o.verdict_summary
FROM cases c
JOIN orders_judgments o ON c.case_id = o.case_id
JOIN judges j ON o.judge_id = j.judge_id
WHERE o.disposal_nature = 'QUASHED'
ORDER BY o.order_date DESC
LIMIT 50"""

        # ── 3. Stay / Interim Relief Queries ──
        if is_stay:
            return """SELECT c.case_number, c.case_type, o.order_date, o.verdict_summary, j.name AS judge_name
FROM orders_judgments o
JOIN cases c ON o.case_id = c.case_id
JOIN judges j ON o.judge_id = j.judge_id
WHERE o.order_type = 'INTERIM_STAY' AND o.relief_granted = 1
ORDER BY o.order_date DESC
LIMIT 50"""

        # ── 4. Bail Queries & Undertrial Rights ──
        if "undertrial" in q or "detention" in q or "custody" in q:
            return """SELECT c.case_number, c.case_type, c.filing_date, c.status, ct.name AS court_name, j.name AS judge_name
FROM cases c
JOIN courts ct ON c.court_id = ct.court_id
LEFT JOIN judges j ON c.judge_id = j.judge_id
WHERE c.case_type = 'Bail Application' AND c.status = 'PENDING'
ORDER BY c.filing_date ASC
LIMIT 50"""

        if "436a" in q or "crpc 436a" in q or "statutory release" in q:
            return """SELECT c.case_number, c.case_type, a.section_number, a.description, c.status, c.filing_date
FROM acts_sections a
JOIN cases c ON a.case_id = c.case_id
WHERE a.section_number LIKE '%436A%' OR a.description LIKE '%undertrial%'
ORDER BY c.filing_date ASC
LIMIT 50"""

        if "439" in q or "regular bail" in q:
            return """SELECT c.case_number, c.case_type, a.act_name, a.section_number, c.status, c.filing_date
FROM acts_sections a
JOIN cases c ON a.case_id = c.case_id
WHERE a.section_number LIKE '%439%'
ORDER BY c.filing_date DESC
LIMIT 50"""

        if is_bail:
            return """SELECT c.case_number, c.filing_date, c.status, j.name AS presiding_judge
FROM cases c
JOIN judges j ON c.judge_id = j.judge_id
WHERE c.case_type = 'Bail Application'
ORDER BY c.filing_date DESC
LIMIT 50"""

        # ── 5. Specific Judge Queries ──
        if judge_match:
            status_clause = ""
            if is_disposed:
                status_clause = " AND c.status = 'DISPOSED'"
            elif is_pending:
                status_clause = " AND c.status = 'PENDING'"

            year_clause = f" AND strftime('%Y', c.filing_date) = '{year}'" if year else ""

            return f"""SELECT c.case_number, c.case_type, c.filing_date, c.status, c.stage, ct.name AS court_name
FROM cases c
JOIN judges j ON c.judge_id = j.judge_id
JOIN courts ct ON c.court_id = ct.court_id
WHERE j.name = '{judge_match}'{status_clause}{year_clause}
ORDER BY c.filing_date DESC
LIMIT 50"""

        # ── 6. Specific Court Queries ──
        if court_match:
            type_clause = ""
            if is_writ:
                type_clause = " AND c.case_type = 'Writ Petition'"
            elif is_crl_appeal:
                type_clause = " AND c.case_type = 'Criminal Appeal'"

            status_clause = ""
            if is_disposed:
                status_clause = " AND c.status = 'DISPOSED'"
            elif is_pending:
                status_clause = " AND c.status = 'PENDING'"

            return f"""SELECT c.case_number, c.case_type, c.filing_date, c.status, j.name AS judge_name
FROM cases c
JOIN courts ct ON c.court_id = ct.court_id
LEFT JOIN judges j ON c.judge_id = j.judge_id
WHERE ct.name = '{court_match}'{type_clause}{status_clause}
ORDER BY c.filing_date DESC
LIMIT 50"""

        # ── 7. Advocates & Parties Queries ──
        for adv in ["harish salve", "kapil sibal", "mukul rohatgi", "indira jaising", "abhishek manu singhvi"]:
            if adv in q:
                adv_capitalized = " ".join(w.capitalize() for w in adv.split())
                return f"""SELECT c.case_number, c.case_type, p.party_type, p.name AS client_name, p.advocate_name, c.status
FROM parties p
JOIN cases c ON p.case_id = c.case_id
WHERE p.advocate_name LIKE '%{adv_capitalized}%'
ORDER BY c.filing_date DESC
LIMIT 50"""

        # ── 8. Hearing & Schedule Queries ──
        if "sine die" in q or "postponed indefinitely" in q:
            return """SELECT h.hearing_date, h.court_hall, h.purpose_of_hearing, h.business_recorded, c.case_number, c.case_type
FROM hearings h
JOIN cases c ON h.case_id = c.case_id
WHERE h.business_recorded LIKE '%sine die%' OR h.business_recorded LIKE '%adjourned%'
ORDER BY h.hearing_date DESC
LIMIT 50"""

        if "adjourned" in q or "adjournment" in q:
            return """SELECT h.hearing_date, h.court_hall, h.purpose_of_hearing, h.business_recorded, c.case_number, c.case_type
FROM hearings h
JOIN cases c ON h.case_id = c.case_id
WHERE h.business_recorded LIKE '%adjourned%'
ORDER BY h.hearing_date DESC
LIMIT 50"""

        if "hearing" in q or "cause list" in q or "court hall" in q:
            return """SELECT h.hearing_date, h.court_hall, h.purpose_of_hearing, c.case_number, c.case_type, j.name AS judge_name
FROM hearings h
JOIN cases c ON h.case_id = c.case_id
LEFT JOIN judges j ON c.judge_id = j.judge_id
ORDER BY h.hearing_date DESC
LIMIT 50"""

        # ── 9. Backlog & Delay / Longest Pending Matters ──
        if "backlog" in q or "delay" in q or "oldest" in q or "longest pending" in q:
            return """SELECT c.case_number, c.case_type, c.filing_date, c.stage, ct.name AS court_name, j.name AS judge_name
FROM cases c
JOIN courts ct ON c.court_id = ct.court_id
LEFT JOIN judges j ON c.judge_id = j.judge_id
WHERE c.status = 'PENDING'
ORDER BY c.filing_date ASC
LIMIT 50"""

        # ── 10. District Court vs High Court Pendency Queries ──
        if "district court" in q:
            if "count" in q or "how many" in q or "pending" in q:
                return """SELECT ct.name AS court_name, ct.state, COUNT(c.case_id) AS pending_cases
FROM courts ct
JOIN cases c ON ct.court_id = c.court_id
WHERE ct.court_type = 'District Court' AND c.status = 'PENDING'
GROUP BY ct.court_id, ct.name, ct.state
ORDER BY pending_cases DESC"""
            else:
                return """SELECT c.case_number, c.case_type, c.filing_date, c.status, ct.name AS court_name
FROM cases c
JOIN courts ct ON c.court_id = ct.court_id
WHERE ct.court_type = 'District Court'
ORDER BY c.filing_date DESC
LIMIT 50"""

        # ── 11. Date Range / Year Queries ──
        if year:
            status_clause = ""
            if is_disposed:
                status_clause = " AND status = 'DISPOSED'"
            elif is_pending:
                status_clause = " AND status = 'PENDING'"

            return f"""SELECT case_number, case_type, filing_date, status, stage, matter_nature
FROM cases
WHERE strftime('%Y', filing_date) = '{year}'{status_clause}
ORDER BY filing_date DESC
LIMIT 50"""

        # ── 10. Default General Case Search ──
        if is_disposed:
            return "SELECT case_number, case_type, filing_date, status, stage FROM cases WHERE status = 'DISPOSED' ORDER BY filing_date DESC LIMIT 50"

        if is_pending:
            return "SELECT case_number, case_type, filing_date, status, stage FROM cases WHERE status = 'PENDING' ORDER BY filing_date DESC LIMIT 50"

        # Fallback default
        return """SELECT c.case_number, c.case_type, c.filing_date, c.status, ct.name AS court_name, j.name AS judge_name
FROM cases c
JOIN courts ct ON c.court_id = ct.court_id
LEFT JOIN judges j ON c.judge_id = j.judge_id
ORDER BY c.filing_date DESC
LIMIT 50"""


generator = SQLGenerator()
