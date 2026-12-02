"""
RAG Retriever for LegalNL2SQL
Extracts relevant schema DDL and legal glossary definitions for natural language queries.
Provides distinct full-schema, retrieved-schema, lexical and hybrid conditions.
"""

import json
import os
import re
import time
from pathlib import Path

from backend.knowledge.schema_graph import schema_graph
from backend.rag.ranking import BM25, dense_scores, fuzzy_hits, phrase_hits, reciprocal_ranks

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


TABLE_TERMS = {
    "courts": "court courts tribunal jurisdiction state Maharashtra Delhi district high supreme venue",
    "judges": "judge judges justice presiding officer bench author magistrate",
    "cases": "case cases petition petitions matter matters dockets docket lodged filed unresolved backlog litigation pending",
    "parties": "advocates advocate petitioner respondent party counsel lawyer representatives",
    "hearings": "hearing hearings calendar scheduled listing cause list postponed next date adjournment",
    "orders_judgments": "order orders judgement judgments verdict disposals relief granted denied dismissed quashed bail stay",
    "acts_sections": "citation citations statute statutes article section provision crpc bnss ipc bns",
}

CONTEXT_NOTES = {
    "dismissed": "A dismissal of an interim application differs from dismissal of the entire case.",
    "disposed": "Disposal is a case status. A dismissal is one possible outcome, alongside several others.",
    "pending": "PENDING is one stored status. An open-case population might also include hearings or reserved matters.",
    "bail granted": "A bail application or a reference to a bail provision does not establish that relief was granted.",
    "undertrial": "A pending bail application does not establish that a person is in custody. Custody is not stored.",
    "adjourned sine die": "A missing next date is not by itself evidence of an indefinite adjournment.",
}


class LegalRetriever:
    def __init__(self, glossary_file: str = GLOSSARY_PATH):
        glossary = json.loads(Path(glossary_file).read_text(encoding="utf-8"))
        self.version = glossary["glossary_version"]
        self.glossary_data = glossary["terms"]
        self.tables = tuple(SCHEMA_METADATA)
        self.concept_docs = tuple(" ".join([item["term"], *item["synonyms"], item["legal_definition"]])
                                  for item in self.glossary_data)
        self.lexical = BM25(self.concept_docs)
        self.schema_index = BM25(
            f"{TABLE_TERMS[table]} {SCHEMA_METADATA[table]['description']}" for table in self.tables
        )

    def retrieve_glossary(self, query: str, mode: str = "hybrid", *, jurisdiction: str = "IN") -> tuple[list[dict], str]:
        exact = {}
        fuzzy = {}
        matched = {}
        lexical = self.lexical.scores(query)
        for index, item in enumerate(self.glossary_data):
            phrases = [item["term"], *item["synonyms"]]
            matched[index] = phrase_hits(query, phrases)
            if matched[index]:
                exact[index] = 3 if item["term"] in matched[index] else 2
            elif mode == "hybrid":
                approximations = fuzzy_hits(query, phrases)
                if approximations:
                    matched[index] = approximations
                    fuzzy[index] = len(approximations)
        dense, embedding_state = dense_scores(query, self.concept_docs) if mode == "hybrid" else ({}, "disabled")
        scores = reciprocal_ranks(exact, lexical, fuzzy, dense)
        results = []
        for index in sorted(scores, key=lambda i: (i not in exact, -scores[i], i)):
            item = self.glossary_data[index]
            if item.get("jurisdiction", "IN") != jurisdiction:
                continue
            if index not in exact and index not in fuzzy and lexical.get(index, 0) < 1.5 and dense.get(index, 0) < 0.5:
                continue
            scope_note = CONTEXT_NOTES.get(item["term"])
            results.append({
                **item,
                "matched_phrases": matched[index],
                "score": round(scores[index], 5),
                "evidence": {"exact": exact.get(index), "bm25": round(lexical.get(index, 0), 4),
                             "fuzzy": fuzzy.get(index), "dense_cosine": dense.get(index)},
                "provenance": {"source": "backend/rag/legal_glossary.json", "version": self.version,
                               "jurisdiction": jurisdiction, "scope_note": scope_note},
            })
            if len(results) >= 5:
                break
        return results, embedding_state

    def retrieve(self, query: str, use_glossary: bool = True, *, mode: str | None = None) -> dict:
        start = time.perf_counter()
        mode = mode or ("hybrid" if use_glossary else "schema")
        graph = schema_graph()
        ranked_tables = self.schema_index.scores(query)
        selected = list(self.tables) if mode == "full" else [
            self.tables[index] for index in sorted(ranked_tables, key=lambda i: (-ranked_tables[i], i))[:4]
        ]
        if not selected:
            selected = ["cases"]
        matches, embedding_state = (self.retrieve_glossary(query, mode) if mode in {"lexical", "hybrid"}
                                    else ([], "disabled"))
        matched_tables = [item["sql_mapping"]["table"] for item in matches if item["evidence"]["exact"]
                          and item["sql_mapping"]["table"] in graph.columns]
        selected = list(dict.fromkeys([*selected, *matched_tables]))
        if any(table in {"parties", "hearings", "orders_judgments", "acts_sections"} for table in selected):
            selected = list(dict.fromkeys([*selected, "cases"]))
        paths = []
        anchor = "cases" if "cases" in selected else selected[0]
        for target in tuple(selected):
            if target == anchor:
                continue
            candidates = graph.paths(anchor, target)[:3]
            paths.append({"from": anchor, "to": target, "paths": [[edge.key for edge in path] for path in candidates]})
            if candidates:
                for edge in candidates[0]:
                    for table in (edge.source, edge.target):
                        if table not in selected:
                            selected.append(table)
        descriptions = []
        edges = [edge.key for edge in graph.relationships if {edge.source, edge.target} <= set(selected)]
        for table in selected:
            meta = SCHEMA_METADATA[table]
            columns = ", ".join(f"{column}: {meta['columns'].get(column, kind)}"
                                for column, kind in graph.columns[table].items())
            descriptions.append(f"{table} ({columns})")
        schema_context = "\n".join([*descriptions, "Foreign keys: " + "; ".join(edges)])
        glossary_context = "\n".join(
            f"{item['term']}: {item['legal_definition']} Dataset mapping: {item['sql_mapping'].get('sql_snippet', '')}. "
            f"{item['provenance']['scope_note'] or ''}" for item in matches
        )
        return {
            "query": query, "use_glossary": mode in {"lexical", "hybrid"}, "mode": mode,
            "selected_tables": selected, "schema_context": schema_context, "glossary_context": glossary_context,
            "glossary_matches": matches, "join_paths": paths, "relationships": edges,
            "schema_scores": {self.tables[i]: round(score, 4) for i, score in ranked_tables.items()},
            "embedding_status": embedding_state, "retrieval_time_ms": round((time.perf_counter() - start) * 1000, 3),
        }


retriever = LegalRetriever()
