import { useState } from 'react';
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
  FileText,
  Activity,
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
    a.download = `legal_query_result_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderStatusBadge = (val: any) => {
    const s = String(val).toUpperCase();
    if (s === 'DISPOSED') return <span className="badge-status disposed">DISPOSED</span>;
    if (s === 'PENDING') return <span className="badge-status pending">PENDING</span>;
    return val;
  };

  return (
    <div className="results-grid">
      {/* 1. Plain-English Summary */}
      <div className="summary-banner">
        <div className="summary-icon">
          <FileText size={24} />
        </div>
        <div>
          <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--accent-gold)', fontWeight: 600, letterSpacing: '0.05em' }}>
            Natural Language Interpretation &amp; Findings
          </div>
          <div className="summary-text">{data.summary}</div>
        </div>
      </div>

      {/* 2. SQL Code Block */}
      <div className="sql-viewer-card">
        <div className="code-header">
          <div className="code-title">
            <Terminal size={16} color="var(--accent-cyan)" />
            Generated Legal SQL ({data.generation?.engine_used || 'SQL Engine'})
          </div>
          <button className="copy-btn" onClick={handleCopy}>
            {copied ? <Check size={14} color="#34d399" /> : <Copy size={14} />}
            {copied ? 'Copied' : 'Copy SQL'}
          </button>
        </div>
        <pre className="sql-code-block">{data.generated_sql}</pre>
      </div>

      {/* 3. Performance & RAG Telemetry */}
      <div className="telemetry-strip">
        <div className="telemetry-item">
          <Clock size={16} color="var(--accent-emerald)" />
          <span>Total Latency:</span>
          <span className="telemetry-val fast">{data.total_latency_ms} ms</span>
        </div>

        <div className="telemetry-item">
          <Database size={16} color="var(--accent-cyan)" />
          <span>DB Execution:</span>
          <span className="telemetry-val">
            {data.execution?.execution_time_ms ?? 0} ms
          </span>
        </div>

        <div className="telemetry-item">
          <Cpu size={16} color="var(--accent-purple)" />
          <span>RAG Retrieval:</span>
          <span className="telemetry-val">
            {data.retrieval?.retrieval_time_ms ?? 0} ms
          </span>
        </div>

        <div className="telemetry-item">
          <Activity size={16} color="var(--accent-gold)" />
          <span>Records:</span>
          <span className="telemetry-val">{data.row_count} rows</span>
        </div>

        {data.execution?.query_plan && (
          <div className="telemetry-item">
            <span>Index Efficiency:</span>
            <span
              className={`telemetry-val ${
                data.execution.query_plan.has_index_hit ? 'index-hit' : ''
              }`}
            >
              {data.execution.query_plan.has_index_hit ? 'INDEX HIT' : 'TABLE SCAN'} (
              {data.execution.query_plan.index_utilization_pct}%)
            </span>
          </div>
        )}

        <button
          className="copy-btn"
          style={{ marginLeft: 'auto' }}
          onClick={() => setShowPlan(!showPlan)}
        >
          <span>EXPLAIN Plan</span>
          {showPlan ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {/* Query Plan Dropdown */}
      {showPlan && data.execution?.query_plan && (
        <div className="glass-panel" style={{ padding: '16px', background: '#05070e' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '8px', fontWeight: 600 }}>
            Query Execution Steps (SQLite EXPLAIN QUERY PLAN):
          </div>
          <ul style={{ paddingLeft: '20px', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', color: '#93c5fd' }}>
            {data.execution.query_plan.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Matched Legal Concepts (if any) */}
      {data.retrieval?.glossary_matches && data.retrieval.glossary_matches.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Grounded Legal Concepts:
          </span>
          {data.retrieval.glossary_matches.map((g, i) => (
            <span key={i} className="prompt-chip" style={{ fontSize: '0.75rem' }}>
              <span className="chip-cat">"{g.term}"</span>
              <span>&rarr; {g.sql_snippet}</span>
            </span>
          ))}
        </div>
      )}

      {/* 4. Results Data Table */}
      <div className="glass-panel" style={{ padding: '20px' }}>
        <div className="section-header">
          <div className="section-title">
            <Database size={18} />
            Execution Results ({data.row_count} records)
          </div>
          {data.row_count > 0 && (
            <button className="copy-btn" onClick={handleExportCSV}>
              <Download size={14} />
              Export CSV
            </button>
          )}
        </div>

        {data.error ? (
          <div style={{ padding: '20px', color: '#f87171', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={20} />
            <div>Execution Error: {data.error}</div>
          </div>
        ) : data.row_count === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Zero rows matched the query criteria.
          </div>
        ) : (
          <div className="table-container">
            <table className="legal-table">
              <thead>
                <tr>
                  {data.columns.map((col) => (
                    <th key={col}>{col.replace(/_/g, ' ')}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, idx) => (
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
