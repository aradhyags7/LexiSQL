import React, { useState, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';

/* ── Button ── */
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
  iconOnly?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  iconOnly = false,
  className = '',
  children,
  ...rest
}) => {
  const classes = [
    'ui-btn',
    `ui-btn-${variant}`,
    size === 'sm' ? 'ui-btn-sm' : '',
    iconOnly ? 'ui-btn-icon' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button className={classes} {...rest}>
      {children}
    </button>
  );
};

/* ── Card ── */
interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export const Card: React.FC<CardProps> = ({
  interactive = false,
  className = '',
  children,
  ...rest
}) => (
  <div className={`ui-card ${interactive ? 'interactive' : ''} ${className}`} {...rest}>
    {children}
  </div>
);

/* ── Badge ── */
interface BadgeProps {
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
  caps?: boolean;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  caps = false,
  dot = false,
  className = '',
  children,
}) => (
  <span className={`ui-badge ui-badge-${tone} ${caps ? 'ui-badge-caps' : ''} ${className}`}>
    {dot && <span className="ui-badge-dot" />}
    {children}
  </span>
);

/* ── Chip ── */
interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  clickable?: boolean;
}

export const Chip: React.FC<ChipProps> = ({
  clickable = false,
  className = '',
  children,
  onClick,
  ...rest
}) => {
  if (clickable || onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`ui-chip clickable ${className}`}
        {...rest}
      >
        {children}
      </button>
    );
  }
  return <span className={`ui-chip ${className}`}>{children}</span>;
};

/* ── Tabs (Segmented) ── */
interface TabOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

interface TabsProps<T extends string> {
  options: TabOption<T>[];
  value: T;
  onChange: (val: T) => void;
}

export function Tabs<T extends string>({ options, value, onChange }: TabsProps<T>) {
  return (
    <div className="ui-segmented" role="tablist">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          className={`ui-segmented-btn ${value === opt.value ? 'active' : ''}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/* ── Switch ── */
interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  id?: string;
}

export const Switch: React.FC<SwitchProps> = ({ checked, onChange, label, id }) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    className="ui-switch-btn"
    onClick={() => onChange(!checked)}
  >
    <span className={`ui-switch-track ${checked ? 'checked' : ''}`}>
      <span className="ui-switch-thumb" />
    </span>
    {label && <span style={{ fontSize: 'var(--text-sm)', fontWeight: 500 }}>{label}</span>}
  </button>
);

/* ── Select ── */
interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export const Select: React.FC<SelectProps> = ({ className = '', children, ...rest }) => (
  <div className="ui-select-wrap">
    <select className={`ui-select ${className}`} {...rest}>
      {children}
    </select>
    <ChevronDown size={15} strokeWidth={1.75} className="ui-select-chevron" />
  </div>
);

/* ── Tooltip ── */
interface TooltipProps {
  content: string;
  children: React.ReactNode;
}

export const Tooltip: React.FC<TooltipProps> = ({ content, children }) => {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="tooltip-anchor"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && content && (
        <span className="tooltip-bubble" role="tooltip">
          {content}
        </span>
      )}
    </span>
  );
};

/* ── Skeleton ── */
export const Skeleton: React.FC<{ width?: string | number; height?: string | number; className?: string }> = ({
  width = '100%',
  height = 16,
  className = '',
}) => <div className={`skeleton ${className}`} style={{ width, height }} />;

/* ── MetricCard ── */
interface MetricCardProps {
  icon?: React.ReactNode;
  label: string;
  value: React.ReactNode;
  subtext?: string;
  tooltip?: string;
  badge?: React.ReactNode;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  icon,
  label,
  value,
  subtext,
  tooltip,
  badge,
}) => {
  const card = (
    <div
      className="ui-card"
      style={{
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        height: '100%',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 500, color: 'var(--text-subtle)', display: 'flex', alignItems: 'center', gap: '6px' }}>
          {icon}
          {label}
        </span>
        {badge}
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xl)', fontWeight: 600, color: 'var(--text)', lineHeight: 1.2 }}>
        {value}
      </div>
      {subtext && (
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{subtext}</span>
      )}
    </div>
  );

  if (tooltip) {
    return (
      <Tooltip content={tooltip}>
        <div style={{ width: '100%', height: '100%' }}>{card}</div>
      </Tooltip>
    );
  }
  return card;
};

/* ── EmptyState ── */
interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({ icon, title, description, action }) => (
  <div
    className="ui-card"
    style={{
      padding: '48px 24px',
      textAlign: 'center',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '12px',
    }}
  >
    <div
      style={{
        width: 48,
        height: 48,
        borderRadius: 'var(--radius-md)',
        background: 'var(--primary-soft)',
        color: 'var(--primary)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {icon}
    </div>
    <h3 style={{ fontSize: 'var(--text-md)', fontWeight: 600 }}>{title}</h3>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', maxWidth: 440 }}>{description}</p>
    {action && <div style={{ marginTop: 4 }}>{action}</div>}
  </div>
);

/* ── CountUp ── */
export const CountUp: React.FC<{ value: number; decimals?: number; suffix?: string; prefix?: string }> = ({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
}) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const duration = 550;
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(value * eased);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </>
  );
};
