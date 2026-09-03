import { useState, useEffect } from 'react';
import {
  Scale,
  Sparkles,
  BarChart3,
  BookOpen,
} from 'lucide-react';
import { QueryConsole } from './components/QueryConsole';
import { ResultView } from './components/ResultView';
import { ResearchDashboard } from './components/ResearchDashboard';
import { SchemaGlossaryExplorer } from './components/SchemaGlossaryExplorer';

const API_BASE = 'http://127.0.0.1:8000';

export function App() {
  const [activeTab, setActiveTab] = useState<'console' | 'research' | 'schema'>('console');
  const [question, setQuestion] = useState('Show all disposed cases');
  const [useGlossary, setUseGlossary] = useState(true);
  const [modelChoice, setModelChoice] = useState('auto');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  // System & Research state
  const [health, setHealth] = useState<any>(null);
  const [sampleCategories, setSampleCategories] = useState<any[]>([]);
  const [schemaData, setSchemaData] = useState<any>(null);
  const [glossaryData, setGlossaryData] = useState<any[]>([]);
  const [benchmarkReport, setBenchmarkReport] = useState<any>(null);
  const [isBenchmarking, setIsBenchmarking] = useState(false);

  // Initial data loading
  useEffect(() => {
    fetchHealth();
    fetchSampleQueries();
    fetchSchema();
    fetchGlossary();
    runBenchmark();
    // Run initial query so the user sees results immediately upon landing!
    executeInitialQuery();
  }, []);

  const fetchHealth = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/health`);
      if (res.ok) setHealth(await res.json());
    } catch (e) {
      console.error('Health fetch error:', e);
    }
  };

  const fetchSampleQueries = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/sample-queries`);
      if (res.ok) setSampleCategories(await res.json());
    } catch (e) {
      console.error('Samples fetch error:', e);
    }
  };

  const fetchSchema = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/schema`);
      if (res.ok) setSchemaData(await res.json());
    } catch (e) {
      console.error('Schema fetch error:', e);
    }
  };

  const fetchGlossary = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/glossary`);
      if (res.ok) {
        const data = await res.json();
        setGlossaryData(data.terms || []);
      }
    } catch (e) {
      console.error('Glossary fetch error:', e);
    }
  };

  const runBenchmark = async () => {
    setIsBenchmarking(true);
    try {
      const res = await fetch(`${API_BASE}/api/benchmark/run`, { method: 'POST' });
      if (res.ok) setBenchmarkReport(await res.json());
    } catch (e) {
      console.error('Benchmark fetch error:', e);
    } finally {
      setIsBenchmarking(false);
    }
  };

  const executeQuery = async (queryText = question, glossaryToggle = useGlossary) => {
    if (!queryText.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: queryText,
          use_glossary: glossaryToggle,
          model_choice: modelChoice,
        }),
      });
      const data = await res.json();
      setResult(data);
    } catch (e: any) {
      setResult({
        success: false,
        question: queryText,
        generated_sql: '',
        summary: `Network / Server Error: ${e.message}. Is the backend running on port 8000?`,
        columns: [],
        rows: [],
        row_count: 0,
        error: e.message,
        total_latency_ms: 0,
      });
    } finally {
      setLoading(false);
    }
  };

  const executeInitialQuery = async () => {
    await executeQuery('Show all disposed cases', true);
  };

  const totalRecords = health?.table_counts
    ? Object.values(health.table_counts as Record<string, number>).reduce((a, b) => a + b, 0)
    : 4842;

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="brand-section">
          <div className="brand-icon">
            <Scale size={24} />
          </div>
          <div>
            <h1 className="brand-title">LexiSQL</h1>
            <div className="brand-subtitle">
              Natural Language Querying for Judicial Databases &bull; DBMS Course Project
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="nav-tabs">
          <button
            className={`nav-tab-btn ${activeTab === 'console' ? 'active' : ''}`}
            onClick={() => setActiveTab('console')}
          >
            <Sparkles size={16} />
            Query Assistant
          </button>
          <button
            className={`nav-tab-btn ${activeTab === 'research' ? 'active' : ''}`}
            onClick={() => setActiveTab('research')}
          >
            <BarChart3 size={16} />
            Research &amp; Ablation Study
          </button>
          <button
            className={`nav-tab-btn ${activeTab === 'schema' ? 'active' : ''}`}
            onClick={() => setActiveTab('schema')}
          >
            <BookOpen size={16} />
            Schema &amp; Legal Glossary
          </button>
        </nav>

        {/* System Health Badge */}
        <div className="system-status-pills">
          <div className={`status-badge ${health?.database === 'connected' ? 'online' : ''}`}>
            <span className="status-dot"></span>
            <span>
              {health?.database === 'connected'
                ? `DB Online (${totalRecords.toLocaleString()} records)`
                : 'Connecting to DB...'}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content Sections based on Active Tab */}
      <main>
        {activeTab === 'console' && (
          <>
            <QueryConsole
              question={question}
              setQuestion={setQuestion}
              onExecute={() => executeQuery(question, useGlossary)}
              loading={loading}
              useGlossary={useGlossary}
              setUseGlossary={(val) => {
                setUseGlossary(val);
                // Re-run current question with new glossary setting to show ablation difference
                executeQuery(question, val);
              }}
              modelChoice={modelChoice}
              setModelChoice={setModelChoice}
              sampleCategories={sampleCategories}
            />

            {result && <ResultView data={result} />}
          </>
        )}

        {activeTab === 'research' && (
          <ResearchDashboard
            report={benchmarkReport}
            onRunBenchmark={runBenchmark}
            isRunning={isBenchmarking}
          />
        )}

        {activeTab === 'schema' && (
          <SchemaGlossaryExplorer schema={schemaData} glossary={glossaryData} />
        )}
      </main>
    </div>
  );
}

export default App;
