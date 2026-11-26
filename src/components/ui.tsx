import { DOC_STATUS, stageInfo } from "@/lib/labels";

export function StageBadge({ stage }: { stage: string }) {
  const s = stageInfo(stage);
  return <span className={`badge ${s.color}`}>{s.label}</span>;
}

export function DocBadge({ status }: { status: string }) {
  const s = DOC_STATUS[status] ?? DOC_STATUS.belum;
  return <span className={`badge ${s.color}`}>{s.label}</span>;
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-navy/60">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Initials({ name }: { name: string }) {
  const init = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-50 text-sm font-bold text-gold ring-1 ring-gold/30">
      {init}
    </span>
  );
}
