import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Cell,
} from 'recharts';
import {
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  TrendingUp,
  BarChart3,
  List,
  ChevronDown,
  ChevronRight,
  Zap,
  FlaskConical,
  Layers,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CountUp,
  MetricCard,
  Select,
  Skeleton,
  Tabs,
  CodeBlock,
} from './ui';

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

const MiniSparkline: React.FC = () => (
  <svg width="64" height="22" viewBox="0 0 64 22" fill="none" aria-hidden="true">
    <polyline
      points="2,18 14,15 26,16 38,9 50,6 62,2"
      stroke="var(--success)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="62" cy="2" r="2.5" fill="var(--success)" />
  </svg>
);

function diffTokens(expected: string, actual: string): { text: string; changed: boolean }[] {
  const expSet = new Set((expected || '').split(/\s+/));
  return (actual || '').split(/(\s+)/).map((part) => {
    if (!part.trim()) return { text: part, changed: false };
    return { text: part, changed: !expSet.has(part) };
  });
}

export const ResearchDashboard: React.FC<ResearchDashboardProps> = ({
  report,
  onRunBenchmark,
  isRunning,
}) => {
  const [activeViewMode, setActiveViewMode] = useState<'proposed' | 'baseline'>('proposed');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [chartView, setChartView] = useState<'chart' | 'list'>('chart');
  const [showBaseline, setShowBaseline] = useState(true);
  const [showProposed, setShowProposed] = useState(true);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  const chartData = useMemo(() => {
    if (!report?.category_comparison) return [];
    return Object.entries(report.category_comparison).map(([cat, m]) => ({
      category: cat,
      baseline: m.schema_only_acc,
      proposed: m.schema_plus_glossary_acc,
      delta: m.absolute_gain_pct,
    }));
  }, [report]);

  const detailedList =
    activeViewMode === 'proposed'
      ? report?.proposed_results?.detailed_results || []
      : report?.baseline_results?.detailed_results || [];

  const filteredItems =
    filterCategory === 'All'
      ? detailedList
      : detailedList.filter((item) => item.category === filterCategory);

  const categories = useMemo(() => {
    if (!report?.category_comparison) return ['Filters', 'Date Ranges', 'Joins', 'Aggregations', 'Human Rights & Delay'];
    return Object.keys(report.category_comparison);
  }, [report]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Action Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Badge tone="primary">
            <FlaskConical size={12} />
            19 standardized queries
          </Badge>
          {report && (
            <Badge tone="neutral">
              Runtime <span className="mono">{report.benchmark_runtime_sec}s</span>
            </Badge>
          )}
        </div>

        <Button
          type="button"
          variant="primary"
          onClick={onRunBenchmark}
          disabled={isRunning}
        >
          {isRunning ? (
            <>
              <RotateCcw size={16} className="spin" />
              <span>Running benchmark...</span>
            </>
          ) : (
            <>
              <Play size={16} />
              <span>Re-run test suite</span>
            </>
          )}
        </Button>
      </div>

      {/* Loading Skeleton */}
      {!report && isRunning && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <Skeleton width="55%" height={14} />
              <div style={{ height: 10 }} />
              <Skeleton width="40%" height={28} />
            </Card>
          ))}
        </div>
      )}

      {/* 4 KPI Cards */}
      {report && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '14px',
          }}
        >
          <MetricCard
            label="Baseline accuracy"
            value={<CountUp value={report.summary.schema_only_accuracy} decimals={1} suffix="%" />}
            subtext="Schema-only retrieval without glossary"
            badge={<Badge tone="neutral">Baseline</Badge>}
          />
          <MetricCard
            label="Proposed accuracy"
            value={<CountUp value={report.summary.schema_plus_glossary_accuracy} decimals={1} suffix="%" />}
            subtext="Schema + Domain Glossary RAG"
            badge={<Badge tone="primary">Proposed</Badge>}
          />
          <MetricCard
            label="Net accuracy gain"
            value={
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '12px' }}>
                <CountUp value={report.summary.overall_accuracy_gain_pct} decimals={1} prefix="+" suffix="%" />
                <MiniSparkline />
              </span>
            }
            subtext="Direct domain grounding improvement"
            badge={
              <Badge tone="success">
                <TrendingUp size={12} />+{report.summary.overall_accuracy_gain_pct}%
              </Badge>
            }
          />
          <MetricCard
            icon={<Zap size={14} />}
            label="Avg DB execution"
            value={<CountUp value={report.summary.avg_query_latency_ms} decimals={2} suffix=" ms" />}
            subtext={`${report.summary.index_hit_rate_pct}% index hit rate on SQLite`}
          />
        </div>
      )}

      {/* Charts Section */}
      {report && (
        <Card>
          <div className="section-heading-row" style={{ marginBottom: '20px' }}>
            <div>
              <h2 className="section-heading" style={{ fontSize: 'var(--text-md)' }}>
                <BarChart3 size={18} strokeWidth={1.75} color="var(--primary)" />
                <span>Accuracy by query category</span>
              </h2>
              <p className="section-caption">
                Execution accuracy (EX) comparing schema-only baseline against legal glossary RAG
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              {chartView === 'chart' && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setShowBaseline((v) => !v)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px',
                      borderRadius: 'var(--radius-full)',
                      border: '1px solid var(--border)',
                      background: showBaseline ? 'var(--surface-2)' : 'transparent',
                      color: showBaseline ? 'var(--text)' : 'var(--text-subtle)',
                      fontSize: '12px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      opacity: showBaseline ? 1 : 0.55,
                    }}
                  >
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: 'var(--chart-baseline)' }} />
                    Baseline
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowProposed((v) => !v)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px',
                      borderRadius: 'var(--radius-full)',
                      border: '1px solid var(--border)',
                      background: showProposed ? 'var(--primary-soft)' : 'transparent',
                      color: showProposed ? 'var(--primary)' : 'var(--text-subtle)',
                      fontSize: '12px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      opacity: showProposed ? 1 : 0.55,
                    }}
                  >
                    <span style={{ width: 9, height: 9, borderRadius: 2, background: 'var(--chart-proposed)' }} />
                    Proposed RAG
                  </button>
                </div>
              )}

              <Tabs
                value={chartView}
                onChange={setChartView}
                options={[
                  { value: 'chart', label: <><BarChart3 size={14} /> Charts</> },
                  { value: 'list', label: <><List size={14} /> List</> },
                ]}
              />
            </div>
          </div>

          {chartView === 'chart' ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '24px',
              }}
            >
              {/* Grouped Bar Chart */}
              <div>
                <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-subtle)', marginBottom: '10px' }}>
                  Baseline vs Proposed (%)
                </div>
                <div style={{ width: '100%', height: 290 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 8 }} barGap={6}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis
                        dataKey="category"
                        tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                        axisLine={{ stroke: 'var(--border)' }}
                        tickLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fill: 'var(--text-subtle)', fontSize: 12, fontFamily: 'var(--font-mono)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <RechartsTooltip
                        cursor={{ fill: 'var(--surface-2)', opacity: 0.6 }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0].payload;
                          return (
                            <div
                              className="ui-card"
                              style={{
                                padding: '10px 14px',
                                boxShadow: 'var(--shadow-lg)',
                                fontSize: '12.5px',
                                minWidth: 180,
                              }}
                            >
                              <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--text)' }}>{label}</div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
                                <span>Baseline:</span>
                                <span className="mono">{row.baseline}%</span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--primary)', fontWeight: 600 }}>
                                <span>Proposed RAG:</span>
                                <span className="mono">{row.proposed}%</span>
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  marginTop: 6,
                                  paddingTop: 6,
                                  borderTop: '1px solid var(--border)',
                                  color: 'var(--success-text)',
                                  fontWeight: 600,
                                }}
                              >
                                <span>Delta:</span>
                                <span className="mono">+{row.delta}%</span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      {showBaseline && (
                        <Bar
                          dataKey="baseline"
                          name="Baseline"
                          fill="var(--chart-baseline)"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={28}
                        />
                      )}
                      {showProposed && (
                        <Bar
                          dataKey="proposed"
                          name="Proposed RAG"
                          fill="var(--chart-proposed)"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={28}
                        />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Horizontal Improvement Delta Chart */}
              <div>
                <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-subtle)', marginBottom: '10px' }}>
                  Improvement delta (+% gain)
                </div>
                <div style={{ width: '100%', height: 290 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      layout="vertical"
                      margin={{ top: 10, right: 24, left: 24, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                      <XAxis
                        type="number"
                        domain={[0, 100]}
                        tickFormatter={(v) => `+${v}%`}
                        tick={{ fill: 'var(--text-subtle)', fontSize: 12, fontFamily: 'var(--font-mono)' }}
                        axisLine={{ stroke: 'var(--border)' }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={125}
                        tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <RechartsTooltip
                        cursor={{ fill: 'var(--surface-2)', opacity: 0.6 }}
                        formatter={(val: any) => [`+${val}%`, 'Accuracy Gain']}
                        contentStyle={{
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          borderRadius: '8px',
                          color: 'var(--text)',
                          fontSize: '12.5px',
                        }}
                      />
                      <Bar dataKey="delta" radius={[0, 6, 6, 0]} barSize={22}>
                        {chartData.map((entry, idx) => (
                          <Cell
                            key={idx}
                            fill={entry.delta > 0 ? 'var(--chart-delta)' : 'var(--chart-baseline)'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {chartData.map((row) => (
                <div key={row.category} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-sm)' }}>
                    <span style={{ fontWeight: 500, color: 'var(--text)' }}>{row.category}</span>
                    <span className="mono" style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                      {row.baseline}% &rarr; <strong style={{ color: 'var(--text)' }}>{row.proposed}%</strong>{' '}
                      {row.delta > 0 && (
                        <span style={{ color: 'var(--success-text)', fontWeight: 600 }}>(+{row.delta}%)</span>
                      )}
                    </span>
                  </div>
                  <div
                    style={{
                      height: 8,
                      borderRadius: 'var(--radius-full)',
                      background: 'var(--surface-2)',
                      overflow: 'hidden',
                      display: 'flex',
                    }}
                  >
                    <div style={{ width: `${row.baseline}%`, background: 'var(--chart-baseline)' }} />
                    <div style={{ width: `${row.delta}%`, background: 'var(--chart-proposed)' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Test Suite Log with Expandable SQL Diff */}
      {report && (
        <Card>
          <div className="section-heading-row" style={{ marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h2 className="section-heading" style={{ fontSize: 'var(--text-md)' }}>
                <Layers size={18} strokeWidth={1.75} color="var(--primary)" />
                <span>Test suite log</span>
              </h2>
              <Badge tone="neutral">{filteredItems.length} cases</Badge>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <Select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                aria-label="Filter test cases by category"
                style={{ minHeight: '36px', fontSize: 'var(--text-xs)' }}
              >
                <option value="All">All categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </Select>

              <Tabs
                value={activeViewMode}
                onChange={setActiveViewMode}
                options={[
                  { value: 'proposed', label: 'Proposed RAG' },
                  { value: 'baseline', label: 'Baseline' },
                ]}
              />
            </div>
          </div>

          <div className="data-table-shell">
            <div className="data-table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 32 }} />
                    <th>ID</th>
                    <th>Category</th>
                    <th>Prompt</th>
                    <th>Result</th>
                    <th style={{ textAlign: 'right' }}>Rows</th>
                    <th style={{ textAlign: 'right' }}>Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => {
                    const isExpanded = expandedRowId === item.id;
                    const expectedSql = item.ground_truth_sql || item.expected_sql || '';
                    return (
                      <React.Fragment key={item.id}>
                        <tr
                          onClick={() => setExpandedRowId(isExpanded ? null : item.id)}
                          style={{ cursor: 'pointer' }}
                        >
                          <td style={{ width: 32, color: 'var(--text-subtle)' }}>
                            {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          </td>
                          <td className="mono" style={{ fontWeight: 600 }}>{item.id}</td>
                          <td>
                            <Badge tone="neutral">{item.category}</Badge>
                          </td>
                          <td className="wrap-cell" style={{ maxWidth: 360, fontWeight: 500 }}>
                            {item.question}
                          </td>
                          <td>
                            {item.is_correct ? (
                              <Badge tone="success">
                                <CheckCircle2 size={12} /> Pass
                              </Badge>
                            ) : (
                              <Badge tone="danger">
                                <XCircle size={12} /> Fail
                              </Badge>
                            )}
                          </td>
                          <td className="mono" style={{ textAlign: 'right' }}>{item.rows_returned}</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{item.execution_time_ms} ms</td>
                        </tr>

                        {isExpanded && (
                          <tr>
                            <td colSpan={7} style={{ padding: '16px', background: 'var(--surface-2)', whiteSpace: 'normal' }}>
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: expectedSql ? 'repeat(auto-fit, minmax(280px, 1fr))' : '1fr',
                                  gap: '14px',
                                }}
                              >
                                <CodeBlock
                                  code={item.generated_sql || '-- No SQL generated'}
                                  title={`Generated SQL (${activeViewMode})`}
                                  showLineNumbers={false}
                                />
                                {expectedSql && (
                                  <div className="code-block">
                                    <div className="code-block-header">
                                      <span className="code-block-title">Expected SQL (Diff Highlight)</span>
                                    </div>
                                    <div className="code-block-body" style={{ whiteSpace: 'pre-wrap' }}>
                                      {diffTokens(item.generated_sql || '', expectedSql).map((tok, tIdx) => (
                                        <span
                                          key={tIdx}
                                          style={
                                            tok.changed
                                              ? {
                                                  background: 'rgba(18, 183, 106, 0.22)',
                                                  color: '#6CE9A6',
                                                  borderRadius: 3,
                                                  padding: '0 2px',
                                                }
                                              : undefined
                                          }
                                        >
                                          {tok.text}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};
