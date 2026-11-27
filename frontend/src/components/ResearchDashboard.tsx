import React, { useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Play,
  RotateCcw,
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
      {/* 3D Research Telemetry Banner (Porsche / GTA 6 Engineering Spec) */}
      <div className="research-hero-banner-3d">
        <div>
          <div className="tech-label" style={{ marginBottom: '6px' }}>
            RESEARCH CONTRIBUTION // ABLATION BENCHMARK &amp; PERFORMANCE PROFILING
          </div>
          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.85rem',
              fontWeight: 900,
              letterSpacing: '-0.03em',
              textTransform: 'uppercase',
              color: 'var(--text-primary)',
              lineHeight: 1.15,
            }}
          >
            RAG DOMAIN ABLATION &amp; QUERY EFFICIENCY BENCHMARK
          </h2>
          <p
            style={{
              fontFamily: 'var(--font-plain)',
              fontSize: '0.96rem',
              fontWeight: 500,
              color: 'var(--text-secondary)',
              maxWidth: '820px',
              marginTop: '6px',
              lineHeight: 1.5,
            }}
          >
            Empirical comparative analysis evaluating <strong>Schema-Only Retrieval (Baseline)</strong> against{' '}
            <strong>Schema + Legal Glossary Grounding (Proposed)</strong> across Filters, Temporal Date Ranges, Multi-Table
            Joins, and Aggregations.
          </p>
        </div>

        <button
          className="btn-primary"
          onClick={onRunBenchmark}
          disabled={isRunning}
          style={{ padding: '12px 24px' }}
        >
          {isRunning ? (
            <>
              <RotateCcw size={16} className="spinner" />
              <span>RUNNING BENCHMARK...</span>
            </>
          ) : (
            <>
              <Play size={16} />
              <span>RE-RUN TEST SUITE</span>
            </>
          )}
        </button>
      </div>

      {/* 3D Top Level Precision Metric Cards */}
      {report && (
        <div className="metric-cards-grid-3d">
          {/* Baseline */}
          <div className="metric-card-3d">
            <span className="metric-card-label">BASELINE // SCHEMA ONLY</span>
            <div className="metric-card-value-3d">{report.summary.schema_only_accuracy}%</div>
            <span className="metric-card-subtext">Accuracy without legal vocabulary</span>
          </div>

          {/* Proposed */}
          <div className="metric-card-3d">
            <span className="metric-card-label">PROPOSED // GLOSSARY RAG</span>
            <div className="metric-card-value-3d">{report.summary.schema_plus_glossary_accuracy}%</div>
            <span className="metric-card-subtext">Grounded in judicial terminology</span>
          </div>

          {/* Net Gain */}
          <div className="metric-card-3d" style={{ borderLeft: '4px solid var(--text-primary)' }}>
            <span className="metric-card-label">ABLATION NET GAIN</span>
            <div className="metric-card-value-3d">+{report.summary.overall_accuracy_gain_pct}%</div>
            <span className="metric-card-subtext" style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
              // DIRECT DOMAIN GROUNDING DELTA
            </span>
          </div>

          {/* Execution Latency */}
          <div className="metric-card-3d">
            <span className="metric-card-label">AVG DBMS EXECUTION</span>
            <div className="metric-card-value-3d">
              {report.summary.avg_query_latency_ms} <span style={{ fontSize: '1.1rem' }}>MS</span>
            </div>
            <span className="metric-card-subtext">Covering Index Scan on SQLite (&lt; 1 ms)</span>
          </div>
        </div>
      )}

      {/* Category Accuracy Progression Bars */}
      {report && (
        <div className="glass-panel">
          <div className="section-header">
            <div className="section-title">
              <BarChart3 size={20} />
              <span>QUERY CLASSIFICATION ACCURACY // PROGRESSION</span>
            </div>
            <div style={{ display: 'flex', gap: '18px', fontFamily: 'var(--font-mono)', fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: 'var(--btn-primary-gradient)', borderRadius: '2px' }}></span>
                PROPOSED RAG (100%)
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ width: '10px', height: '10px', background: 'var(--border-glass-strong)', borderRadius: '2px' }}></span>
                BASELINE SCHEMA-ONLY
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', marginTop: '14px' }}>
            {Object.entries(report.category_comparison).map(([cat, metric]) => (
              <div key={cat} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                  <span style={{ fontFamily: 'var(--font-tech)', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-primary)' }}>{cat}</span>
                  <span style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                    {metric.schema_only_acc}% &rarr;{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>{metric.schema_plus_glossary_acc}%</strong>
                    {metric.absolute_gain_pct > 0 && (
                      <span style={{ marginLeft: '10px', fontWeight: 800, color: 'var(--text-primary)' }}>
                        (+{metric.absolute_gain_pct}%)
                      </span>
                    )}
                  </span>
                </div>
                <div
                  style={{
                    height: '10px',
                    background: 'var(--bg-canvas-subtle)',
                    borderRadius: 'var(--radius-xs)',
                    overflow: 'hidden',
                    display: 'flex',
                    border: '1px solid var(--border-glass)',
                    boxShadow: 'var(--shadow-inner-recess)',
                  }}
                >
                  <div
                    style={{
                      width: `${metric.schema_only_acc}%`,
                      background: 'var(--border-glass-strong)',
                      transition: 'width 0.4s ease',
                    }}
                    title={`Baseline: ${metric.schema_only_acc}%`}
                  ></div>
                  <div
                    style={{
                      width: `${metric.absolute_gain_pct}%`,
                      background: 'var(--btn-primary-gradient)',
                      transition: 'width 0.4s ease',
                    }}
                    title={`Glossary Gain: +${metric.absolute_gain_pct}%`}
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
              <Layers size={20} />
              <span>TEST SUITE EXECUTION LOG // {filteredItems.length} CASES</span>
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <select
                className="glass-select-3d"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
              >
                <option value="All">ALL CATEGORIES</option>
                <option value="Filters">FILTERS</option>
                <option value="Date Ranges">DATE RANGES</option>
                <option value="Joins">JOINS</option>
                <option value="Aggregations">AGGREGATIONS</option>
                <option value="Human Rights & Delay">HUMAN RIGHTS &amp; DELAY</option>
              </select>

              <div className="nav-tabs-pill-group" style={{ padding: '3px' }}>
                <button
                  className={`nav-tab-btn ${activeViewMode === 'proposed' ? 'active' : ''}`}
                  onClick={() => setActiveViewMode('proposed')}
                  style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                >
                  PROPOSED
                </button>
                <button
                  className={`nav-tab-btn ${activeViewMode === 'baseline' ? 'active' : ''}`}
                  onClick={() => setActiveViewMode('baseline')}
                  style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                >
                  BASELINE
                </button>
              </div>
            </div>
          </div>

          <div className="table-container-3d">
            <table className="legal-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>CATEGORY</th>
                  <th>NATURAL LANGUAGE PROMPT</th>
                  <th>STATUS</th>
                  <th>GENERATED SQL QUERY</th>
                  <th>ROWS</th>
                  <th>LATENCY</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 800, fontFamily: 'var(--font-mono)' }}>{item.id}</td>
                    <td>
                      <span className="chip-cat">{item.category}</span>
                    </td>
                    <td style={{ maxWidth: '280px', whiteSpace: 'normal', fontWeight: 600 }}>
                      {item.question}
                    </td>
                    <td>
                      {item.is_correct ? (
                        <span
                          className="badge-status disposed"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                        >
                          <CheckCircle2 size={12} /> CORRECT
                        </span>
                      ) : (
                        <span className="badge-status pending">
                          MISALIGNED
                        </span>
                      )}
                    </td>
                    <td
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.78rem',
                        maxWidth: '320px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.generated_sql}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{item.rows_returned}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{item.execution_time_ms} MS</td>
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
