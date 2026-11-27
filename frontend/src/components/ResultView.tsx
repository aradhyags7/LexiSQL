import React, { useState, useMemo } from 'react';
import {
  Check,
  Copy,
  Terminal,
  Clock,
  Database,
  Cpu,
  Download,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Activity,
  Search,
  CheckCircle2,
} from 'lucide-react';

interface ResultViewProps {
  data: {
    success: boolean;
    question: string;
    generated_sql: string;
    summary: string;
    columns: string[];
    rows: any[];
    row_count: number;
    error?: string;
    retrieval?: {
      use_glossary: boolean;
      retrieval_time_ms: number;
      selected_tables: string[];
      glossary_matches: { term: string; definition: string; sql_snippet: string }[];
    };
    generation?: {
      engine_used: string;
      generation_time_ms: number;
      prompt_tokens_est: number;
    };
    execution?: {
      execution_time_ms: number;
      query_plan?: {
        steps: string[];
        used_indexes: string[];
        table_scans: string[];
        index_utilization_pct: number;
        has_index_hit: boolean;
        is_efficient: boolean;
      };
    };
    total_latency_ms: number;
  };
}

export const ResultView: React.FC<ResultViewProps> = ({ data }) => {
  const [copied, setCopied] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [tableSearch, setTableSearch] = useState('');

  const handleCopy = () => {
    if (data.generated_sql) {
      navigator.clipboard.writeText(data.generated_sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleExportCSV = () => {
    if (!data.rows || data.rows.length === 0) return;
    const headers = data.columns.join(',');
    const rows = data.rows
      .map((row) =>
        data.columns
          .map((col) => {
            const val = row[col] === null || row[col] === undefined ? '' : String(row[col]);
            return `"${val.replace(/"/g, '""')}"`;
          })
          .join(',')
      )
      .join('\n');
    const blob = new Blob([`${headers}\n${rows}`], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lexisql_query_result_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderStatusBadge = (val: any) => {
    const s = String(val).toUpperCase();
    if (s === 'DISPOSED') return <span className="badge-status disposed">DISPOSED</span>;
    if (s === 'PENDING') return <span className="badge-status pending">PENDING</span>;
    return val;
  };

  const filteredRows = useMemo(() => {
    if (!data.rows) return [];
    if (!tableSearch.trim()) return data.rows;
    const term = tableSearch.toLowerCase();
    return data.rows.filter((row) =>
      Object.values(row).some((val) => String(val).toLowerCase().includes(term))
    );
  }, [data.rows, tableSearch]);

  return (
    <div className="results-grid">
      {/* 1. 3D Plain-English Findings Banner (Porsche Spec Precision) */}
      <div className="summary-banner-3d">
        <div className="summary-icon-box" title="Synthesized Finding">
          <CheckCircle2 size={24} strokeWidth={2.5} />
        </div>
        <div style={{ flex: 1 }}>
          <div className="summary-heading-tech">
            DATA SYNTHESIS // NATURAL LANGUAGE FINDING
          </div>
          <div className="summary-text-precision">
            {data.summary}
          </div>
        </div>
      </div>

      {/* 2. 3D SQL Terminal Code Block */}
      <div className="sql-viewer-card-3d">
        <div className="code-header">
          <div className="code-title">
            <Terminal size={16} />
            <span>GENERATED SQL // {data.generation?.engine_used || 'ENGINE.DEFAULT'}</span>
          </div>
          <button className="copy-btn" onClick={handleCopy}>
            {copied ? <Check size={13} color="#34d399" /> : <Copy size={13} />}
            <span>{copied ? 'COPIED' : 'COPY SQL'}</span>
          </button>
        </div>
        <pre className="sql-code-block">{data.generated_sql}</pre>
      </div>

      {/* 3. 3D Performance Telemetry Strip (GTA 6 / Supercar Cockpit) */}
      <div className="telemetry-strip-3d">
        <div className="telemetry-item" title="End-to-end processing latency">
          <Clock size={15} />
          <span>TOTAL LATENCY:</span>
          <span className="telemetry-val-3d">{data.total_latency_ms} MS</span>
        </div>

        <div className="telemetry-item" title="SQLite database execution time">
          <Database size={15} />
          <span>DB EXEC:</span>
          <span className="telemetry-val-3d">{data.execution?.execution_time_ms ?? 0} MS</span>
        </div>

        <div className="telemetry-item" title="RAG schema & glossary retrieval time">
          <Cpu size={15} />
          <span>RAG RETRIEVAL:</span>
          <span className="telemetry-val-3d">{data.retrieval?.retrieval_time_ms ?? 0} MS</span>
        </div>

        <div className="telemetry-item" title="Records returned">
          <Activity size={15} />
          <span>ROW COUNT:</span>
          <span className="telemetry-val-3d">{data.row_count}</span>
        </div>

        {data.execution?.query_plan && (
          <div className="telemetry-item" title="Query Plan Index Usage">
            <span>QUERY PLAN:</span>
            <span
              className={`telemetry-val-3d ${
                data.execution.query_plan.has_index_hit ? 'index-hit' : ''
              }`}
            >
              {data.execution.query_plan.has_index_hit ? 'INDEX HIT // 100%' : 'FULL TABLE SCAN'}
            </span>
          </div>
        )}

        <button
          className="btn-secondary"
          style={{ marginLeft: 'auto', padding: '5px 12px', fontSize: '0.74rem' }}
          onClick={() => setShowPlan(!showPlan)}
        >
          <span>EXPLAIN PLAN</span>
          {showPlan ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {/* Query Plan Dropdown */}
      {showPlan && data.execution?.query_plan && (
        <div className="glass-panel" style={{ padding: '20px' }}>
          <div className="tech-label" style={{ marginBottom: '10px' }}>
            SQLITE EXPLAIN QUERY PLAN // EXECUTION STEPS:
          </div>
          <ul style={{ paddingLeft: '22px', fontSize: '0.84rem', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
            {data.execution.query_plan.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Grounded Legal Concepts */}
      {data.retrieval?.glossary_matches && data.retrieval.glossary_matches.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span className="tech-label">
            RAG GROUNDED CONCEPTS //
          </span>
          {data.retrieval.glossary_matches.map((g, i) => (
            <span key={i} className="prompt-chip-3d" style={{ fontSize: '0.78rem', padding: '5px 10px' }}>
              <span className="chip-cat">"{g.term}"</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>&rarr; {g.sql_snippet}</span>
            </span>
          ))}
        </div>
      )}

      {/* 4. Results Data Table */}
      <div className="glass-panel" style={{ padding: '26px' }}>
        <div className="table-filter-bar">
          <div className="section-title">
            <Database size={18} />
            <span>
              DATA RECORDS // {filteredRows.length} OF {data.row_count} ROWS
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {data.row_count > 0 && (
              <div className="table-search-input-3d">
                <Search size={14} color="var(--text-muted)" />
                <input
                  type="text"
                  placeholder="FILTER ROWS..."
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                />
              </div>
            )}

            {data.row_count > 0 && (
              <button className="btn-secondary" onClick={handleExportCSV}>
                <Download size={14} />
                <span>EXPORT CSV</span>
              </button>
            )}
          </div>
        </div>

        {data.error ? (
          <div
            style={{
              padding: '18px',
              color: '#ef4444',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              background: 'rgba(239, 68, 68, 0.08)',
              borderRadius: 'var(--radius-xs)',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.85rem',
            }}
          >
            <AlertTriangle size={20} />
            <div>EXECUTION ERROR: {data.error}</div>
          </div>
        ) : filteredRows.length === 0 ? (
          <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>
            {data.row_count === 0 ? 'ZERO RECORDS MATCHED THE SPECIFIED QUERY.' : 'NO ROWS MATCH CURRENT FILTER.'}
          </div>
        ) : (
          <div className="table-container-3d">
            <table className="legal-table">
              <thead>
                <tr>
                  {data.columns.map((col) => (
                    <th key={col}>{col.replace(/_/g, ' ')}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, idx) => (
                  <tr key={idx}>
                    {data.columns.map((col) => (
                      <td key={col}>
                        {col === 'status' ? renderStatusBadge(row[col]) : String(row[col] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
