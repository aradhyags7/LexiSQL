import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Terminal,
  FlaskConical,
  BookOpen,
  Mic,
  Sun,
  Moon,
  HelpCircle,
  Scale,
  X,
} from 'lucide-react';
import { Button, Tooltip } from './ui';

export type NavTab = 'console' | 'research' | 'schema' | 'stenography';

interface TopNavProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  isOnline: boolean;
  totalRecords: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; shortLabel: string; icon: React.ReactNode }[] = [
  { id: 'console', label: 'Query Console', shortLabel: 'Query', icon: <Terminal size={17} strokeWidth={1.75} /> },
  { id: 'research', label: 'Ablation Lab', shortLabel: 'Ablation', icon: <FlaskConical size={17} strokeWidth={1.75} /> },
  { id: 'schema', label: 'Schema & Glossary', shortLabel: 'Schema', icon: <BookOpen size={17} strokeWidth={1.75} /> },
  { id: 'stenography', label: 'AI Stenography', shortLabel: 'Voice', icon: <Mic size={17} strokeWidth={1.75} /> },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  onTabChange,
  isOnline,
  totalRecords,
  theme,
  onToggleTheme,
}) => {
  const [helpOpen, setHelpOpen] = useState(false);

  return (
    <>
      <header className="top-nav">
        <div className="top-nav-inner">
          {/* Brand */}
          <div className="brand-mark">
            <div className="brand-logo" aria-hidden="true">
              <Scale size={18} strokeWidth={2} />
            </div>
            <span className="brand-name">LexiSQL</span>
            <span className="brand-version">v1.0</span>
          </div>

          {/* Center Tabs */}
          <nav className="nav-tabs" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-tab ${active ? 'active' : ''}`}
                  onClick={() => onTabChange(item.id)}
                  aria-current={active ? 'page' : undefined}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="nav-underline"
                      className="nav-tab-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Utilities */}
          <div className="nav-actions">
            <Tooltip content={isOnline ? 'Connected to SQLite judicial database' : 'Connecting to backend...'}>
              <div className="status-badge">
                <span className={`status-dot ${isOnline ? '' : 'offline'}`} />
                <span>
                  {isOnline ? 'Online' : 'Connecting'}
                  <span className="status-badge-text-extra">
                    {isOnline ? ` · ${totalRecords.toLocaleString()} rows` : ''}
                  </span>
                </span>
              </div>
            </Tooltip>

            <Tooltip content={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                iconOnly
                onClick={onToggleTheme}
                aria-label="Toggle theme"
              >
                <motion.span
                  key={theme}
                  initial={{ rotate: -60, opacity: 0 }}
                  animate={{ rotate: 0, opacity: 1 }}
                  transition={{ duration: 0.2 }}
                  style={{ display: 'inline-flex' }}
                >
                  {theme === 'light' ? <Moon size={18} strokeWidth={1.75} /> : <Sun size={18} strokeWidth={1.75} />}
                </motion.span>
              </Button>
            </Tooltip>

            <Tooltip content="Keyboard shortcuts & help">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                iconOnly
                onClick={() => setHelpOpen(true)}
                aria-label="Help and keyboard shortcuts"
              >
                <HelpCircle size={18} strokeWidth={1.75} />
              </Button>
            </Tooltip>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Nav */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-item ${active ? 'active' : ''}`}
              onClick={() => onTabChange(item.id)}
              aria-current={active ? 'page' : undefined}
            >
              {item.icon}
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Help Modal */}
      <AnimatePresence>
        {helpOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setHelpOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 'var(--z-modal)',
              background: 'rgba(11, 15, 25, 0.55)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="ui-card"
              style={{ maxWidth: 460, width: '100%', boxShadow: 'var(--shadow-lg)' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <h3 style={{ fontSize: 'var(--text-lg)' }}>Shortcuts &amp; quick tips</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  iconOnly
                  onClick={() => setHelpOpen(false)}
                  aria-label="Close help dialog"
                >
                  <X size={18} />
                </Button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Execute query in Console</span>
                  <span className="kbd-hint">Ctrl + Enter</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Focus Schema &amp; Glossary search</span>
                  <span className="kbd-hint">/</span>
                </div>
                <div style={{ paddingTop: 10, borderTop: '1px solid var(--border)', lineHeight: 1.55 }}>
                  <strong style={{ color: 'var(--text)' }}>Glossary Grounding (RAG)</strong> maps everyday legal terms like{' '}
                  <em>&ldquo;undertrial&rdquo;</em>, <em>&ldquo;quashed&rdquo;</em>, and <em>&ldquo;sine die&rdquo;</em> to exact
                  SQLite schema enums and multi-table joins.
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
