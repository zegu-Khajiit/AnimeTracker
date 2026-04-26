import { app } from "electron";
import axios from "axios";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const DEFAULT_STORE = {
  watching: [],
  history: [],
  tags: [],
};

const DEFAULT_COVER_URL =
  "https://coreva-normal.trae.ai/api/ide/v1/text_to_image?prompt=modern%20anime%20cover%2C%20dark%20minimal%2C%20cinematic%20lighting%2C%20clean%20composition%2C%20high%20detail%2C%20no%20text%2C%20no%20logo&image_size=portrait_4_3";

const DEFAULT_CONFIG = {
  tmdbApiKey: "",
  coversDir: "",
};

const BANGUMI_UA = "MyAnimeTracker/1.0 (khajiit@foxmail.com)";

function getDefaultCoversDir() {
  return path.join(app.getPath("userData"), "covers");
}

function normalizeCoverRel(input) {
  const raw = String(input ?? "");
  if (!raw) return "";
  const trimmed = raw.trim().replace(/\\/g, "/");
  const withoutPrefix = trimmed.startsWith("covers/") ? trimmed.slice("covers/".length) : trimmed;
  const basename = path.posix.basename(withoutPrefix);
  const safe = basename.replace(/^\/+/, "");
  if (!safe || safe.includes("..")) return "";
  return safe;
}

function normalizeTags(input) {
  if (!Array.isArray(input)) return [];
  return input
    .map((t) => String(t ?? "").trim())
    .filter(Boolean)
    .slice(0, 50);
}

function mergeTags(existing, nextTags) {
  const base = normalizeTags(existing);
  const add = normalizeTags(nextTags);
  const set = new Set(base);
  for (const t of add) set.add(t);
  return Array.from(set);
}

function normalizeReviewEntry(input, fallbackTimestamp) {
  const timestamp = String(input?.timestamp ?? fallbackTimestamp ?? new Date().toISOString());
  const ratingRaw = input?.rating;
  const rating =
    ratingRaw === undefined || ratingRaw === null || ratingRaw === "" ? undefined : Number(ratingRaw);
  const content = input?.content === undefined || input?.content === null ? undefined : String(input.content);
  const tags = normalizeTags(input?.tags);

  return {
    timestamp,
    rating: Number.isFinite(rating) ? Math.max(1, Math.min(5, rating)) : undefined,
    tags: tags.length > 0 ? tags : undefined,
    content: content?.trim() ? content.trim() : undefined,
  };
}

function normalizeHistoryItem(item) {
  const completedAt = String(item?.completedAt ?? item?.updatedAt ?? new Date().toISOString());
  const statusRaw = String(item?.status ?? "completed");
  const status = statusRaw === "abandoned" ? "abandoned" : "completed";
  let reviews = Array.isArray(item?.reviews) ? item.reviews : null;

  if (!reviews) {
    const legacyTags = normalizeTags(item?.tags);
    const legacyRatingRaw = item?.rating;
    const legacyRating =
      legacyRatingRaw === undefined || legacyRatingRaw === null || legacyRatingRaw === ""
        ? undefined
        : Number(legacyRatingRaw);
    const legacyContent = item?.review === undefined || item?.review === null ? undefined : String(item.review);

    if (legacyTags.length > 0 || legacyContent?.trim() || Number.isFinite(legacyRating)) {
      reviews = [
        normalizeReviewEntry(
          {
            timestamp: completedAt,
            rating: Number.isFinite(legacyRating) ? legacyRating : undefined,
            tags: legacyTags,
            content: legacyContent,
          },
          completedAt,
        ),
      ];
    } else {
      reviews = [];
    }
  } else {
    reviews = reviews
      .filter((r) => r && typeof r === "object")
      .map((r) => normalizeReviewEntry(r, completedAt));
  }

  return {
    id: String(item?.id ?? ""),
    title: String(item?.title ?? ""),
    coverUrl: String(item?.coverUrl ?? ""),
    cover: typeof item?.cover === "string" ? normalizeCoverRel(item.cover) || undefined : undefined,
    startDate: String(item?.startDate ?? ""),
    updateDay: String(item?.updateDay ?? "不定时"),
    totalEpisodes: Number(item?.totalEpisodes ?? 12),
    completedAt,
    status,
    reviews,
  };
}

function normalizeStore(input) {
  const store = input && typeof input === "object" ? input : { ...DEFAULT_STORE };
  let changed = false;

  const tags = normalizeTags(store.tags);
  if (tags.length !== (Array.isArray(store.tags) ? store.tags.length : 0)) changed = true;

  const historyRaw = Array.isArray(store.history) ? store.history : [];
  const normalizedHistory = historyRaw.map((h) => normalizeHistoryItem(h));
  if (normalizedHistory.length !== historyRaw.length) changed = true;
  for (let i = 0; i < historyRaw.length; i += 1) {
    const rawItem = historyRaw[i];
    const normItem = normalizedHistory[i];
    if (!rawItem || !normItem) continue;
    if (typeof rawItem.cover === "string" && normalizeCoverRel(rawItem.cover) !== rawItem.cover) changed = true;
    if (rawItem.status === undefined && normItem.status) changed = true;
  }

  const watchingRaw = Array.isArray(store.watching) ? store.watching : [];
  const migrated = moveCompletedWatchingIntoHistory({
    ...store,
    watching: watchingRaw,
    history: normalizedHistory,
    tags,
  });
  if (migrated.changed) changed = true;

  const mergedTags = mergeTags(migrated.store.tags, migrated.store.history.flatMap((h) => h.reviews.flatMap((r) => r.tags ?? [])));
  if (mergedTags.length !== migrated.store.tags.length) changed = true;

  const normalizedWatching = (Array.isArray(migrated.store.watching) ? migrated.store.watching : []).map((w) => {
    const cover = typeof w?.cover === "string" ? normalizeCoverRel(w.cover) || undefined : undefined;
    const statusRaw = String(w?.status ?? "watching");
    const status = statusRaw === "completed" || statusRaw === "abandoned" ? statusRaw : "watching";
    if (cover !== w?.cover || status !== w?.status) changed = true;
    return {
      ...w,
      cover,
      status,
    };
  });

  return {
    store: {
      ...migrated.store,
      tags: mergedTags,
      history: migrated.store.history.map((h) => normalizeHistoryItem(h)),
      watching: normalizedWatching,
    },
    changed,
  };
}

function moveCompletedWatchingIntoHistory(store) {
  const watching = Array.isArray(store?.watching) ? store.watching : [];
  const history = Array.isArray(store?.history) ? store.history : [];
  let changed = false;

  const remaining = [];
  for (const item of watching) {
    if (!item || typeof item !== "object") continue;
    if ((item.status ?? "watching") !== "completed") {
      remaining.push(item);
      continue;
    }

    const completedAt = String(item.completedAt || item.updatedAt || new Date().toISOString());
    const legacyTags = normalizeTags(item.tags);
    const legacyRatingRaw = item.rating;
    const legacyRating =
      legacyRatingRaw === undefined || legacyRatingRaw === null || legacyRatingRaw === ""
        ? undefined
        : Number(legacyRatingRaw);
    const legacyContent = item.review === undefined || item.review === null ? undefined : String(item.review);
    const reviews =
      legacyTags.length > 0 || legacyContent?.trim() || Number.isFinite(legacyRating)
        ? [
            normalizeReviewEntry(
              {
                timestamp: completedAt,
                rating: Number.isFinite(legacyRating) ? legacyRating : undefined,
                tags: legacyTags,
                content: legacyContent,
              },
              completedAt,
            ),
          ]
        : [];
    history.unshift({
      id: String(item.id),
      title: String(item.title ?? ""),
      coverUrl: typeof item?.cover === "string" ? undefined : String(item.coverUrl ?? ""),
      cover: typeof item?.cover === "string" ? normalizeCoverRel(item.cover) || undefined : undefined,
      startDate: String(item.startDate ?? ""),
      updateDay: String(item.updateDay ?? "不定时"),
      totalEpisodes: Number(item.totalEpisodes ?? 12),
      completedAt,
      status: "completed",
      reviews,
    });
    changed = true;
  }

  if (!changed) return { store, changed };
  return {
    store: {
      ...store,
      watching: remaining,
      history,
      tags: mergeTags(store.tags, history.flatMap((h) => h?.reviews?.flatMap((r) => r?.tags ?? []) ?? [])),
    },
    changed,
  };
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function ensureStoreFile() {
  const userDataPath = app.getPath("userData");
  const storePath = path.join(userDataPath, "data.json");

  if (await exists(storePath)) return storePath;

  const cwdSeed = path.join(process.cwd(), "data.json");
  if (await exists(cwdSeed)) {
    await fs.mkdir(path.dirname(storePath), { recursive: true });
    await fs.copyFile(cwdSeed, storePath);
    return storePath;
  }

  await fs.mkdir(path.dirname(storePath), { recursive: true });
  await writeJsonAtomic(storePath, DEFAULT_STORE);
  return storePath;
}

async function ensureConfigFile() {
  const userDataPath = app.getPath("userData");
  const configPath = path.join(userDataPath, "config.json");

  if (await exists(configPath)) return configPath;
  await fs.mkdir(path.dirname(configPath), { recursive: true });
  const initial = {
    ...DEFAULT_CONFIG,
    coversDir: path.join(userDataPath, "covers"),
  };
  await writeJsonAtomic(configPath, initial);
  return configPath;
}

async function readConfigSafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    const coversDirRaw = String(parsed?.coversDir ?? "").trim();
    const coversDir = coversDirRaw || getDefaultCoversDir();
    const config = {
      tmdbApiKey: String(parsed?.tmdbApiKey ?? ""),
      coversDir,
    };
    if (!coversDirRaw) {
      try {
        await writeJsonAtomic(filePath, {
          ...DEFAULT_CONFIG,
          ...parsed,
          coversDir,
        });
      } catch {
        // ignore
      }
    }
    return config;
  } catch {
    const coversDir = getDefaultCoversDir();
    const config = {
      tmdbApiKey: "",
      coversDir,
    };
    try {
      await writeJsonAtomic(filePath, {
        ...DEFAULT_CONFIG,
        coversDir,
      });
    } catch {
      // ignore
    }
    return config;
  }
}

export async function getConfig() {
  const configPath = await ensureConfigFile();
  return readConfigSafe(configPath);
}

export async function setTmdbApiKey(nextKey) {
  return withWriteLock(async () => {
    const configPath = await ensureConfigFile();
    const current = await readConfigSafe(configPath);
    const next = String(nextKey ?? "").trim();
    const updated = {
      ...current,
      tmdbApiKey: next,
    };
    await writeJsonAtomic(configPath, updated);
    return updated;
  });
}

async function moveFileAcrossDevices(from, to) {
  try {
    await fs.rename(from, to);
  } catch {
    await fs.copyFile(from, to);
    await fs.unlink(from);
  }
}

export async function setCoversDir(nextDir, options) {
  return withWriteLock(async () => {
    const configPath = await ensureConfigFile();
    const current = await readConfigSafe(configPath);
    const next = String(nextDir ?? "").trim();
    if (!next) return current;
    if (path.resolve(next) === path.resolve(current.coversDir)) return current;

    const prevDir = current.coversDir;

    await fs.mkdir(next, { recursive: true });

    if (options?.migrate) {
      try {
        if (await exists(current.coversDir)) {
          const entries = await fs.readdir(current.coversDir, { withFileTypes: true });
          for (const e of entries) {
            if (!e.isFile()) continue;
            const from = path.join(current.coversDir, e.name);
            const to = path.join(next, e.name);
            await moveFileAcrossDevices(from, to);
          }
        }
      } catch {
        // ignore
      }
    }

    const updated = {
      ...current,
      coversDir: next,
    };
    await writeJsonAtomic(configPath, updated);

    const storePath = await ensureStoreFile();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const store = normalized.store;
    let storeChanged = Boolean(normalized.changed);

    const moveAbsoluteCover = (cover) => {
      const c = String(cover ?? "").trim();
      if (!c) return c;
      if (!path.isAbsolute(c)) return c;
      const prev = path.resolve(prevDir);
      const abs = path.resolve(c);
      if (process.platform === "win32") {
        const prevLower = prev.toLowerCase();
        const absLower = abs.toLowerCase();
        if (!absLower.startsWith(prevLower + path.sep) && absLower !== prevLower) return c;
      } else {
        if (!abs.startsWith(prev + path.sep) && abs !== prev) return c;
      }
      return path.join(next, path.basename(abs));
    };

    for (const item of store.watching ?? []) {
      if (!item) continue;
      const nextCover = moveAbsoluteCover(item.cover);
      if (nextCover !== item.cover) {
        item.cover = nextCover;
        storeChanged = true;
      }
    }
    for (const item of store.history ?? []) {
      if (!item) continue;
      const nextCover = moveAbsoluteCover(item.cover);
      if (nextCover !== item.cover) {
        item.cover = nextCover;
        storeChanged = true;
      }
    }

    if (storeChanged) await writeJsonAtomic(storePath, store);

    return updated;
  });
}

async function ensureCoversDir(coversDir) {
  let dir = String(coversDir ?? "").trim();
  if (!dir) dir = getDefaultCoversDir();
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

function getCoverFileNameFromSource(id, sourcePath) {
  const rawExt = path.extname(String(sourcePath ?? "")).toLowerCase();
  const allowed = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
  const ext = allowed.has(rawExt) ? rawExt : ".jpg";
  return `${id}${ext}`;
}

async function copyCoverFile(coversDir, id, sourcePath) {
  await ensureCoversDir(coversDir);
  const fileName = getCoverFileNameFromSource(id, sourcePath);
  const destPath = path.join(coversDir, fileName);
  await fs.copyFile(sourcePath, destPath);
  return fileName;
}

function getCoverFileNameFromExt(id, ext) {
  const rawExt = String(ext ?? "").trim().toLowerCase();
  const normalized = rawExt.startsWith(".") ? rawExt : rawExt ? `.${rawExt}` : "";
  const allowed = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
  const safeExt = allowed.has(normalized) ? normalized : ".jpg";
  return `${id}${safeExt}`;
}

async function writeCoverDataAtomic(coversDir, id, data, ext) {
  await ensureCoversDir(coversDir);
  const fileName = getCoverFileNameFromExt(id, ext);
  const destPath = path.join(coversDir, fileName);
  const tmpPath = `${destPath}.tmp`;
  const buf = Buffer.from(data);
  await fs.writeFile(tmpPath, buf);
  await fs.rename(tmpPath, destPath);
  return fileName;
}

function inferImageExt(contentType, url) {
  const ct = String(contentType ?? "").toLowerCase();
  if (ct.includes("image/jpeg")) return ".jpg";
  if (ct.includes("image/png")) return ".png";
  if (ct.includes("image/webp")) return ".webp";
  if (ct.includes("image/gif")) return ".gif";
  const rawExt = path.extname(String(url ?? "").split("?")[0]).toLowerCase();
  const allowed = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
  if (allowed.has(rawExt)) return rawExt === ".jpeg" ? ".jpg" : rawExt;
  return ".jpg";
}

async function downloadCoverFromUrlAtomic(coversDir, id, url) {
  await ensureCoversDir(coversDir);
  const res = await axios.get(url, {
    responseType: "stream",
    headers: {
      "User-Agent": BANGUMI_UA,
    },
  });
  const ext = inferImageExt(res.headers?.["content-type"], url);
  const fileName = `${id}${ext}`;
  const destPath = path.join(coversDir, fileName);
  const tmpPath = `${destPath}.tmp`;

  await new Promise((resolve, reject) => {
    const writer = fsSync.createWriteStream(tmpPath);
    res.data.pipe(writer);
    writer.on("finish", resolve);
    writer.on("error", reject);
  });

  await fs.rename(tmpPath, destPath);
  return fileName;
}

export async function downloadCoverForDraft(id, url) {
  const config = await getConfig();
  const coversDir = await ensureCoversDir(config.coversDir);
  return downloadCoverFromUrlAtomic(coversDir, id, url);
}

function toLocalUrl(absPath) {
  const normalized = String(absPath ?? "").replace(/\\/g, "/");
  return normalized ? `local:///${encodeURI(normalized)}` : "";
}

function enhanceStoreForRenderer(store, coversDir) {
  const watching = Array.isArray(store?.watching) ? store.watching : [];
  const history = Array.isArray(store?.history) ? store.history : [];
  const baseDir = String(coversDir ?? "").trim();
  const cacheBust = baseDir ? `?t=${encodeURIComponent(baseDir)}` : "";
  return {
    ...store,
    watching: watching.map((x) => {
      const cover = typeof x?.cover === "string" ? x.cover : undefined;
      const resolvedAbs = cover
        ? path.isAbsolute(cover)
          ? cover
          : baseDir
            ? path.join(baseDir, normalizeCoverRel(cover))
            : ""
        : "";
      const coverUrl = cover
        ? `${toLocalUrl(resolvedAbs)}${cacheBust}`
        : String(x?.coverUrl ?? "") || DEFAULT_COVER_URL;
      return {
        ...x,
        cover,
        coverUrl,
      };
    }),
    history: history.map((x) => {
      const cover = typeof x?.cover === "string" ? x.cover : undefined;
      const resolvedAbs = cover
        ? path.isAbsolute(cover)
          ? cover
          : baseDir
            ? path.join(baseDir, normalizeCoverRel(cover))
            : ""
        : "";
      const coverUrl = cover
        ? `${toLocalUrl(resolvedAbs)}${cacheBust}`
        : String(x?.coverUrl ?? "") || DEFAULT_COVER_URL;
      return {
        ...x,
        cover,
        coverUrl,
      };
    }),
  };
}

async function readJsonSafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_STORE };
    return {
      watching: Array.isArray(parsed.watching) ? parsed.watching : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    };
  } catch {
    return { ...DEFAULT_STORE };
  }
}

async function writeJsonAtomic(filePath, value) {
  const tmpPath = `${filePath}.tmp`;
  const data = JSON.stringify(value, null, 2);
  await fs.writeFile(tmpPath, data, "utf-8");
  await fs.rename(tmpPath, filePath);
}

let writeLock = Promise.resolve();

function withWriteLock(fn) {
  const next = writeLock.then(fn, fn);
  writeLock = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function getStore() {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    if (normalized.changed) await writeJsonAtomic(storePath, normalized.store);
    return enhanceStoreForRenderer(normalized.store, config.coversDir);
  });
}

export async function incrementEpisode(id) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.watching.findIndex((x) => x && x.id === id);
    if (idx === -1) return nextStore;

    const item = nextStore.watching[idx];
    const currentEpisode = Number(item.currentEpisode ?? 0);
    const totalEpisodes = Number(item.totalEpisodes ?? 12);
    const nextCurrent = Math.min(currentEpisode + 1, totalEpisodes);

    nextStore.watching[idx] = {
      ...item,
      currentEpisode: nextCurrent,
      updatedAt: new Date().toISOString(),
      lastWatchedAt: new Date().toISOString(),
    };

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, config.coversDir);
  });
}

export async function decrementEpisode(id) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.watching.findIndex((x) => x && x.id === id);
    if (idx === -1) return nextStore;

    const item = nextStore.watching[idx];
    const currentEpisode = Number(item.currentEpisode ?? 0);
    const totalEpisodes = Number(item.totalEpisodes ?? 12);
    const nextCurrent = Math.max(0, Math.min(totalEpisodes, currentEpisode - 1));

    nextStore.watching[idx] = {
      ...item,
      currentEpisode: nextCurrent,
      updatedAt: new Date().toISOString(),
      lastWatchedAt: new Date().toISOString(),
    };

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, config.coversDir);
  });
}

export async function setWatchingStatus(id, status) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.watching.findIndex((x) => x && x.id === id);
    if (idx === -1) return nextStore;

    const item = nextStore.watching[idx];
    nextStore.watching[idx] = {
      ...item,
      status,
      updatedAt: new Date().toISOString(),
    };

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, config.coversDir);
  });
}

export async function extendTotalEpisodes(id, delta) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.watching.findIndex((x) => x && x.id === id);
    if (idx === -1) return nextStore;

    const item = nextStore.watching[idx];
    const baseTotal = Number(item.totalEpisodes ?? 12);
    const inc = Number(delta ?? 12);
    const nextTotal = Math.max(1, baseTotal + (Number.isFinite(inc) ? inc : 12));

    nextStore.watching[idx] = {
      ...item,
      totalEpisodes: nextTotal,
      updatedAt: new Date().toISOString(),
    };

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, config.coversDir);
  });
}

export async function archiveWatchingItem(id, input) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.watching.findIndex((x) => x && x.id === id);
    if (idx === -1) return nextStore;

    const item = nextStore.watching[idx];
    const completedAt = new Date().toISOString();
    const status = String(input?.status ?? "completed") === "abandoned" ? "abandoned" : "completed";
    const entry = normalizeReviewEntry(
      {
        timestamp: completedAt,
        rating: input?.rating,
        tags: input?.tags,
        content: input?.review,
      },
      completedAt,
    );
    const hasEntry = Boolean(entry.rating || (entry.tags?.length ?? 0) > 0 || entry.content);

    nextStore.watching.splice(idx, 1);
    nextStore.history.unshift({
      id: String(item.id),
      title: String(item.title ?? ""),
      coverUrl: typeof item?.cover === "string" ? undefined : String(item.coverUrl ?? ""),
      cover: typeof item?.cover === "string" ? item.cover : undefined,
      startDate: String(item.startDate ?? ""),
      updateDay: String(item.updateDay ?? "不定时"),
      totalEpisodes: Number(item.totalEpisodes ?? 12),
      completedAt,
      status,
      reviews: hasEntry ? [entry] : [],
    });

    nextStore.tags = mergeTags(nextStore.tags, hasEntry ? entry.tags ?? [] : []);

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, config.coversDir);
  });
}

export async function addHistoryReview(id, input) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.history.findIndex((x) => x && x.id === id);
    if (idx === -1) return nextStore;

    const now = new Date().toISOString();
    const entry = normalizeReviewEntry(
      {
        timestamp: now,
        rating: input?.rating,
        tags: input?.tags,
        content: input?.content,
      },
      now,
    );
    const hasEntry = Boolean(entry.rating || (entry.tags?.length ?? 0) > 0 || entry.content);
    if (!hasEntry) return nextStore;

    const item = nextStore.history[idx];
    const nextReviews = Array.isArray(item.reviews) ? [entry, ...item.reviews] : [entry];
    nextStore.history[idx] = {
      ...item,
      reviews: nextReviews,
    };

    nextStore.tags = mergeTags(nextStore.tags, entry.tags ?? []);
    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, config.coversDir);
  });
}

export async function addGlobalTag(label) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;
    const next = String(label ?? "").trim();
    if (!next) return nextStore;
    nextStore.tags = mergeTags(nextStore.tags, [next]);
    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, config.coversDir);
  });
}

export async function removeGlobalTag(label) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;
    const target = String(label ?? "").trim();
    if (!target) return nextStore;
    nextStore.tags = normalizeTags(nextStore.tags).filter((t) => t !== target);
    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, config.coversDir);
  });
}

export async function addWatchingItem(input) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const coversDir = config.coversDir;
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const title = String(input?.title ?? "").trim();
    if (!title) return nextStore;

    const totalEpisodesRaw = input?.totalEpisodes;
    const totalEpisodes =
      totalEpisodesRaw === undefined || totalEpisodesRaw === null || totalEpisodesRaw === ""
        ? 12
        : Math.max(1, Number(totalEpisodesRaw));

    const updateDay = String(input?.updateDay ?? "不定时");
    const startDate = String(input?.startDate ?? "").trim();
    const coverSourcePath = String(input?.coverSourcePath ?? "").trim();
    const coverData = input?.coverData;
    const coverRemoteUrl = String(input?.coverRemoteUrl ?? "").trim();
    const coverFileName = normalizeCoverRel(input?.coverFileName);
    const coverUrl = String(input?.coverUrl ?? "").trim() || DEFAULT_COVER_URL;

    const inputId = String(input?.id ?? "").trim();
    const id = inputId || randomUUID();
    const cover = coverData?.data
      ? await writeCoverDataAtomic(coversDir, id, coverData.data, coverData.ext)
      : coverFileName
        ? coverFileName
      : coverRemoteUrl
        ? await downloadCoverFromUrlAtomic(coversDir, id, coverRemoteUrl)
      : coverSourcePath
        ? await copyCoverFile(coversDir, id, coverSourcePath)
        : undefined;

    nextStore.watching.unshift({
      id,
      title,
      coverUrl: cover ? undefined : coverUrl,
      cover,
      startDate: startDate || new Date().toISOString().slice(0, 10),
      updateDay,
      currentEpisode: 0,
      totalEpisodes: Number.isFinite(totalEpisodes) ? totalEpisodes : 12,
      status: "watching",
      updatedAt: new Date().toISOString(),
    });

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, coversDir);
  });
}

export async function setCoverForWatching(id, sourcePath) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const coversDir = config.coversDir;
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.watching.findIndex((x) => x && x.id === id);
    if (idx === -1) return enhanceStoreForRenderer(nextStore, coversDir);

    const item = nextStore.watching[idx];
    const prevCover = normalizeCoverRel(item?.cover);
    if (prevCover) {
      try {
        await fs.unlink(path.join(coversDir, prevCover));
      } catch {
        
      }
    }

    const rel = await copyCoverFile(coversDir, id, sourcePath);
    nextStore.watching[idx] = {
      ...item,
      cover: rel,
      coverUrl: undefined,
      updatedAt: new Date().toISOString(),
    };

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, coversDir);
  });
}

export async function setCoverForWatchingData(id, payload) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const coversDir = config.coversDir;
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.watching.findIndex((x) => x && x.id === id);
    if (idx === -1) return enhanceStoreForRenderer(nextStore, coversDir);

    const item = nextStore.watching[idx];
    const prevCover = normalizeCoverRel(item?.cover);
    if (prevCover) {
      try {
        await fs.unlink(path.join(coversDir, prevCover));
      } catch {
        
      }
    }

    const rel = await writeCoverDataAtomic(coversDir, id, payload.data, payload.ext);
    nextStore.watching[idx] = {
      ...item,
      cover: rel,
      coverUrl: undefined,
      updatedAt: new Date().toISOString(),
    };

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, coversDir);
  });
}

export async function setCoverForHistory(id, sourcePath) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const coversDir = config.coversDir;
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.history.findIndex((x) => x && x.id === id);
    if (idx === -1) return enhanceStoreForRenderer(nextStore, coversDir);

    const item = nextStore.history[idx];
    const prevCover = normalizeCoverRel(item?.cover);
    if (prevCover) {
      try {
        await fs.unlink(path.join(coversDir, prevCover));
      } catch {
        
      }
    }

    const rel = await copyCoverFile(coversDir, id, sourcePath);
    nextStore.history[idx] = {
      ...item,
      cover: rel,
      coverUrl: undefined,
    };

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, coversDir);
  });
}

export async function setCoverForHistoryData(id, payload) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const coversDir = config.coversDir;
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const idx = nextStore.history.findIndex((x) => x && x.id === id);
    if (idx === -1) return enhanceStoreForRenderer(nextStore, coversDir);

    const item = nextStore.history[idx];
    const prevCover = normalizeCoverRel(item?.cover);
    if (prevCover) {
      try {
        await fs.unlink(path.join(coversDir, prevCover));
      } catch {
        
      }
    }

    const rel = await writeCoverDataAtomic(coversDir, id, payload.data, payload.ext);
    nextStore.history[idx] = {
      ...item,
      cover: rel,
      coverUrl: undefined,
    };

    await writeJsonAtomic(storePath, nextStore);
    return enhanceStoreForRenderer(nextStore, coversDir);
  });
}

function isPathInsideDir(absPath, dir) {
  if (!absPath || !dir) return false;
  const resolvedDir = path.resolve(dir);
  const resolvedFile = path.resolve(absPath);
  if (process.platform === "win32") {
    const d = resolvedDir.toLowerCase();
    const f = resolvedFile.toLowerCase();
    return f === d || f.startsWith(d + path.sep);
  }
  return resolvedFile === resolvedDir || resolvedFile.startsWith(resolvedDir + path.sep);
}

export async function deleteAnimeById(id) {
  return withWriteLock(async () => {
    const storePath = await ensureStoreFile();
    const config = await getConfig();
    const coversDir = await ensureCoversDir(config.coversDir);
    const raw = await readJsonSafe(storePath);
    const normalized = normalizeStore(raw);
    const nextStore = normalized.store;

    const findAndRemove = (arr) => {
      const idx = Array.isArray(arr) ? arr.findIndex((x) => x && x.id === id) : -1;
      if (idx === -1) return null;
      const item = arr[idx];
      arr.splice(idx, 1);
      return item;
    };

    const removed = findAndRemove(nextStore.watching) ?? findAndRemove(nextStore.history);
    if (!removed) return { deleted: false, store: enhanceStoreForRenderer(nextStore, coversDir) };

    const cover = typeof removed?.cover === "string" ? removed.cover : "";
    if (cover) {
      const abs = path.isAbsolute(cover) ? cover : path.join(coversDir, normalizeCoverRel(cover));
      if (isPathInsideDir(abs, coversDir) && fsSync.existsSync(abs)) {
        try {
          await fs.unlink(abs);
        } catch {
          // ignore
        }
      }
    }

    await writeJsonAtomic(storePath, nextStore);
    return { deleted: true, store: enhanceStoreForRenderer(nextStore, coversDir) };
  });
}

function csvEscape(value) {
  const s = String(value ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function getCsvExport() {
  const store = await getStore();
  const rows = [];
  rows.push(
    [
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
    ].join(","),
  );

  for (const w of store.watching) {
    rows.push(
      [
        csvEscape(w.title),
        csvEscape("追剧中"),
        csvEscape(w.currentEpisode ?? 0),
        csvEscape(w.totalEpisodes ?? 12),
        csvEscape(w.updateDay ?? ""),
        csvEscape(w.startDate ?? ""),
        "",
        "",
        "",
        "",
        "0",
      ].join(","),
    );
  }

  for (const h of store.history) {
    const reviews = Array.isArray(h.reviews) ? h.reviews : [];
    const latest = reviews[0];
    const rating = latest?.rating;
    const tags = Array.isArray(latest?.tags) ? latest.tags.join("|") : "";
    const content = latest?.content ?? "";
    rows.push(
      [
        csvEscape(h.title),
        csvEscape(h.status === "abandoned" ? "已弃剧" : "已完结"),
        "",
        csvEscape(h.totalEpisodes ?? 12),
        csvEscape(h.updateDay ?? ""),
        csvEscape(h.startDate ?? ""),
        csvEscape(h.completedAt ?? ""),
        csvEscape(rating ?? ""),
        csvEscape(tags),
        csvEscape(content),
        csvEscape(reviews.length),
      ].join(","),
    );
  }

  return `\uFEFF${rows.join("\n")}`;
}

