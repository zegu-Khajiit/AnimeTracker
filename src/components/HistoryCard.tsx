import { CalendarDays, ChevronDown, ChevronUp, ImageUp, PenLine } from "lucide-react";
import { StarsRating } from "@/components/StarsRating";
import type { HistoryItem, ReviewEntry } from "@/types/store";

function formatDate(iso: string) {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function formatDateTime(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

function sortReviewsDesc(reviews: ReviewEntry[]) {
  return [...reviews].sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
}

export function HistoryCard({
  item,
  expanded,
  onToggle,
  onAddReview,
  onChangeCover,
  deleteMode,
  onDelete,
}: {
  item: HistoryItem;
  expanded: boolean;
  onToggle: () => void;
  onAddReview: () => void;
  onChangeCover: () => void;
  deleteMode: boolean;
  onDelete: () => void;
}) {
  const reviews = Array.isArray(item.reviews) ? sortReviewsDesc(item.reviews) : [];
  const latest = reviews[0];
  const tags = Array.isArray(latest?.tags) ? latest.tags : [];
  const content = (latest?.content ?? "").trim();
  const excerpt = content.length > 120 ? `${content.slice(0, 120)}…` : content;

  return (
    <div className="group relative flex w-full gap-4 rounded-2xl border border-zinc-800 bg-zinc-950/40 p-4 shadow-sm transition hover:border-zinc-700 hover:bg-zinc-950/60 hover:shadow-md">
      {deleteMode ? (
        <button
          type="button"
          onClick={onDelete}
          className="absolute left-3 top-3 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full bg-rose-500 text-sm font-bold text-white shadow"
          aria-label="删除剧集"
        >
          -
        </button>
      ) : null}
      {item.status === "abandoned" ? (
        <div className="pointer-events-none absolute right-4 top-4">
          <div className="select-none rounded-lg border-2 border-rose-500/70 px-3 py-1 text-sm font-bold tracking-wider text-rose-400/80 opacity-90 shadow-[0_0_0_1px_rgba(244,63,94,0.15)] rotate-[-15deg]">
            已弃剧
          </div>
        </div>
      ) : null}
      <button
        type="button"
        onClick={onChangeCover}
        disabled={deleteMode}
        className={`relative h-[132px] w-[96px] overflow-hidden rounded-xl bg-zinc-900 ${
          deleteMode ? "cursor-not-allowed opacity-60" : ""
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
            <div className="mt-2 flex items-center gap-3">
              <StarsRating value={latest?.rating ?? 0} />
              <div className="inline-flex items-center gap-1 text-xs text-zinc-500">
                <CalendarDays className="h-3.5 w-3.5" />
                完结：{formatDate(item.completedAt)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAddReview}
              disabled={deleteMode}
              className={`inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 transition active:scale-[0.99] ${
                deleteMode
                  ? "cursor-not-allowed opacity-40"
                  : "hover:border-zinc-700 hover:bg-zinc-900"
              }`}
            >
              <PenLine className="h-4 w-4 text-indigo-400" />
              写追评
            </button>
            <button
              type="button"
              onClick={onToggle}
              disabled={deleteMode}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-200 transition active:scale-[0.98] ${
                deleteMode
                  ? "cursor-not-allowed opacity-40"
                  : "hover:border-zinc-700 hover:bg-zinc-900"
              }`}
              aria-label={expanded ? "收起详情" : "展开详情"}
            >
              {expanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <div className="mt-2 text-xs text-zinc-500">总集数 {item.totalEpisodes || 12}</div>

        {tags.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {tags.map((t) => (
              <span
                key={t}
                className="rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300"
              >
                {t}
              </span>
            ))}
          </div>
        ) : null}

        {excerpt ? <div className="mt-4 text-sm text-zinc-300">{excerpt}</div> : null}

        {expanded ? (
          <div className="mt-5">
            <div className="mb-3 text-xs font-medium text-zinc-300">
              时间轴 <span className="text-zinc-500">（{reviews.length} 条）</span>
            </div>

            {reviews.length === 0 ? (
              <div className="text-sm text-zinc-500">暂无评价记录</div>
            ) : (
              <div className="relative pl-5">
                <div className="absolute left-2 top-0 h-full w-px bg-zinc-800" />
                <div className="space-y-4">
                  {reviews.map((r, idx) => (
                    <div key={`${r.timestamp}-${idx}`} className="relative">
                      <div className="absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full bg-indigo-500 ring-4 ring-zinc-950" />
                      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/30 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="text-xs text-zinc-500">{formatDateTime(r.timestamp)}</div>
                          <StarsRating value={r.rating ?? 0} />
                        </div>
                        {(r.tags?.length ?? 0) > 0 ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {(r.tags ?? []).map((t) => (
                              <span
                                key={t}
                                className="rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {r.content?.trim() ? (
                          <div className="mt-3 whitespace-pre-wrap text-sm text-zinc-300">{r.content}</div>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

