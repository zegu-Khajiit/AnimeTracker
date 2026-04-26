import { useEffect, useMemo, useState } from "react";
import { Download, Film, LoaderCircle, Plus } from "lucide-react";
import { Dialog } from "@/components/Dialog";
import { HistoryCard } from "@/components/HistoryCard";
import { SettingsPanel } from "@/components/SettingsPanel";
import { StarsRating } from "@/components/StarsRating";
import { WatchingCard } from "@/components/WatchingCard";
import type { HistoryItem, Store, UpdateDay } from "@/types/store";

function getTodayUpdateDay(): UpdateDay {
  const n = new Date().getDay();
  if (n === 0) return "周日";
  if (n === 1) return "周一";
  if (n === 2) return "周二";
  if (n === 3) return "周三";
  if (n === 4) return "周四";
  if (n === 5) return "周五";
  return "周六";
}

const MOCK_STORE: Store = {
  watching: [
    {
      id: "mock-1",
      title: "风之旅人",
      coverUrl:
        "https://coreva-normal.trae.ai/api/ide/v1/text_to_image?prompt=modern%20anime%20poster%2C%20gentle%20wind%2C%20traveler%20cape%2C%20warm%20sunset%2C%20minimal%20composition%2C%20high%20detail%2C%20no%20text%2C%20no%20logo&image_size=portrait_4_3",
      startDate: "2026-04-25",
      updateDay: "周六",
      currentEpisode: 1,
      totalEpisodes: 12,
      updatedAt: "2026-04-25T00:00:00.000Z",
    },
    {
      id: "mock-2",
      title: "夜色协奏曲",
      coverUrl:
        "https://coreva-normal.trae.ai/api/ide/v1/text_to_image?prompt=urban%20night%20anime%20cover%2C%20blue%20neon%2C%20soft%20bokeh%2C%20stylish%20minimalist%20design%2C%20cinematic%20lighting%2C%20high%20detail%2C%20no%20text%2C%20no%20logo&image_size=portrait_4_3",
      startDate: "2026-04-20",
      updateDay: "周三",
      currentEpisode: 7,
      totalEpisodes: 24,
      updatedAt: "2026-04-23T00:00:00.000Z",
    },
    {
      id: "mock-3",
      title: "雨季来信",
      coverUrl:
        "https://coreva-normal.trae.ai/api/ide/v1/text_to_image?prompt=romance%20anime%20cover%2C%20rain%20and%20umbrellas%2C%20soft%20pastel%20colors%2C%20clean%20composition%2C%20high%20detail%2C%20no%20text%2C%20no%20logo&image_size=portrait_4_3",
      startDate: "2026-04-12",
      updateDay: "不定时",
      currentEpisode: 12,
      totalEpisodes: 12,
      updatedAt: "2026-04-21T00:00:00.000Z",
    },
  ],
  history: [],
  tags: ["神作", "轻松向", "弃剧", "烂尾"],
};

export default function Home() {
  const [store, setStore] = useState<Store | null>(null);
  const [config, setConfig] = useState<{ tmdbApiKey: string; coversDir: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<"watching" | "history" | "settings">("watching");

  const [completionId, setCompletionId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<
    | {
        kind: "watching" | "history";
        id: string;
        status?: "completed" | "abandoned";
      }
    | null
  >(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewTags, setReviewTags] = useState<string[]>([]);
  const [reviewText, setReviewText] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [tagEditorOpen, setTagEditorOpen] = useState(false);
  const [tagEditorValue, setTagEditorValue] = useState("");
  const [isTagDeleteMode, setIsTagDeleteMode] = useState(false);
  const [isDeleteMode, setIsDeleteMode] = useState(false);

  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [addTitle, setAddTitle] = useState("");
  const [addTotalEpisodes, setAddTotalEpisodes] = useState("");
  const [addUpdateDay, setAddUpdateDay] = useState<UpdateDay>("不定时");
  const [addStartDate, setAddStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [addCoverPick, setAddCoverPick] = useState<{ file: File; fileUrl: string } | null>(null);
  const [addDraftId, setAddDraftId] = useState(() => crypto.randomUUID());
  const [addBangumiResults, setAddBangumiResults] = useState<
    {
      id: number;
      nameCn: string;
      name: string;
      year: string;
      date: string;
      posterThumbUrl: string;
    }[]
  >([]);
  const [addBangumiOpen, setAddBangumiOpen] = useState(false);
  const [addBangumiLoading, setAddBangumiLoading] = useState(false);
  const [addBangumiCover, setAddBangumiCover] = useState<{ fileName: string; coverUrl: string } | null>(null);
  const [addBangumiRemoteCoverUrl, setAddBangumiRemoteCoverUrl] = useState<string | null>(null);
  const [addSubmitting, setAddSubmitting] = useState(false);

  const pickImageFromInput = async () => {
    return new Promise<{ canceled: boolean; file?: File; fileUrl?: string }>((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          resolve({ canceled: true });
          return;
        }

        resolve({ canceled: false, file, fileUrl: URL.createObjectURL(file) });
      };
      input.click();
    });
  };

  useEffect(() => {
    let mounted = true;

    async function run() {
      try {
        setLoading(true);
        setError(null);

        if (window.animeTracker?.getStore) {
          const [s, c] = await Promise.all([
            window.animeTracker.getStore(),
            window.animeTracker.getConfig ? window.animeTracker.getConfig() : Promise.resolve(null),
          ]);
          if (mounted) {
            setStore(s);
            if (c) setConfig(c);
          }
        } else {
          setStore(MOCK_STORE);
        }
      } catch {
        if (mounted) {
          setError("读取本地数据失败（已回退到 Mock 数据）");
          setStore(MOCK_STORE);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    run();
    return () => {
      mounted = false;
    };
  }, []);

  const today = getTodayUpdateDay();

  const todayUpdates = useMemo(() => {
    if (!store) return [];
    return store.watching.filter((x) => x.updateDay === today && (x.status ?? "watching") !== "completed");
  }, [store, today]);

  const watchingList = useMemo(() => {
    const list = store?.watching ?? [];
    const order = ["风之旅人", "夜色协奏曲", "雨季来信"];
    const rank = new Map(order.map((t, i) => [t, i] as const));
    return [...list].sort((a, b) => {
      const ra = rank.get(a.title) ?? 999;
      const rb = rank.get(b.title) ?? 999;
      return ra - rb;
    });
  }, [store]);

  const visibleWatchingList = useMemo(
    () => watchingList.filter((x) => (x.status ?? "watching") !== "completed"),
    [watchingList],
  );

  const historyList = useMemo<HistoryItem[]>(() => {
    if (!store) return [];
    return Array.isArray(store.history) ? store.history : [];
  }, [store]);

  const completionItem = useMemo(() => {
    if (!store || !completionId) return null;
    return store.watching.find((x) => x.id === completionId) ?? null;
  }, [store, completionId]);

  const reviewSubjectTitle = useMemo(() => {
    if (!store || !reviewTarget) return null;
    if (reviewTarget.kind === "watching") {
      return store.watching.find((x) => x.id === reviewTarget.id)?.title ?? null;
    }
    return store.history.find((x) => x.id === reviewTarget.id)?.title ?? null;
  }, [store, reviewTarget]);

  const shouldPromptCompletion = (item: { currentEpisode: number; totalEpisodes: number; status?: string }) => {
    const total = Number(item.totalEpisodes ?? 12);
    const current = Number(item.currentEpisode ?? 0);
    return (item.status ?? "watching") !== "completed" && total > 0 && current === total;
  };

  const onToggleHistoryExpanded = (id: string) => {
    setExpandedHistory((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const onOpenFollowupReview = (id: string) => {
    setReviewTarget({ kind: "history", id });
    setReviewRating(0);
    setReviewTags([]);
    setReviewText("");
    setTagEditorOpen(false);
    setTagEditorValue("");
    setIsTagDeleteMode(false);
    setTab("history");
  };

  const onIncrement = async (id: string) => {
    if (!store) return;

    if (window.animeTracker?.incrementEpisode) {
      const next = await window.animeTracker.incrementEpisode(id);
      setStore(next);

      const item = next.watching.find((x) => x.id === id);
      if (item && shouldPromptCompletion(item)) setCompletionId(id);
      return;
    }

    const next = {
      ...store,
      watching: store.watching.map((x) => {
        if (x.id !== id) return x;
        const total = x.totalEpisodes || 12;
        const nextItem = {
          ...x,
          currentEpisode: Math.min((x.currentEpisode || 0) + 1, total),
          updatedAt: new Date().toISOString(),
        };
        return nextItem;
      }),
    };
    setStore(next);

    const item = next.watching.find((x) => x.id === id);
    if (item && shouldPromptCompletion(item)) setCompletionId(id);
  };

  const onDecrement = async (id: string) => {
    if (!store) return;

    if (window.animeTracker?.decrementEpisode) {
      const next = await window.animeTracker.decrementEpisode(id);
      setStore(next);
      return;
    }

    setStore({
      ...store,
      watching: store.watching.map((x) => {
        if (x.id !== id) return x;
        const total = x.totalEpisodes || 12;
        return {
          ...x,
          currentEpisode: Math.max(0, Math.min(total, (x.currentEpisode || 0) - 1)),
          updatedAt: new Date().toISOString(),
        };
      }),
    });
  };

  const onCompletionYes = async () => {
    if (!completionId || !store) return;

    setReviewTarget({ kind: "watching", id: completionId, status: "completed" });
    setCompletionId(null);
    setReviewRating(0);
    setReviewTags([]);
    setReviewText("");
    setTagEditorOpen(false);
    setTagEditorValue("");
    setIsTagDeleteMode(false);
  };

  const onCompletionNo = async () => {
    if (!completionId || !store) return;

    if (window.animeTracker?.extendTotalEpisodes) {
      const next = await window.animeTracker.extendTotalEpisodes(completionId, 12);
      setStore(next);
      setCompletionId(null);
      return;
    }

    setStore({
      ...store,
      watching: store.watching.map((x) =>
        x.id === completionId ? { ...x, totalEpisodes: (x.totalEpisodes || 12) + 12 } : x,
      ),
    });
    setCompletionId(null);
  };

  const onManualComplete = (id: string) => {
    setReviewTarget({ kind: "watching", id, status: "completed" });
    setReviewRating(0);
    setReviewTags([]);
    setReviewText("");
    setTagEditorOpen(false);
    setTagEditorValue("");
    setIsTagDeleteMode(false);
  };

  const onManualAbandon = (id: string) => {
    setReviewTarget({ kind: "watching", id, status: "abandoned" });
    setReviewRating(0);
    setReviewTags([]);
    setReviewText("");
    setTagEditorOpen(false);
    setTagEditorValue("");
    setIsTagDeleteMode(false);
  };

  const onToggleSelectTag = (tag: string) => {
    if (reviewTags.includes(tag)) {
      setReviewTags(reviewTags.filter((t) => t !== tag));
      return;
    }
    setReviewTags([...reviewTags, tag]);
  };

  const onAddGlobalTag = async (label: string) => {
    if (!store) return;
    const next = label.trim();
    if (!next) return;

    if (window.animeTracker?.addGlobalTag) {
      const s = await window.animeTracker.addGlobalTag(next);
      setStore(s);
      if (!reviewTags.includes(next)) setReviewTags([...reviewTags, next]);
      return;
    }

    const merged = Array.from(new Set([...(store.tags ?? []), next]));
    setStore({ ...store, tags: merged });
    if (!reviewTags.includes(next)) setReviewTags([...reviewTags, next]);
  };

  const onRemoveGlobalTag = async (label: string) => {
    if (!store) return;
    const target = label.trim();
    if (!target) return;

    if (window.animeTracker?.removeGlobalTag) {
      const s = await window.animeTracker.removeGlobalTag(target);
      setStore(s);
      setReviewTags((prev) => prev.filter((t) => t !== target));
      return;
    }

    setStore({ ...store, tags: (store.tags ?? []).filter((t) => t !== target) });
    setReviewTags((prev) => prev.filter((t) => t !== target));
  };

  const onReviewSave = async () => {
    if (!store || !reviewTarget) return;
    try {
      setReviewSubmitting(true);
      const rating = reviewRating || undefined;
      const tags = reviewTags;
      const content = reviewText.trim() || undefined;

      if (reviewTarget.kind === "watching") {
        if (window.animeTracker?.archiveWatchingItem) {
          const next = await window.animeTracker.archiveWatchingItem(reviewTarget.id, {
            rating,
            tags,
            review: content,
            status: reviewTarget.status ?? "completed",
          });
          setStore(next);
          setReviewTarget(null);
          setTab("history");
          return;
        }

        const item = store.watching.find((x) => x.id === reviewTarget.id);
        if (!item) return;
        const completedAt = new Date().toISOString();
        const entry = {
          timestamp: completedAt,
          rating,
          tags: tags.length > 0 ? tags : undefined,
          content,
        };
        const hasEntry = Boolean(entry.rating || (entry.tags?.length ?? 0) > 0 || entry.content);

        setStore({
          ...store,
          watching: store.watching.filter((x) => x.id !== reviewTarget.id),
          history: [
            {
              id: item.id,
              title: item.title,
              coverUrl: item.coverUrl,
              startDate: item.startDate,
              updateDay: item.updateDay,
              totalEpisodes: item.totalEpisodes || 12,
              completedAt,
              status: reviewTarget.status ?? "completed",
              reviews: hasEntry ? [entry] : [],
            },
            ...(store.history ?? []),
          ],
          tags: Array.from(new Set([...(store.tags ?? []), ...tags])),
        });
        setReviewTarget(null);
        setTab("history");
        return;
      }

      if (window.animeTracker?.addHistoryReview) {
        const next = await window.animeTracker.addHistoryReview(reviewTarget.id, {
          rating,
          tags,
          content,
        });
        setStore(next);
        setReviewTarget(null);
        setTab("history");
        return;
      }

      const idx = (store.history ?? []).findIndex((h) => h.id === reviewTarget.id);
      if (idx === -1) return;
      const now = new Date().toISOString();
      const entry = {
        timestamp: now,
        rating,
        tags: tags.length > 0 ? tags : undefined,
        content,
      };
      const hasEntry = Boolean(entry.rating || (entry.tags?.length ?? 0) > 0 || entry.content);
      if (!hasEntry) return;

      const nextHistory = [...(store.history ?? [])];
      nextHistory[idx] = {
        ...nextHistory[idx],
        reviews: [entry, ...(nextHistory[idx].reviews ?? [])],
      };
      setStore({
        ...store,
        history: nextHistory,
        tags: Array.from(new Set([...(store.tags ?? []), ...tags])),
      });
      setReviewTarget(null);
      setTab("history");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const onReviewSkip = async () => {
    if (!store || !reviewTarget) return;
    if (reviewTarget.kind === "history") {
      setReviewTarget(null);
      setReviewRating(0);
      setReviewTags([]);
      setReviewText("");
      setTagEditorOpen(false);
      setTagEditorValue("");
      setIsTagDeleteMode(false);
      return;
    }
    try {
      setReviewSubmitting(true);
      if (window.animeTracker?.archiveWatchingItem) {
        const next = await window.animeTracker.archiveWatchingItem(reviewTarget.id, {
          status: reviewTarget.status ?? "completed",
        });
        setStore(next);
        setReviewTarget(null);
        setTab("history");
        return;
      }
      const item = store.watching.find((x) => x.id === reviewTarget.id);
      if (!item) return;
      const completedAt = new Date().toISOString();
      setStore({
        ...store,
        watching: store.watching.filter((x) => x.id !== reviewTarget.id),
        history: [
          {
            id: item.id,
            title: item.title,
            coverUrl: item.coverUrl,
            startDate: item.startDate,
            updateDay: item.updateDay,
            totalEpisodes: item.totalEpisodes || 12,
            completedAt,
            status: reviewTarget.status ?? "completed",
            reviews: [],
          },
          ...(store.history ?? []),
        ],
      });
      setReviewTarget(null);
      setTab("history");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const onExportCsv = async () => {
    if (!store) return;
    if (window.animeTracker?.exportCsv) {
      await window.animeTracker.exportCsv();
      return;
    }

    const header = [
      "剧名",
      "状态",
      "当前集数",
      "总集数",
      "更新时间",
      "开追时间",
      "完结时间",
      "评分",
      "标签",
      "评价内容",
      "追评数",
    ].join(",");

    const esc = (v: unknown) => {
      const s = String(v ?? "");
      if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };

    const lines = [header];
    for (const w of store.watching) {
      lines.push(
        [
          esc(w.title),
          esc("追剧中"),
          esc(w.currentEpisode ?? 0),
          esc(w.totalEpisodes ?? 12),
          esc(w.updateDay ?? ""),
          esc(w.startDate ?? ""),
          "",
          "",
          "",
          "",
          "0",
        ].join(","),
      );
    }
    for (const h of store.history ?? []) {
      const reviews = Array.isArray(h.reviews) ? h.reviews : [];
      const latest = reviews[0];
      lines.push(
        [
          esc(h.title),
          esc("已完结"),
          "",
          esc(h.totalEpisodes ?? 12),
          esc(h.updateDay ?? ""),
          esc(h.startDate ?? ""),
          esc(h.completedAt ?? ""),
          esc(latest?.rating ?? ""),
          esc(Array.isArray(latest?.tags) ? latest.tags.join("|") : ""),
          esc(latest?.content ?? ""),
          esc(reviews.length),
        ].join(","),
      );
    }

    const blob = new Blob(["\uFEFF", lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "AnimeTracker.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const resetAddForm = () => {
    setAddTitle("");
    setAddTotalEpisodes("");
    setAddUpdateDay("不定时");
    setAddStartDate(new Date().toISOString().slice(0, 10));
    if (addCoverPick?.fileUrl) URL.revokeObjectURL(addCoverPick.fileUrl);
    setAddCoverPick(null);
    setAddBangumiResults([]);
    setAddBangumiOpen(false);
    setAddBangumiLoading(false);
    setAddBangumiCover(null);
    setAddBangumiRemoteCoverUrl(null);
    setAddDraftId(crypto.randomUUID());
  };

  const onAddSave = async () => {
    if (!store) return;
    const title = addTitle.trim();
    if (!title) return;

    const totalEpisodes = addTotalEpisodes.trim() ? Number(addTotalEpisodes.trim()) : undefined;

    const payload = {
      id: addDraftId,
      title,
      totalEpisodes: Number.isFinite(totalEpisodes) ? Math.max(1, totalEpisodes as number) : undefined,
      updateDay: addUpdateDay,
      startDate: addStartDate,
      coverData: addCoverPick
        ? {
            data: new Uint8Array(await addCoverPick.file.arrayBuffer()),
            ext: addCoverPick.file.name.split(".").pop(),
          }
        : undefined,
      coverFileName: !addCoverPick && addBangumiCover ? addBangumiCover.fileName : undefined,
      coverRemoteUrl:
        !addCoverPick && !addBangumiCover && addBangumiRemoteCoverUrl ? addBangumiRemoteCoverUrl : undefined,
    };

    try {
      setAddSubmitting(true);

      if (window.animeTracker?.addWatchingItem) {
        const next = await window.animeTracker.addWatchingItem(payload);
        setStore(next);
        setAddOpen(false);
        resetAddForm();
        return;
      }

      const next = {
        ...store,
        watching: [
          {
            id: crypto.randomUUID(),
            title: payload.title,
            coverUrl:
              "https://coreva-normal.trae.ai/api/ide/v1/text_to_image?prompt=modern%20anime%20cover%2C%20dark%20minimal%2C%20cinematic%20lighting%2C%20clean%20composition%2C%20high%20detail%2C%20no%20text%2C%20no%20logo&image_size=portrait_4_3",
            startDate: payload.startDate,
            updateDay: payload.updateDay,
            currentEpisode: 0,
            totalEpisodes: payload.totalEpisodes ?? 12,
            status: "watching" as const,
            updatedAt: new Date().toISOString(),
          },
          ...store.watching,
        ],
      };
      setStore(next);
      setAddOpen(false);
      resetAddForm();
    } finally {
      setAddSubmitting(false);
    }
  };

  const onChangeCoverWatching = async (id: string) => {
    if (!store) return;
    try {
      const r = await pickImageFromInput();
      if (r.canceled || !r.file) return;

      if (window.animeTracker?.setCoverForWatchingData) {
        const next = await window.animeTracker.setCoverForWatchingData(id, {
          data: new Uint8Array(await r.file.arrayBuffer()),
          ext: r.file.name.split(".").pop(),
        });
        setStore(next);
        return;
      }
    } catch {
      setError("更换封面失败");
    }
  };

  const onChangeCoverHistory = async (id: string) => {
    if (!store) return;
    try {
      const r = await pickImageFromInput();
      if (r.canceled || !r.file) return;

      if (window.animeTracker?.setCoverForHistoryData) {
        const next = await window.animeTracker.setCoverForHistoryData(id, {
          data: new Uint8Array(await r.file.arrayBuffer()),
          ext: r.file.name.split(".").pop(),
        });
        setStore(next);
        return;
      }
    } catch {
      setError("更换封面失败");
    }
  };

  const onDeleteAnime = async (id: string) => {
    if (!store) return;
    try {
      if (!window.animeTracker?.deleteAnime) {
        setError("当前环境不支持删除");
        return;
      }
      const res = await window.animeTracker.deleteAnime(id);
      if (!res || !res.deleted) return;
      setStore(res.store);
    } catch {
      setError("删除失败");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-col gap-6">
          <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-950">
                  <Film className="h-5 w-5 text-indigo-400" />
                </div>
                <div>
                  <div className="text-lg font-semibold tracking-tight">AnimeTracker</div>
                  <div className="mt-1 text-xs text-zinc-400">本地管理 · 进度追踪 · 历史归档</div>
                </div>
              </div>

              <div className="inline-flex w-fit rounded-2xl border border-zinc-800 bg-zinc-950/40 p-1">
                <button
                  type="button"
                  onClick={() => setTab("watching")}
                  className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                    tab === "watching" ? "bg-zinc-900 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  正在追剧
                </button>
                <button
                  type="button"
                  onClick={() => setTab("history")}
                  className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                    tab === "history" ? "bg-zinc-900 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  历史记录
                </button>
                <button
                  type="button"
                  onClick={() => setTab("settings")}
                  className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                    tab === "settings" ? "bg-zinc-900 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  设置
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:justify-end">
              <button
                type="button"
                onClick={onExportCsv}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
              >
                <Download className="h-4 w-4 text-indigo-400" />
                导出数据
              </button>

              <div className="hidden sm:block">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950/40 px-4 py-3 text-right">
                  <div className="text-xs text-zinc-400">今天</div>
                  <div className="mt-1 text-sm font-medium text-zinc-100">{today}</div>
                </div>
              </div>
            </div>
          </header>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-zinc-100">系统提醒</div>
                <div className="mt-1 text-xs text-zinc-400">
                  今天是{today}，
                  {todayUpdates.length > 0
                    ? `以下剧集有更新：${todayUpdates.map((x) => x.title).join("、")}`
                    : "暂无周更剧集"}
                </div>
              </div>
              {loading ? (
                <div className="inline-flex items-center gap-2 text-xs text-zinc-400">
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  加载中
                </div>
              ) : null}
            </div>

            {error ? <div className="mt-3 text-xs text-rose-300">{error}</div> : null}
          </div>

          {tab === "watching" ? (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="text-sm font-medium text-zinc-200">列表</div>
                  <button
                    type="button"
                    onClick={() => {
                      resetAddForm();
                      setAddOpen(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
                  >
                    <Plus className="h-4 w-4 text-indigo-400" />
                    + 添加剧集
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDeleteMode((v) => !v);
                      setAddOpen(false);
                    }}
                    className={
                      isDeleteMode
                        ? "inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-3 py-2 text-xs font-medium text-white transition hover:bg-indigo-400 active:scale-[0.99]"
                        : "inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
                    }
                  >
                    {isDeleteMode ? "退出删除" : "- 删除剧集"}
                  </button>
                </div>
                <div className="text-xs text-zinc-500">纵向排列 · 点击 ± 更新进度</div>
              </div>

              <div className="flex flex-col gap-4">
                {visibleWatchingList.map((item) => (
                  <WatchingCard
                    key={item.id}
                    item={item}
                    onIncrement={onIncrement}
                    onDecrement={onDecrement}
                    onComplete={onManualComplete}
                    onAbandon={onManualAbandon}
                    onChangeCover={onChangeCoverWatching}
                    deleteMode={isDeleteMode}
                    onDelete={onDeleteAnime}
                  />
                ))}
                {!store || visibleWatchingList.length === 0 ? (
                  <div className="flex h-[164px] w-full items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/30 text-sm text-zinc-500">
                    暂无数据
                  </div>
                ) : null}
              </div>
            </section>
          ) : tab === "history" ? (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <div className="text-sm font-medium text-zinc-200">历史记录</div>
                {isDeleteMode ? (
                  <button
                    type="button"
                    onClick={() => setIsDeleteMode(false)}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-3 py-2 text-xs font-medium text-white transition hover:bg-indigo-400 active:scale-[0.99]"
                  >
                    退出删除
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsDeleteMode(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
                  >
                    - 删除剧集
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-4">
                {historyList.map((item) => (
                  <HistoryCard
                    key={item.id}
                    item={item}
                    expanded={Boolean(expandedHistory[item.id])}
                    onToggle={() => onToggleHistoryExpanded(item.id)}
                    onAddReview={() => onOpenFollowupReview(item.id)}
                    onChangeCover={() => onChangeCoverHistory(item.id)}
                    deleteMode={isDeleteMode}
                    onDelete={() => onDeleteAnime(item.id)}
                  />
                ))}
                {!store || historyList.length === 0 ? (
                  <div className="flex h-[164px] w-full items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/30 text-sm text-zinc-500">
                    暂无历史记录
                  </div>
                ) : null}
              </div>
            </section>
          ) : (
            <section>
              <SettingsPanel
                config={config}
                onConfigChange={setConfig}
                onStoreChange={setStore}
                onError={(m) => setError(m)}
              />
            </section>
          )}

          <Dialog
            open={Boolean(completionItem)}
            title="恭喜看完！"
            description={completionItem ? `“${completionItem.title}”该剧集是否已完结？` : undefined}
            onClose={() => setCompletionId(null)}
          >
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onCompletionNo}
                className="inline-flex items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
              >
                否，继续追
              </button>
              <button
                type="button"
                onClick={onCompletionYes}
                className="inline-flex items-center justify-center rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400 active:scale-[0.99]"
              >
                是，已完结
              </button>
            </div>
          </Dialog>

          <Dialog
            open={Boolean(reviewTarget)}
            title={reviewTarget?.kind === "history" ? "写追评" : "完结评价"}
            description={
              reviewSubjectTitle
                ? `「${reviewSubjectTitle}」评分、标签和观后感均可选`
                : "评分、标签和观后感均可选"
            }
            onClose={() => {
              setReviewTarget(null);
              setIsTagDeleteMode(false);
              setTagEditorOpen(false);
              setTagEditorValue("");
            }}
          >
            <div className="space-y-5">
              <div>
                <div className="mb-2 text-xs font-medium text-zinc-300">星级评分</div>
                <StarsRating value={reviewRating} onChange={(n) => setReviewRating(n)} />
              </div>

              <div>
                <div className="mb-2 text-xs font-medium text-zinc-300">
                  全局标签池{isTagDeleteMode ? "（删除模式：点击标签删除）" : "（点击多选）"}
                </div>

                <div className="flex flex-wrap gap-2">
                  {(store?.tags ?? []).map((t) => {
                    const selected = reviewTags.includes(t);
                    const className = isTagDeleteMode
                      ? "rounded-full border border-rose-500/50 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-200 transition hover:bg-rose-500/15"
                      : selected
                        ? "rounded-full border border-indigo-500/60 bg-indigo-500/10 px-2.5 py-1 text-xs text-indigo-200"
                        : "rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900";
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          if (isTagDeleteMode) {
                            onRemoveGlobalTag(t);
                            return;
                          }
                          onToggleSelectTag(t);
                        }}
                        className={className}
                      >
                        {t}
                      </button>
                    );
                  })}

                  {!isTagDeleteMode && !tagEditorOpen ? (
                    <button
                      type="button"
                      onClick={() => setTagEditorOpen(true)}
                      className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-900"
                    >
                      <Plus className="h-3.5 w-3.5 text-indigo-400" />
                      + 新标签
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => {
                      if (isTagDeleteMode) {
                        setIsTagDeleteMode(false);
                        return;
                      }
                      setIsTagDeleteMode(true);
                      setTagEditorOpen(false);
                      setTagEditorValue("");
                    }}
                    className={
                      isTagDeleteMode
                        ? "inline-flex items-center gap-2 rounded-full bg-rose-500 px-3 py-1 text-xs font-medium text-white transition hover:bg-rose-400"
                        : "inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-900"
                    }
                  >
                    {isTagDeleteMode ? "完成" : "- 删除"}
                  </button>
                </div>

                {tagEditorOpen && !isTagDeleteMode ? (
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      value={tagEditorValue}
                      onChange={(e) => setTagEditorValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          onAddGlobalTag(tagEditorValue);
                          setTagEditorValue("");
                          setTagEditorOpen(false);
                        }
                      }}
                      className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-zinc-700"
                      placeholder="输入标签名"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onAddGlobalTag(tagEditorValue);
                        setTagEditorValue("");
                        setTagEditorOpen(false);
                      }}
                      className="inline-flex items-center justify-center rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400 active:scale-[0.99]"
                    >
                      添加
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTagEditorOpen(false);
                        setTagEditorValue("");
                      }}
                      className="inline-flex items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
                    >
                      取消
                    </button>
                  </div>
                ) : null}
              </div>

              <div>
                <div className="mb-2 text-xs font-medium text-zinc-300">观后感</div>
                <textarea
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  rows={4}
                  className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-zinc-700"
                  placeholder="写点感想（可选）"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onReviewSkip}
                  className="inline-flex items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
                  disabled={reviewSubmitting}
                >
                  暂不评价
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewTarget(null);
                      setIsTagDeleteMode(false);
                      setTagEditorOpen(false);
                      setTagEditorValue("");
                    }}
                    className="inline-flex items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
                    disabled={reviewSubmitting}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={onReviewSave}
                    className="inline-flex items-center justify-center rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={reviewSubmitting}
                  >
                    {reviewSubmitting
                      ? "保存中..."
                      : reviewTarget?.kind === "history"
                        ? "保存追评"
                        : "保存收录"}
                  </button>
                </div>
              </div>
            </div>
          </Dialog>

          <Dialog
            open={addOpen}
            title="添加剧集"
            description="填写基本信息后保存到本地 data.json"
            onClose={() => {
              setAddOpen(false);
              resetAddForm();
            }}
          >
            <div className="space-y-4">
              <div>
                <div className="mb-2 text-xs font-medium text-zinc-300">剧名（必填）</div>
                <div className="relative">
                  <div className="flex items-center gap-2">
                    <input
                      value={addTitle}
                      onChange={(e) => {
                        setAddTitle(e.target.value);
                        setAddBangumiOpen(false);
                      }}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none ring-0 placeholder:text-zinc-600 focus:border-zinc-700"
                      placeholder="例如：风之旅人"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const q = addTitle.trim();
                          if (!q) return;
                          if (!window.animeTracker?.bangumiSearchAnime) {
                            setError("Bangumi 搜索不可用");
                            return;
                          }
                          setAddBangumiLoading(true);
                          const list = await window.animeTracker.bangumiSearchAnime(q);
                          setAddBangumiResults(list);
                          setAddBangumiOpen(true);
                        } catch {
                          setError("Bangumi 搜索失败");
                        } finally {
                          setAddBangumiLoading(false);
                        }
                      }}
                      className="inline-flex flex-none items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
                    >
                      {addBangumiLoading ? "搜索中..." : "🔍 搜索"}
                    </button>
                  </div>

                  {addBangumiOpen && addBangumiResults.length > 0 ? (
                    <div className="absolute left-0 right-0 top-full z-[999] mt-2 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
                      <div className="max-h-72 overflow-y-auto p-1">
                        {addBangumiResults.map((x) => {
                          const title = x.nameCn || x.name;
                          const subtitle = x.date || (x.year ? `${x.year}` : "");
                          return (
                            <button
                              key={x.id}
                              type="button"
                              onClick={async () => {
                                try {
                                  setAddBangumiOpen(false);
                                  if (!window.animeTracker?.bangumiGetAnimeDetails) return;
                                  const detail = await window.animeTracker.bangumiGetAnimeDetails(x.id);
                                  const nextTitle = detail.nameCn || detail.name;
                                  if (nextTitle) setAddTitle(nextTitle);
                                  if (detail.totalEpisodes > 0) setAddTotalEpisodes(String(detail.totalEpisodes));

                                  const mapWeekday = (n: number): UpdateDay => {
                                    switch (n) {
                                      case 1:
                                        return "周一";
                                      case 2:
                                        return "周二";
                                      case 3:
                                        return "周三";
                                      case 4:
                                        return "周四";
                                      case 5:
                                        return "周五";
                                      case 6:
                                        return "周六";
                                      case 7:
                                        return "周日";
                                      default:
                                        return "不定时";
                                    }
                                  };

                                  if (detail.airWeekday >= 1 && detail.airWeekday <= 7) {
                                    setAddUpdateDay(mapWeekday(detail.airWeekday));
                                  }

                                  const posterUrl = String(detail.posterUrl ?? "").trim();
                                  setAddBangumiRemoteCoverUrl(posterUrl || null);
                                  if (posterUrl && window.animeTracker?.bangumiPrefetchCover) {
                                    const r = await window.animeTracker.bangumiPrefetchCover(addDraftId, posterUrl);
                                    if (r.ok && r.fileName && r.coverUrl) {
                                      setAddBangumiCover({ fileName: r.fileName, coverUrl: r.coverUrl });
                                    }
                                  }
                                } catch {
                                  setError("获取 Bangumi 详情失败");
                                }
                              }}
                              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-zinc-900"
                            >
                              <div className="h-12 w-9 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
                                {x.posterThumbUrl ? (
                                  <img
                                    src={x.posterThumbUrl}
                                    alt="poster"
                                    className="h-full w-full object-cover"
                                    draggable={false}
                                  />
                                ) : null}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm text-zinc-100">{title}</div>
                                <div className="mt-0.5 text-xs text-zinc-500">{subtitle}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-medium text-zinc-300">封面（可选）</div>
                <div className="flex items-center gap-3">
                  <div className="relative h-[88px] w-[64px] overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
                    {addCoverPick ? (
                      <img
                        src={addCoverPick.fileUrl}
                        alt="封面预览"
                        className="h-full w-full object-cover"
                        draggable={false}
                      />
                    ) : addBangumiCover ? (
                      <img
                        src={addBangumiCover.coverUrl}
                        alt="封面预览"
                        className="h-full w-full object-cover"
                        draggable={false}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-zinc-500">
                        预览
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const r = await pickImageFromInput();
                          if (r.canceled || !r.file || !r.fileUrl) return;
                          if (addCoverPick?.fileUrl) URL.revokeObjectURL(addCoverPick.fileUrl);
                          setAddCoverPick({ file: r.file, fileUrl: r.fileUrl });
                          setAddBangumiCover(null);
                          setAddBangumiRemoteCoverUrl(null);
                        } catch {
                          setError("选择封面失败");
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
                    >
                      <Plus className="h-4 w-4 text-indigo-400" />
                      上传封面
                    </button>

                    {addCoverPick ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (addCoverPick.fileUrl) URL.revokeObjectURL(addCoverPick.fileUrl);
                          setAddCoverPick(null);
                        }}
                        className="text-xs text-zinc-400 transition hover:text-zinc-200"
                      >
                        清除
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-2 text-xs font-medium text-zinc-300">总集数（可选）</div>
                  <input
                    inputMode="numeric"
                    value={addTotalEpisodes}
                    onChange={(e) => setAddTotalEpisodes(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none ring-0 placeholder:text-zinc-600 focus:border-zinc-700"
                    placeholder="留空默认 12"
                  />
                </div>

                <div>
                  <div className="mb-2 text-xs font-medium text-zinc-300">更新时间</div>
                  <select
                    value={addUpdateDay}
                    onChange={(e) => setAddUpdateDay(e.target.value as UpdateDay)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none ring-0 focus:border-zinc-700"
                  >
                    {[
                      "周一",
                      "周二",
                      "周三",
                      "周四",
                      "周五",
                      "周六",
                      "周日",
                      "不定时",
                    ].map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-medium text-zinc-300">开追时间</div>
                <input
                  type="date"
                  value={addStartDate}
                  onChange={(e) => setAddStartDate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none ring-0 focus:border-zinc-700"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAddOpen(false);
                    resetAddForm();
                  }}
                  className="inline-flex items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-900 active:scale-[0.99]"
                  disabled={addSubmitting}
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={onAddSave}
                  className="inline-flex items-center justify-center rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={addSubmitting || addTitle.trim().length === 0}
                >
                  {addSubmitting ? "保存中..." : "保存"}
                </button>
              </div>
            </div>
          </Dialog>
        </div>
      </div>
    </div>
  );
}
