import React, { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { useToast } from './Toast';

interface CodeBlockProps {
  code: string;
  title?: string;
  showLineNumbers?: boolean;
}

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'ON',
  'AS', 'AND', 'OR', 'NOT', 'IN', 'LIKE', 'ILIKE', 'IS', 'NULL', 'ORDER',
  'BY', 'GROUP', 'HAVING', 'LIMIT', 'OFFSET', 'ASC', 'DESC', 'DISTINCT',
  'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'WITH', 'UNION', 'ALL', 'BETWEEN', 'EXISTS', 'STRFTIME', 'COALESCE',
]);

function highlightSqlLine(line: string): React.ReactNode[] {
  // Tokenize strings, numbers, words, operators/whitespace
  const regex = /('[^']*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[(),.=<>!]+|\s+|.)/g;
  const tokens = line.match(regex) || [line];

  return tokens.map((tok, idx) => {
    if (tok.startsWith("'") && tok.endsWith("'")) {
      return <span key={idx} className="sql-str">{tok}</span>;
    }
    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      return <span key={idx} className="sql-num">{tok}</span>;
    }
    if (SQL_KEYWORDS.has(tok.toUpperCase())) {
      return <span key={idx} className="sql-kw">{tok.toUpperCase()}</span>;
    }
    if (/^[(),.=<>!]+$/.test(tok)) {
      return <span key={idx} className="sql-op">{tok}</span>;
    }
    return <React.Fragment key={idx}>{tok}</React.Fragment>;
  });
}

export const CodeBlock: React.FC<CodeBlockProps> = ({
  code,
  title = 'Generated SQL',
  showLineNumbers = true,
}) => {
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  const handleCopy = () => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopied(true);
    showToast('SQL query copied to clipboard', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const lines = (code || '').split('\n');

  return (
    <div className="code-block">
      <div className="code-block-header">
        <div className="code-block-title">
          <Terminal size={15} strokeWidth={1.75} color="var(--code-keyword)" />
          <span>{title}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy SQL query"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '5px 10px',
            borderRadius: '6px',
            border: '1px solid rgba(255,255,255,0.14)',
            background: copied ? 'rgba(18, 183, 106, 0.16)' : 'rgba(255,255,255,0.06)',
            color: copied ? '#6CE9A6' : '#E2E8F0',
            fontSize: '12px',
            fontWeight: 500,
            cursor: 'pointer',
            transition: 'all 150ms ease-out',
          }}
        >
          {copied ? <Check size={13} strokeWidth={2} /> : <Copy size={13} strokeWidth={1.75} />}
          <span>{copied ? 'Copied ✓' : 'Copy'}</span>
        </button>
      </div>

      <div className="code-block-body">
        {lines.map((line, i) => (
          <div key={i} className="code-line">
            {showLineNumbers && <span className="code-line-num">{i + 1}</span>}
            <span style={{ whiteSpace: 'pre' }}>{highlightSqlLine(line)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
