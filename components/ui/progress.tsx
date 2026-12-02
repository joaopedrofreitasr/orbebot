import { cn } from "@/lib/utils";

type ProgressProps = {
  /** Valor de 0 a `max`. Valores fora do intervalo são limitados. */
  value: number;
  max?: number;
  /** Nome acessível (obrigatório: a barra sozinha não diz o que mede). */
  label: string;
  /** Mostra o rótulo e a porcentagem acima da barra. */
  showLabel?: boolean;
  className?: string;
};

export function clampPercent(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0;
  return Math.round(Math.min(Math.max(value / max, 0), 1) * 100);
}

/** Barra de progresso: trilho `border`, preenchimento `text`. */
export function Progress({ value, max = 100, label, showLabel = false, className }: ProgressProps) {
  const percent = clampPercent(value, max);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {showLabel && (
        <div className="flex justify-between text-[13px] text-muted" aria-hidden="true">
          <span>{label}</span>
          <span className="tabular-nums">{percent}%</span>
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%`}
        className="h-1.5 overflow-hidden rounded-pill bg-border"
      >
        <div className="h-full rounded-pill bg-text" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
