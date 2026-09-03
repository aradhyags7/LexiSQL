import { useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Play,
  RotateCcw,
  Sparkles,
  Layers,
} from 'lucide-react';

interface BenchmarkReport {
  benchmark_runtime_sec: number;
  summary: {
    schema_only_accuracy: number;
    schema_plus_glossary_accuracy: number;
    overall_accuracy_gain_pct: number;
    avg_query_latency_ms: number;
    index_hit_rate_pct: number;
  };
  category_comparison: {
    [category: string]: {
      schema_only_acc: number;
      schema_plus_glossary_acc: number;
      absolute_gain_pct: number;
    };
  };
  baseline_results: {
    use_glossary: boolean;
    overall_accuracy_pct: number;
    total_queries: number;
    correct_queries: number;
    avg_execution_latency_ms: number;
    detailed_results: any[];
  };
  proposed_results: {
    use_glossary: boolean;
    overall_accuracy_pct: number;
    total_queries: number;
    correct_queries: number;
    avg_execution_latency_ms: number;
    detailed_results: any[];
  };
}

interface ResearchDashboardProps {
  report: BenchmarkReport | null;
  onRunBenchmark: () => void;
  isRunning: boolean;
}

export const ResearchDashboard: React.FC<ResearchDashboardProps> = ({
  report,
  onRunBenchmark,
  isRunning,
}) => {
  const [activeViewMode, setActiveViewMode] = useState<'proposed' | 'baseline'>('proposed');
  const [filterCategory, setFilterCategory] = useState<string>('All');

  const detailedList =
    activeViewMode === 'proposed'
      ? report?.proposed_results?.detailed_results || []
      : report?.baseline_results?.detailed_results || [];

  const filteredItems =
    filterCategory === 'All'
      ? detailedList
      : detailedList.filter((item) => item.category === filterCategory);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Research Hero Banner */}
      <div className="research-hero-banner">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-gold)', fontWeight: 600, fontSize: '0.85rem', marginBottom: '6px' }}>
            <Sparkles size={18} />
            DBMS COURSE PROJECT RESEARCH CONTRIBUTION
          </div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 700, color: '#ffffff' }}>
            Legal Domain RAG Ablation &amp; Query Efficiency Study
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', maxWidth: '780px', marginTop: '6px' }}>
            Empirical evaluation comparing <strong>Schema-Only Retrieval</strong> against <strong>Schema + Legal Glossary Grounding</strong> across Filters, Temporal Date Ranges, Multi-Table Joins, and Aggregations.
          </p>
        </div>

        <button
          className="btn-primary"
          onClick={onRunBenchmark}
          disabled={isRunning}
          style={{ padding: '12px 24px', fontSize: '0.95rem' }}
        >
          {isRunning ? (
            <>
              <RotateCcw size={18} className="spinner" />
              Running Benchmark Test Suite...
            </>
          ) : (
            <>
              <Play size={18} />
              Re-Run Live Benchmark
            </>
          )}
        </button>
      </div>

      {/* Top Level Metric Cards */}
      {report && (
        <div className="research-stats-grid">
          {/* Baseline */}
          <div className="stat-card baseline">
            <span className="stat-label">Baseline (Schema-Only RAG)</span>
            <span className="stat-value highlight-rose">
              {report.summary.schema_only_accuracy}%
            </span>
            <span className="stat-subtext">
              Accuracy without domain legal vocabulary
            </span>
          </div>

          {/* Proposed */}
          <div className="stat-card gain">
            <span className="stat-label">Proposed (Schema + Legal Glossary)</span>
            <span className="stat-value highlight-emerald">
              {report.summary.schema_plus_glossary_accuracy}%
            </span>
            <span className="stat-subtext">
              Grounded with terminology mappings
            </span>
          </div>

          {/* Net Gain */}
          <div className="stat-card">
            <span className="stat-label">Ablation Net Improvement</span>
            <span className="stat-value highlight-gold">
              +{report.summary.overall_accuracy_gain_pct}%
            </span>
            <span className="stat-subtext">
              Direct contribution of the legal glossary
            </span>
          </div>

          {/* Efficiency */}
          <div className="stat-card">
            <span className="stat-label">Avg Execution Latency</span>
            <span className="stat-value">
              {report.summary.avg_query_latency_ms} <span style={{ fontSize: '1.1rem' }}>ms</span>
            </span>
            <span className="stat-subtext">
              Indexed SQLite DBMS execution
            </span>
          </div>
        </div>
      )}

      {/* Category Accuracy Progression Bars */}
      {report && (
        <div className="glass-panel">
          <div className="section-header">
            <h3 className="section-title">
              <BarChart3 size={20} />
              Accuracy by Query Classification Type
            </h3>
            <div style={{ display: 'flex', gap: '16px', fontSize: '0.78rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: '#f43f5e', borderRadius: '2px' }}></span>
                Schema-Only
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: '#10b981', borderRadius: '2px' }}></span>
                Schema + Legal Glossary
              </span>
            </div>
          </div>

          <div className="category-bars-container">
            {Object.entries(report.category_comparison).map(([cat, metric]) => (
              <div key={cat} className="cat-bar-row">
                <div className="cat-bar-labels">
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{cat}</span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {metric.schema_only_acc}% &rarr;{' '}
                    <strong style={{ color: '#34d399' }}>{metric.schema_plus_glossary_acc}%</strong>
                    {metric.absolute_gain_pct > 0 && (
                      <span style={{ color: 'var(--accent-gold)', marginLeft: '6px', fontWeight: 600 }}>
                        (+{metric.absolute_gain_pct}%)
                      </span>
                    )}
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill-baseline"
                    style={{ width: `${metric.schema_only_acc}%` }}
                    title={`Baseline: ${metric.schema_only_acc}%`}
                  ></div>
                  <div
                    className="bar-fill-gain"
                    style={{ width: `${metric.absolute_gain_pct}%` }}
                    title={`Gain: +${metric.absolute_gain_pct}%`}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detailed Benchmark Test Case Explorer */}
      {report && (
        <div className="glass-panel">
          <div className="section-header">
            <div className="section-title">
              <Layers size={18} />
              Benchmark Test Cases Breakdown ({filteredItems.length} cases)
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              {/* Category Filter */}
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                style={{
                  background: '#0f172a',
                  color: '#f8fafc',
                  border: '1px solid var(--border-card)',
                  borderRadius: '6px',
                  padding: '5px 12px',
                  fontSize: '0.8rem',
                }}
              >
                <option value="All">All Categories</option>
                <option value="Filters">Filters</option>
                <option value="Date Ranges">Date Ranges</option>
                <option value="Joins">Joins</option>
                <option value="Aggregations">Aggregations</option>
              </select>

              {/* Mode Toggle */}
              <div className="nav-tabs" style={{ padding: '2px' }}>
                <button
                  className={`nav-tab-btn ${activeViewMode === 'proposed' ? 'active' : ''}`}
                  onClick={() => setActiveViewMode('proposed')}
                  style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                >
                  Proposed Mode
                </button>
                <button
                  className={`nav-tab-btn ${activeViewMode === 'baseline' ? 'active' : ''}`}
                  onClick={() => setActiveViewMode('baseline')}
                  style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                >
                  Baseline Mode
                </button>
              </div>
            </div>
          </div>

          <div className="table-container">
            <table className="legal-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Category</th>
                  <th>Natural Language Query</th>
                  <th>Status</th>
                  <th>Generated SQL</th>
                  <th>Rows</th>
                  <th>Latency</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 600, color: 'var(--accent-gold)' }}>{item.id}</td>
                    <td>
                      <span className="prompt-chip" style={{ fontSize: '0.72rem', padding: '2px 8px' }}>
                        {item.category}
                      </span>
                    </td>
                    <td style={{ maxWidth: '280px', whiteSpace: 'normal', fontWeight: 500 }}>
                      {item.question}
                    </td>
                    <td>
                      {item.is_correct ? (
                        <span className="badge-status disposed" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle2 size={12} /> Correct
                        </span>
                      ) : (
                        <span className="badge-status pending" style={{ background: 'rgba(244, 63, 94, 0.15)', color: '#fb7185', borderColor: 'rgba(244, 63, 94, 0.3)' }}>
                          Misaligned
                        </span>
                      )}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.generated_sql}
                    </td>
                    <td>{item.rows_returned}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{item.execution_time_ms} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
