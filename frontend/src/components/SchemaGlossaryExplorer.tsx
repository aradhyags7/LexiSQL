import { useState } from 'react';
import { Database, BookOpen, Search, Table2, Link2 } from 'lucide-react';

interface SchemaInfo {
  tables: {
    [tableName: string]: {
      description: string;
      columns: { [colName: string]: string };
      relations: string[];
      record_count: number;
    };
  };
}

interface GlossaryTerm {
  term: string;
  synonyms: string[];
  legal_definition: string;
  sql_mapping: {
    table?: string;
    column?: string;
    operator?: string;
    value?: string;
    sql_snippet?: string;
  };
}

interface SchemaGlossaryExplorerProps {
  schema: SchemaInfo | null;
  glossary: GlossaryTerm[];
}

export const SchemaGlossaryExplorer: React.FC<SchemaGlossaryExplorerProps> = ({
  schema,
  glossary,
}) => {
  const [subTab, setSubTab] = useState<'schema' | 'glossary'>('glossary');
  const [glossarySearch, setGlossarySearch] = useState('');
  const [selectedTable, setSelectedTable] = useState<string>('cases');

  const filteredGlossary = glossary.filter(
    (item) =>
      item.term.toLowerCase().includes(glossarySearch.toLowerCase()) ||
      item.legal_definition.toLowerCase().includes(glossarySearch.toLowerCase()) ||
      item.synonyms.some((s) => s.toLowerCase().includes(glossarySearch.toLowerCase()))
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Sub-navigation */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="nav-tabs">
          <button
            className={`nav-tab-btn ${subTab === 'glossary' ? 'active' : ''}`}
            onClick={() => setSubTab('glossary')}
          >
            <BookOpen size={16} />
            Legal Domain Glossary ({glossary.length} Terms)
          </button>
          <button
            className={`nav-tab-btn ${subTab === 'schema' ? 'active' : ''}`}
            onClick={() => setSubTab('schema')}
          >
            <Database size={16} />
            Database Schema &amp; Relations ({schema ? Object.keys(schema.tables).length : 0} Tables)
          </button>
        </div>

        {subTab === 'glossary' && (
          <div style={{ position: 'relative', width: '320px' }}>
            <Search
              size={16}
              style={{ position: 'absolute', left: '12px', top: '10px', color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              placeholder="Search legal terms or synonyms..."
              value={glossarySearch}
              onChange={(e) => setGlossarySearch(e.target.value)}
              style={{
                width: '100%',
                background: 'rgba(15, 23, 42, 0.8)',
                border: '1px solid var(--border-card)',
                borderRadius: 'var(--radius-full)',
                padding: '8px 14px 8px 36px',
                color: '#f8fafc',
                fontSize: '0.85rem',
                outline: 'none',
              }}
            />
          </div>
        )}
      </div>

      {/* View 1: Legal Glossary */}
      {subTab === 'glossary' && (
        <div className="glossary-grid">
          {filteredGlossary.map((item, idx) => (
            <div key={idx} className="glossary-term-card">
              <div className="glossary-term-header">
                <span className="term-title">"{item.term}"</span>
                <span className="tag-badge glossary-on">Domain Concept</span>
              </div>

              <div className="term-synonyms">
                {item.synonyms.map((syn, sIdx) => (
                  <span key={sIdx} className="synonym-pill">
                    {syn}
                  </span>
                ))}
              </div>

              <p className="term-def">{item.legal_definition}</p>

              {item.sql_mapping.sql_snippet && (
                <div style={{ marginTop: 'auto' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                    Target SQL Predicate / Mapping:
                  </div>
                  <code className="term-sql-snippet">{item.sql_mapping.sql_snippet}</code>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* View 2: Schema Explorer */}
      {subTab === 'schema' && schema && (
        <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '20px' }}>
          {/* Table List */}
          <div className="glass-panel" style={{ padding: '16px' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '12px', textTransform: 'uppercase' }}>
              Relational Tables
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {Object.entries(schema.tables).map(([tblName, info]) => (
                <button
                  key={tblName}
                  onClick={() => setSelectedTable(tblName)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    background: selectedTable === tblName ? 'rgba(212, 175, 55, 0.15)' : 'transparent',
                    border: selectedTable === tblName ? '1px solid var(--border-gold)' : '1px solid transparent',
                    borderRadius: 'var(--radius-md)',
                    color: selectedTable === tblName ? 'var(--accent-gold-light)' : 'var(--text-primary)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'var(--transition)',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Table2 size={14} />
                    {tblName}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {info.record_count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Table Details */}
          {schema.tables[selectedTable] && (
            <div className="glass-panel" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                <div>
                  <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700, color: 'var(--accent-gold)' }}>
                    Table: {selectedTable}
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '4px' }}>
                    {schema.tables[selectedTable].description}
                  </p>
                </div>
                <div className="tag-badge glossary-on" style={{ fontSize: '0.8rem', padding: '6px 14px' }}>
                  {schema.tables[selectedTable].record_count} Records Seeded
                </div>
              </div>

              {/* Columns Table */}
              <div style={{ marginBottom: '20px' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px', textTransform: 'uppercase' }}>
                  Columns &amp; Data Types
                </div>
                <div className="table-container" style={{ margin: 0 }}>
                  <table className="legal-table">
                    <thead>
                      <tr>
                        <th>Column Name</th>
                        <th>Definition / Type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(schema.tables[selectedTable].columns).map(([col, desc]) => (
                        <tr key={col}>
                          <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {col}
                          </td>
                          <td style={{ color: 'var(--text-secondary)' }}>{desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Relations */}
              {schema.tables[selectedTable].relations.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px', textTransform: 'uppercase' }}>
                    Foreign Key Relational Links
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {schema.tables[selectedTable].relations.map((rel, rIdx) => (
                      <div
                        key={rIdx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.78rem',
                          background: 'rgba(15, 23, 42, 0.5)',
                          padding: '8px 12px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-subtle)',
                          color: '#38bdf8',
                        }}
                      >
                        <Link2 size={14} color="var(--accent-gold)" />
                        {rel}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
