import { Star } from "lucide-react";

export function StarsRating({
  value,
  onChange,
}: {
  value: number;
  onChange?: (next: number) => void;
}) {
  const v = Math.max(0, Math.min(5, Math.floor(value || 0)));
  const interactive = Boolean(onChange);

  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 5 }).map((_, i) => {
        const n = i + 1;
        const active = n <= v;
        const className = active
          ? "text-amber-300"
          : interactive
            ? "text-zinc-600 hover:text-zinc-400"
            : "text-zinc-600";

        const icon = (
          <Star
            className={className}
            size={18}
            strokeWidth={1.8}
            fill={active ? "currentColor" : "none"}
          />
        );

        if (!interactive) return <span key={n}>{icon}</span>;

        return (
          <button
            key={n}
            type="button"
            onClick={() => onChange?.(n)}
            className="rounded focus:outline-none"
            aria-label={`评分 ${n} 星`}
          >
            {icon}
          </button>
        );
      })}
    </div>
  );
}

