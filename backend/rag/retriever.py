"""
RAG Retriever for LegalNL2SQL
Extracts relevant schema DDL and legal glossary definitions for natural language queries.
Supports ablation testing: Schema-Only vs. Schema + Legal Glossary.
"""

import json
import os
import re
import time
from typing import Dict, List, Any, Optional

GLOSSARY_PATH = os.path.join(os.path.dirname(__file__), "legal_glossary.json")

# Database Schema Metadata
SCHEMA_METADATA = {
    "courts": {
        "description": "Information about courts across national, state, and district jurisdictions",
        "columns": {
            "court_id": "INTEGER PRIMARY KEY - unique court identifier",
            "name": "TEXT - full name of the court (e.g. 'Supreme Court of India', 'Delhi High Court')",
            "jurisdiction": "TEXT - 'National', 'State', 'District', or 'Tribunal'",
            "state": "TEXT - state or territory where the court is located",
            "court_type": "TEXT - 'Supreme Court', 'High Court', 'District Court', 'Tribunal'",
            "established_year": "INTEGER - year established"
        },
        "relations": ["judges.court_id -> courts.court_id", "cases.court_id -> courts.court_id"]
    },
    "judges": {
        "description": "Judicial officers presiding over courts and cases",
        "columns": {
            "judge_id": "INTEGER PRIMARY KEY - unique judge identifier",
            "court_id": "INTEGER NOT NULL - court where judge is appointed",
            "name": "TEXT - full name with title (e.g. 'Justice D. Y. Chandrachud')",
            "designation": "TEXT - 'Chief Justice', 'Senior Judge', 'Puisne Judge', 'District Magistrate'",
            "appointment_date": "DATE - format YYYY-MM-DD",
            "retirement_date": "DATE - format YYYY-MM-DD",
            "status": "TEXT - 'ACTIVE', 'RETIRED', 'ELEVATED'"
        },
        "relations": ["judges.court_id -> courts.court_id", "cases.judge_id -> judges.judge_id"]
    },
    "cases": {
        "description": "Core legal matters and petitions filed in the judicial system",
        "columns": {
            "case_id": "INTEGER PRIMARY KEY - unique internal case ID",
            "case_number": "TEXT UNIQUE - case docket number (e.g. 'WRI/0123/2023')",
            "cnr_number": "TEXT UNIQUE - 16-character unique CNR number",
            "case_title": "TEXT - petitioner vs. respondent case title",
            "case_summary": "TEXT - concise plain-English summary of the dispute or petition",
            "priority": "TEXT - 'URGENT', 'HIGH', or 'NORMAL'",
            "court_id": "INTEGER NOT NULL - court handling the case",
            "judge_id": "INTEGER - assigned presiding judge",
            "case_type": "TEXT - 'Writ Petition', 'Criminal Appeal', 'Civil Suit', 'Special Leave Petition', 'Bail Application', 'Public Interest Litigation'",
            "filing_date": "DATE - date filed (YYYY-MM-DD)",
            "registration_date": "DATE - date registered (YYYY-MM-DD)",
            "status": "TEXT - 'PENDING', 'DISPOSED', 'ADJOURNED', 'RESERVED_FOR_JUDGMENT', 'HEARING'",
            "stage": "TEXT - 'Initial Hearing', 'Evidence', 'Arguments', 'Judgment Pronouncement', 'Notice Issued'",
            "matter_nature": "TEXT - 'Civil', 'Criminal', 'Constitutional', 'Commercial', 'Taxation', 'Environmental'"
        },
        "relations": [
            "cases.court_id -> courts.court_id",
            "cases.judge_id -> judges.judge_id",
            "parties.case_id -> cases.case_id",
            "hearings.case_id -> cases.case_id",
            "orders_judgments.case_id -> cases.case_id",
            "acts_sections.case_id -> cases.case_id"
        ]
    },
    "parties": {
        "description": "Petitioners, appellants, respondents, defendants, and their advocates",
        "columns": {
            "party_id": "INTEGER PRIMARY KEY - unique party record ID",
            "case_id": "INTEGER NOT NULL - related case",
            "party_type": "TEXT - 'PETITIONER' (includes plaintiffs/appellants) or 'RESPONDENT' (defendants)",
            "name": "TEXT - party individual or corporate name",
            "advocate_name": "TEXT - representing counsel / senior advocate name",
            "state": "TEXT - state of party origin"
        },
        "relations": ["parties.case_id -> cases.case_id"]
    },
    "hearings": {
        "description": "Hearing proceedings, daily cause list listings, and court hall dates",
        "columns": {
            "hearing_id": "INTEGER PRIMARY KEY - unique hearing session ID",
            "case_id": "INTEGER NOT NULL - related case",
            "hearing_date": "DATE - scheduled hearing date (YYYY-MM-DD)",
            "court_hall": "TEXT - e.g. 'Court Hall 3'",
            "purpose_of_hearing": "TEXT - 'Admission', 'Final Hearing', 'Bail Consideration', 'Notice Return', 'Arguments'",
            "business_recorded": "TEXT - proceedings note / adjournment reason",
            "next_hearing_date": "DATE - next listing date if adjourned (YYYY-MM-DD)"
        },
        "relations": ["hearings.case_id -> cases.case_id"]
    },
    "orders_judgments": {
        "description": "Decisions, interim orders, stays, bails, and final disposal verdicts",
        "columns": {
            "order_id": "INTEGER PRIMARY KEY - unique order/judgment ID",
            "case_id": "INTEGER NOT NULL - related case",
            "judge_id": "INTEGER NOT NULL - judge who authored the order",
            "order_date": "DATE - date order was signed (YYYY-MM-DD)",
            "order_type": "TEXT - 'FINAL_JUDGMENT', 'INTERIM_STAY', 'BAIL_ORDER', 'DIRECTION'",
            "disposal_nature": "TEXT - 'DISMISSED', 'ALLOWED', 'QUASHED', 'COMPROMISED', 'DECREED', 'PARTLY_ALLOWED'",
            "verdict_summary": "TEXT - summary statement of the judicial order",
            "relief_granted": "INTEGER - 1 if petitioner prayer granted, 0 otherwise"
        },
        "relations": ["orders_judgments.case_id -> cases.case_id", "orders_judgments.judge_id -> judges.judge_id"]
    },
    "acts_sections": {
        "description": "Statutes, Acts of Parliament, Articles of the Constitution, and legal sections cited",
        "columns": {
            "act_id": "INTEGER PRIMARY KEY - unique citation ID",
            "case_id": "INTEGER NOT NULL - related case",
            "act_name": "TEXT - e.g. 'Constitution of India', 'Indian Penal Code', 'Code of Criminal Procedure'",
            "section_number": "TEXT - e.g. 'Article 226', 'Section 482', 'Section 302'",
            "description": "TEXT - description of the provision"
        },
        "relations": ["acts_sections.case_id -> cases.case_id"]
    }
}


class LegalRetriever:
    def __init__(self, glossary_file: str = GLOSSARY_PATH):
        self.glossary_data = self._load_glossary(glossary_file)

    def _load_glossary(self, path: str) -> List[Dict[str, Any]]:
        if os.path.exists(path):
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                return data.get("terms", [])
        return []

    def retrieve_schema(self, query: str) -> Dict[str, Any]:
        """
        Retrieves relevant tables and schema DDL based on query keywords and joins.
        """
        q_lower = query.lower()
        scored_tables = []

        # Keywords per table
        table_keywords = {
            "cases": ["case", "suit", "petition", "matter", "filing", "status", "stage", "cnr", "pending", "disposed", "writ", "bail", "appeal", "undertrial", "backlog", "delay"],
            "courts": ["court", "high court", "supreme court", "tribunal", "bench", "jurisdiction", "delhi", "bombay", "madras", "karnataka", "state", "district", "sessions"],
            "judges": ["judge", "justice", "bench", "coram", "presiding", "chief justice", "appointed", "retired", "magistrate"],
            "parties": ["party", "petitioner", "respondent", "advocate", "lawyer", "counsel", "appellant", "defendant", "plaintiff", "harish", "sibal", "salve", "client"],
            "hearings": ["hearing", "cause list", "court hall", "next date", "listed", "purpose", "business", "scheduled", "sine die", "adjourned"],
            "orders_judgments": ["order", "judgment", "verdict", "quash", "quashed", "stay", "bail", "relief", "dismissed", "decreed", "allowed", "interim"],
            "acts_sections": ["act", "section", "article", "ipc", "crpc", "cpc", "constitution", "482", "226", "32", "302", "439", "438", "436a", "statute"]
        }

        # Calculate keyword overlap score
        for table, keywords in table_keywords.items():
            score = 0
            for kw in keywords:
                if re.search(r'\b' + re.escape(kw) + r'\b', q_lower):
                    score += 2
                elif kw in q_lower:
                    score += 1
            scored_tables.append((table, score))

        # Always include 'cases' as central relational hub unless specific court/judge lookup
        scored_tables.sort(key=lambda x: x[1], reverse=True)
        
        # Select tables with score > 0 or top 3 tables
        selected = [tbl for tbl, sc in scored_tables if sc > 0]
        if not selected:
            selected = ["cases", "judges", "courts"]
        if "cases" not in selected and any(t in ["parties", "hearings", "orders_judgments", "acts_sections"] for t in selected):
            selected.append("cases")

        # Build schema DDL string
        schema_text = []
        for tbl in selected:
            info = SCHEMA_METADATA[tbl]
            cols = "\n    ".join([f"{col}: {desc}" for col, desc in info["columns"].items()])
            rels = ", ".join(info["relations"])
            schema_text.append(f"Table: {tbl}\n  Description: {info['description']}\n  Columns:\n    {cols}\n  Foreign Keys: {rels}")

        return {
            "selected_tables": selected,
            "schema_text": "\n\n".join(schema_text)
        }

    def retrieve_glossary(self, query: str) -> List[Dict[str, Any]]:
        """
        Retrieves matching legal glossary terms and their SQL mappings using
        hybrid token overlap and semantic keyword ranking.
        """
        q_lower = query.lower()
        scored_matches = []

        # Tokenize query words
        q_tokens = set(re.findall(r'\b\w+\b', q_lower))

        for item in self.glossary_data:
            term = item["term"].lower()
            synonyms = [s.lower() for s in item.get("synonyms", [])]
            score = 0

            # 1. Exact term phrase match (highest weight)
            if term in q_lower:
                score += 5

            # 2. Exact word boundary match for term
            if re.search(r'\b' + re.escape(term) + r'\b', q_lower):
                score += 3

            # 3. Synonym matches
            for syn in synonyms:
                if syn in q_lower:
                    score += 4
                elif any(tok in syn.split() for tok in q_tokens if len(tok) > 3):
                    score += 1

            # 4. Token overlap with term
            term_tokens = set(re.findall(r'\b\w+\b', term))
            overlap = q_tokens.intersection(term_tokens)
            if overlap:
                score += len(overlap) * 2

            if score > 0:
                scored_matches.append((item, score))

        # Sort by relevance score
        scored_matches.sort(key=lambda x: x[1], reverse=True)
        return [item for item, sc in scored_matches]

    def retrieve(self, query: str, use_glossary: bool = True) -> Dict[str, Any]:
        """
        Complete retrieval pipeline returning schema and optional legal glossary context.
        """
        start_time = time.perf_counter()

        schema_res = self.retrieve_schema(query)
        glossary_items = self.retrieve_glossary(query) if use_glossary else []

        # Format glossary prompt injection
        glossary_text = ""
        if glossary_items:
            glossary_lines = []
            for g in glossary_items:
                sql_hint = g["sql_mapping"].get("sql_snippet", "")
                glossary_lines.append(
                    f"- Concept '{g['term']}': {g['legal_definition']} -> SQL Mapping: `{sql_hint}`"
                )
            glossary_text = "Legal Glossary & Domain Knowledge:\n" + "\n".join(glossary_lines)

        elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

        return {
            "query": query,
            "use_glossary": use_glossary,
            "retrieval_time_ms": elapsed_ms,
            "selected_tables": schema_res["selected_tables"],
            "schema_context": schema_res["schema_text"],
            "glossary_matches": glossary_items,
            "glossary_context": glossary_text
        }


# Singleton instance
retriever = LegalRetriever()
