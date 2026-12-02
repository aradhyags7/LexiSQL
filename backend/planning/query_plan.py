"""Typed, parameterized plans for the supported relational subset."""

import re
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from backend.knowledge.schema_graph import schema_graph
from backend.validation.sql_policy import QueryError


Column = Annotated[str, Field(pattern=r"^[a-z_]+\.[a-z_]+$")]
Scalar = str | int | float | None
ENUMS = {
    "cases.status": frozenset({"PENDING", "DISPOSED", "ADJOURNED", "RESERVED_FOR_JUDGMENT", "HEARING"}),
    "cases.case_type": frozenset({"Writ Petition", "Criminal Appeal", "Civil Suit", "Special Leave Petition",
                                 "Bail Application", "Public Interest Litigation", "Arbitration Petition",
                                 "Company Petition", "Tax Appeal", "Environmental Application"}),
    "orders_judgments.order_type": frozenset({"FINAL_JUDGMENT", "INTERIM_STAY", "BAIL_ORDER", "DIRECTION", "PROCEDURAL"}),
    "orders_judgments.disposal_nature": frozenset({"DISMISSED", "ALLOWED", "QUASHED", "COMPROMISED", "DECREED",
                                                "PARTLY_ALLOWED", "TRANSFERRED"}),
    "orders_judgments.relief_granted": frozenset({0, 1}),
}


class PlanModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_max_length=500)


class Predicate(PlanModel):
    field: Column
    operator: Literal["=", "!=", "<", "<=", ">", ">=", "LIKE", "IS NULL", "IS NOT NULL"]
    value: Scalar = None


class Aggregation(PlanModel):
    function: Literal["COUNT", "SUM", "AVG", "MIN", "MAX"]
    field: Column
    distinct: bool = False


class Sort(PlanModel):
    field: Column | Literal["aggregate_value"]
    direction: Literal["ASC", "DESC"] = "ASC"


class QueryPlan(PlanModel):
    intent: Literal["list", "count", "aggregate_ranking"]
    source: str
    attributes: list[Column] = Field(default_factory=list, max_length=12)
    distinct: bool = False
    filters: list[Predicate] = Field(default_factory=list, max_length=20)
    aggregation: Aggregation | None = None
    group_by: list[Column] = Field(default_factory=list, max_length=5)
    sort: list[Sort] = Field(default_factory=list, max_length=5)
    join_relationships: list[str] = Field(default_factory=list, max_length=8)
    limit: int | None = Field(default=None, ge=1, le=500)
    glossary_concepts: list[str] = Field(default_factory=list, max_length=16)
    evidence: list[str] = Field(default_factory=list, max_length=20)
    ambiguities: list[str] = Field(default_factory=list, max_length=10)


def compile_plan(plan: QueryPlan) -> tuple[str, list[Scalar], list[str]]:
    graph = schema_graph()
    if plan.source not in graph.columns or plan.ambiguities:
        raise QueryError("invalid_plan", "The plan must resolve its source and any ambiguities before execution.")
    fields = plan.attributes + plan.group_by + [item.field for item in plan.filters]
    fields += [sort.field for sort in plan.sort if sort.field != "aggregate_value"]
    if plan.aggregation:
        fields.append(plan.aggregation.field)
    for field in fields:
        table, column = field.split(".")
        if column not in graph.columns.get(table, {}):
            raise QueryError("invalid_column", f"The plan references unknown field '{field}'.")
    if not plan.attributes and not plan.aggregation:
        raise QueryError("invalid_plan", "Select at least one attribute or aggregation.")
    if plan.aggregation and set(plan.attributes) - set(plan.group_by):
        raise QueryError("invalid_plan", "Group each selected non-aggregate attribute.")
    if not plan.aggregation and (plan.group_by or any(sort.field == "aggregate_value" for sort in plan.sort)):
        raise QueryError("invalid_plan", "Grouping and aggregate sorting require an aggregation.")
    if set(plan.join_relationships) - {edge.key for edge in graph.relationships}:
        raise QueryError("invalid_join", "The plan references an unknown foreign key.")

    joined = {plan.source}
    joins = []
    relationships = []
    table_order = list(dict.fromkeys(field.split(".")[0] for field in fields))
    preferred = set(plan.join_relationships)
    for table in table_order:
        if table in joined:
            continue
        candidates = [path for start in sorted(joined) for path in graph.paths(start, table, preferred)]
        if not candidates:
            raise QueryError("invalid_join", f"No foreign-key path to '{table}'.")
        path = min(candidates, key=lambda candidate: (-sum(edge.key in preferred for edge in candidate), len(candidate)))
        for edge in path:
            other = edge.target if edge.source in joined else edge.source
            if other not in joined:
                joins.append(f"JOIN {other} ON {edge.source}.{edge.source_column} = {edge.target}.{edge.target_column}")
                relationships.append(edge.key)
                joined.add(other)

    params = []
    conditions = []
    for predicate in plan.filters:
        field, operator, value = predicate.field, predicate.operator, predicate.value
        if operator in {"IS NULL", "IS NOT NULL"}:
            if value is not None:
                raise QueryError("invalid_plan", "NULL tests do not accept a value.")
            conditions.append(f"{field} {operator}")
            continue
        if value is None:
            raise QueryError("invalid_plan", "Use a NULL test for a missing value.")
        if field in ENUMS and value not in ENUMS[field]:
            raise QueryError("invalid_enum", f"'{value}' is not a permitted value for '{field}'.")
        if field.endswith("_date"):
            try:
                if date.fromisoformat(str(value)).isoformat() != value:
                    raise ValueError
            except ValueError as error:
                raise QueryError("invalid_date", "Date filters require YYYY-MM-DD.") from error
        conditions.append(f"{field} {operator} ?")
        params.append(value)

    projection = [f"{field} AS {field.split('.')[0].removesuffix('s')}_name" if field.endswith(".name") else field
                  for field in plan.attributes]
    if plan.aggregation:
        aggregation = plan.aggregation
        distinct = "DISTINCT " if aggregation.distinct else ""
        projection.append(f"{aggregation.function}({distinct}{aggregation.field}) AS aggregate_value")
    distinct = "DISTINCT " if plan.distinct else ""
    clauses = [f"SELECT {distinct}{', '.join(projection)} FROM {plan.source}", *joins]
    if conditions:
        clauses.append("WHERE " + " AND ".join(conditions))
    if plan.group_by:
        clauses.append("GROUP BY " + ", ".join(plan.group_by))
    if plan.sort:
        clauses.append("ORDER BY " + ", ".join(f"{sort.field} {sort.direction}" for sort in plan.sort))
    if plan.limit is not None:
        clauses.append("LIMIT ?")
        params.append(plan.limit)
    return "\n".join(clauses), params, relationships


CASE_FIELDS = ["cases.case_number", "cases.case_type", "cases.filing_date", "cases.status"]


def clarification(question: str) -> dict | None:
    query = question.lower()
    if re.search(r"\b(old|recent|recently|this year|last year|last month)\b", query):
        return {"code": "date_scope", "message": "What date or filing period should define the scope?",
                "examples": ["filed before 2022", "filed in 2024"]}
    if "thrown out" in query or "rejected without granting relief" in query or (
        "dismissed" in query and not re.search(r"\b(final|interim)\b", query)
    ):
        return {"code": "disposal_scope", "message": "Do you mean a final dismissal or denial of interim relief?",
                "examples": ["Show cases with a final dismissal", "Show cases where interim relief was denied"]}
    if re.search(r"\b(?:section|article)\s+\d+", query) and not re.search(
        r"\b(crpc|bnss|ipc|bns|cpc|constitution|code|act|sanhita)\b", query
    ):
        return {"code": "statute_scope", "message": "Which statute contains the cited provision?", "examples": []}
    if re.search(r"\b(?:a particular|a certain|the specified) statutory provision\b", query):
        return {"code": "statute_scope", "message": "Which statute and provision should the query use?", "examples": []}
    if re.search(r"\b(?:the|that) high court\b", query) and not any(
        state in query for state in ("delhi", "bombay", "madras", "allahabad", "karnataka")
    ):
        return {"code": "court_scope", "message": "Which High Court should the query use?", "examples": []}
    if "pending" in query and "disposed" in query and not re.search(r"\b(compare|versus|vs|by status)\b", query):
        return {"code": "status_scope", "message": "Should the result include pending cases, disposed cases, or both?",
                "examples": ["Show pending cases", "Show all disposed cases"]}
    return None


def interpret(question: str, previous: QueryPlan | None = None) -> QueryPlan | None:
    q = question.lower()
    citation = re.search(r"\b(section|article)\s+(\d+[a-z]?)\s+(?:of(?: the)?\s+)?"
                         r"(crpc|bnss|ipc|bns|cpc|constitution)\b", q)
    if citation and re.search(r"\bjudges?\b.*\bgranted bail\b", q):
        statutes = {
            "crpc": "Code of Criminal Procedure", "bnss": "Bharatiya Nagarik Suraksha Sanhita",
            "ipc": "Indian Penal Code", "bns": "Bharatiya Nyaya Sanhita",
            "cpc": "Code of Civil Procedure", "constitution": "Constitution of India",
        }
        provision = f"{citation[1].title()} {citation[2].upper()}"
        return QueryPlan(
            intent="list", source="orders_judgments", attributes=["judges.judge_id", "judges.name"], distinct=True,
            filters=[
                Predicate(field="orders_judgments.order_type", operator="=", value="BAIL_ORDER"),
                Predicate(field="orders_judgments.relief_granted", operator="=", value=1),
                Predicate(field="acts_sections.act_name", operator="=", value=statutes[citation[3]]),
                Predicate(field="acts_sections.section_number", operator="=", value=provision),
            ],
            join_relationships=["orders_judgments.judge_id -> judges.judge_id",
                                "orders_judgments.case_id -> cases.case_id",
                                "acts_sections.case_id -> cases.case_id"],
            sort=[Sort(field="judges.name"), Sort(field="judges.judge_id")],
            glossary_concepts=["bail granted"], evidence=["Bail orders record the granting judge."],
        )
    followup = bool(previous and re.match(r"\s*(only|group|which court|sort|limit|before|after|filed)\b", q))
    if not followup and not re.search(r"\b(cases?|petitions?|bail applications?|criminal matters)\b", q):
        return None
    if re.search(r"\b(advocate|presided|judge|hearing|citation|section|quashed|stay|sine die|adjourned|oldest|delay)\b", q):
        return None
    if "court" in q and not followup and any(name in q for name in ("high court", "supreme court", "district court")):
        return None
    if "backlog" in q and not followup:
        return None
    if re.search(r"\b(?:without|except|not|no|neither|or|average|mean|sum|zero|versus|compare)\b", q):
        return None
    if re.search(r"\b(?:granted|denied|earliest|latest|associated|citation|referenced)\b", q):
        return None

    plan = previous.model_copy(deep=True) if followup else QueryPlan(
        intent="list", source="cases", attributes=CASE_FIELDS,
        sort=[Sort(field="cases.filing_date", direction="DESC"), Sort(field="cases.case_id")],
    )
    concepts = []

    def set_predicate(field, operator, value):
        plan.filters = [item for item in plan.filters if item.field != field or
                        (field == "cases.filing_date" and item.operator != operator)]
        plan.filters.append(Predicate(field=field, operator=operator, value=value))

    if re.search(r"\bpending\b", q) or ("unresolved" in q and "bail application" in q):
        set_predicate("cases.status", "=", "PENDING")
        concepts.append("pending")
    elif "disposed" in q:
        set_predicate("cases.status", "=", "DISPOSED")
        concepts.append("disposed")
    for phrase, value in (("bail application", "Bail Application"), ("writ petition", "Writ Petition"),
                          ("criminal appeal", "Criminal Appeal"), ("civil suit", "Civil Suit")):
        if phrase in q:
            set_predicate("cases.case_type", "=", value)
            concepts.append(phrase)
            break
    if "criminal" in q and "criminal appeal" not in q:
        set_predicate("cases.matter_nature", "=", "Criminal")
    for state in ("Maharashtra", "Delhi", "Karnataka", "Tamil Nadu", "Uttar Pradesh"):
        if re.search(rf"\bin {state.lower()}\b", q):
            set_predicate("courts.state", "=", state)
            break
    if "final dismissal" in q:
        set_predicate("orders_judgments.order_type", "=", "FINAL_JUDGMENT")
        set_predicate("orders_judgments.disposal_nature", "=", "DISMISSED")
        concepts.append("dismissed")
    if "interim relief was denied" in q:
        return None

    temporal = re.search(r"\b(before|after|in|year)\s+(20\d{2})(?:-(\d\d-\d\d))?\b", q)
    if temporal:
        mode, year, day = temporal.groups()
        plan.filters = [item for item in plan.filters if item.field != "cases.filing_date"]
        if mode == "before":
            set_predicate("cases.filing_date", "<", f"{year}-{day or '01-01'}")
        elif mode == "after":
            set_predicate("cases.filing_date", ">" if day else ">=", f"{year}-{day}" if day else f"{int(year) + 1}-01-01")
        else:
            set_predicate("cases.filing_date", ">=", f"{year}-01-01")
            set_predicate("cases.filing_date", "<", f"{int(year) + 1}-01-01")

    ranking = bool(re.search(r"\b(highest|most|top|backlog)\b", q))
    group = bool(re.search(r"\b(?:by|per|each) court\b|courts? with the highest", q)) or (followup and "which court" in q)
    count = bool(re.search(r"\b(count|how many|total number|number of)\b", q))
    requested = re.search(r"\b(?:top|limit|first|show the|show)\s+(\d+|five|ten|three|one)\b", q)
    numbers = {"five": 5, "ten": 10, "three": 3, "one": 1}
    if requested:
        word = requested.group(1)
        numeric = int(word) if word.isdigit() else numbers[word]
        if not 1 <= numeric <= 500:
            return None
        plan.limit = numeric

    if group or (followup and ranking and plan.group_by):
        plan.intent = "aggregate_ranking"
        plan.attributes = ["courts.name"]
        plan.group_by = ["courts.court_id", "courts.name"]
        plan.aggregation = Aggregation(function="COUNT", field="cases.case_id", distinct=True)
        plan.sort = [Sort(field="aggregate_value", direction="DESC"), Sort(field="courts.name")]
        if not requested and ranking:
            plan.limit = 1
    elif count and not followup and not re.search(r"\b(by|each|per|distribution)\b", q):
        plan.intent = "count"
        plan.attributes, plan.sort, plan.limit = [], [], None
        plan.aggregation = Aggregation(function="COUNT", field="cases.case_id", distinct=True)
    if not plan.filters and not plan.aggregation and not requested:
        return None
    plan.glossary_concepts = list(dict.fromkeys([*plan.glossary_concepts, *concepts]))
    plan.evidence = [f"Recognized {predicate.field} {predicate.operator} {predicate.value}" for predicate in plan.filters]
    return plan
