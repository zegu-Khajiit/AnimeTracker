import { Ban, CircleCheck, CircleMinus, CirclePlus, Clock3, ImageUp } from "lucide-react";
import { ProgressBar } from "@/components/ProgressBar";
import type { WatchingItem } from "@/types/store";

function formatLastWatched(isoString?: string) {
  const raw = String(isoString ?? "").trim();
  if (!raw) return "暂无记录";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "暂无记录";
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfThatDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.floor((startOfToday.getTime() - startOfThatDay.getTime()) / 86400000);
  if (diffDays <= 0) return "今天";
  if (diffDays === 1) return "昨天";
  return `${diffDays} 天前`;
}

export function WatchingCard({
  item,
  onIncrement,
  onDecrement,
  onComplete,
  onAbandon,
  onChangeCover,
  deleteMode,
  onDelete,
}: {
  item: WatchingItem;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onComplete: (id: string) => void;
  onAbandon: (id: string) => void;
  onChangeCover: (id: string) => void;
  deleteMode: boolean;
  onDelete: (id: string) => void;
}) {
  const total = item.totalEpisodes || 12;
  const current = Math.max(0, Math.min(total, item.currentEpisode || 0));
  const progress = total > 0 ? current / total : 0;
  const lastWatchedLabel = `上一次追剧：${formatLastWatched(item.lastWatchedAt)}`;

  return (
    <div className="group relative flex w-full gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/40 p-4 pt-12 shadow-sm transition hover:border-zinc-700 hover:bg-zinc-950/60 hover:shadow-md">
      <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 text-sm font-semibold text-zinc-100">
        {lastWatchedLabel}
      </div>
      {deleteMode ? (
        <button
          type="button"
          onClick={() => onDelete(item.id)}
          className="absolute left-3 top-3 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full bg-rose-500 text-sm font-bold text-white shadow"
          aria-label="删除剧集"
        >
          -
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => onChangeCover(item.id)}
        disabled={deleteMode}
        className={`relative h-[132px] w-[96px] overflow-hidden rounded-xl bg-zinc-900 ${
          deleteMode ? "opacity-60" : ""
        }`}
        aria-label="更换封面"
      >
        <img
          src={item.coverUrl}
          alt={item.title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          draggable={false}
        />
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-xs text-zinc-100">
            <ImageUp className="h-4 w-4" />
            更换封面
          </div>
        </div>
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-zinc-100">{item.title}</div>
            <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1">
                <Clock3 className="h-3.5 w-3.5" />
                {item.updateDay}
              </span>
              <span className="text-zinc-600">·</span>
              <span>
                {current}/{total}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDecrement(item.id)}
              disabled={deleteMode}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-200 transition active:scale-[0.98] ${
                deleteMode
                  ? "cursor-not-allowed opacity-40"
                  : "hover:border-zinc-700 hover:bg-zinc-900"
              }`}
              aria-label="进度 -1"
            >
              <CircleMinus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onIncrement(item.id)}
              disabled={deleteMode}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-200 transition active:scale-[0.98] ${
                deleteMode
                  ? "cursor-not-allowed opacity-40"
                  : "hover:border-zinc-700 hover:bg-zinc-900"
              }`}
              aria-label="进度 +1"
            >
              <CirclePlus className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>
              进度 <span className="text-zinc-500">第{current}/{total}集</span>
            </span>
            <span className="tabular-nums">{Math.round(progress * 100)}%</span>
          </div>
          <ProgressBar value={progress} className="mt-2" />
        </div>

        <div className="mt-4 text-xs text-zinc-500">
          开追时间：{item.startDate}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onComplete(item.id)}
            disabled={deleteMode}
            className={`inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 transition active:scale-[0.99] ${
              deleteMode
                ? "cursor-not-allowed opacity-40"
                : "hover:border-zinc-700 hover:bg-zinc-900"
            }`}
          >
            <CircleCheck className="h-4 w-4 text-emerald-400" />
            标记为已完结
          </button>
          <button
            type="button"
            onClick={() => onAbandon(item.id)}
            disabled={deleteMode}
            className={`inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 transition active:scale-[0.99] ${
              deleteMode
                ? "cursor-not-allowed opacity-40"
                : "hover:border-zinc-700 hover:bg-zinc-900"
            }`}
          >
            <Ban className="h-4 w-4 text-rose-400" />
            已弃剧
          </button>
        </div>
      </div>
    </div>
  );
}

