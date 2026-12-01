import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  eyebrow?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

export function LearningPageHeader({
  title,
  eyebrow,
  description,
  actions,
  className = "",
}: PageHeaderProps) {
  return (
    <header className={`ep-page-header ${className}`.trim()}>
      <div className="min-w-0">
        {eyebrow && <div className="ep-page-eyebrow">{eyebrow}</div>}
        <h1 className="ep-page-title">{title}</h1>
        {description && <p className="ep-page-description">{description}</p>}
      </div>
      {actions && <div className="ep-page-header-actions flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

type PanelProps = {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
};

export function LearningPanel({
  title,
  description,
  actions,
  children,
  className = "",
  bodyClassName = "",
}: PanelProps) {
  const hasHeader = Boolean(title || description || actions);
  return (
    <section className={`ep-panel ${className}`.trim()}>
      {hasHeader && (
        <div className="ep-panel-header">
          <div className="min-w-0">
            {title && <h2 className="text-base font-extrabold tracking-tight text-slate-900">{title}</h2>}
            {description && <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={`ep-panel-body ${bodyClassName}`.trim()}>{children}</div>
    </section>
  );
}

type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function LearningField({ label, hint, children, className = "" }: FieldProps) {
  return (
    <label className={`ep-field ${className}`.trim()}>
      <span className="ep-field-label">{label}</span>
      {children}
      {hint && <span className="ep-field-hint">{hint}</span>}
    </label>
  );
}

type StatCardProps = {
  label: ReactNode;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  className?: string;
};

export function LearningStatCard({ label, value, detail, icon, className = "" }: StatCardProps) {
  return (
    <article className={`ep-stat-card ${className}`.trim()}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-slate-500">{label}</p>
        {icon && <span className="rounded-xl bg-blue-50 p-2.5 text-blue-800">{icon}</span>}
      </div>
      <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-950">{value}</p>
      {detail && <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>}
    </article>
  );
}

type StatusBadgeProps = {
  children: ReactNode;
  tone?: "neutral" | "info" | "success" | "warning" | "danger";
  className?: string;
};

const badgeTones = {
  neutral: "bg-slate-100 text-slate-700",
  info: "bg-blue-100 text-blue-800",
  success: "bg-emerald-100 text-emerald-800",
  warning: "bg-amber-100 text-amber-900",
  danger: "bg-rose-100 text-rose-800",
};

export function LearningStatusBadge({ children, tone = "neutral", className = "" }: StatusBadgeProps) {
  return <span className={`ep-status-badge ${badgeTones[tone]} ${className}`.trim()}>{children}</span>;
}
