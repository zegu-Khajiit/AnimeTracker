import { app, BrowserWindow, dialog, ipcMain, protocol } from "electron";
import axios from "axios";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  addGlobalTag,
  addHistoryReview,
  addWatchingItem,
  archiveWatchingItem,
  decrementEpisode,
  downloadCoverForDraft,
  deleteAnimeById,
  extendTotalEpisodes,
  setCoverForHistory,
  setCoverForHistoryData,
  setCoverForWatching,
  setCoverForWatchingData,
  getConfig,
  setCoversDir,
  setTmdbApiKey,
  getStore,
  getCsvExport,
  incrementEpisode,
  removeGlobalTag,
  setWatchingStatus,
} from "./storage.js";

const BANGUMI_UA = "MyAnimeTracker/1.0 (khajiit@foxmail.com)";

const bangumiHttp = axios.create({
  timeout: 15_000,
  headers: {
    "User-Agent": BANGUMI_UA,
    Accept: "application/json",
  },
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

protocol.registerSchemesAsPrivileged([
  {
    scheme: "anime",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
  {
    scheme: "anime-cover",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
  {
    scheme: "local",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let coversDirCache = "";

async function pickImageFromDialog(event, title) {
  const win = BrowserWindow.fromWebContents(event.sender) ?? BrowserWindow.getFocusedWindow() ?? null;
  const result = await dialog.showOpenDialog(win ?? undefined, {
    title,
    properties: ["openFile"],
    filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp", "gif"] }],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 920,
    minHeight: 640,
    backgroundColor: "#09090b",
    titleBarStyle: "default",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
    win.webContents.openDevTools({ mode: "detach" });
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

app.whenReady().then(async () => {
  try {
    const cfg = await getConfig();
    coversDirCache = cfg.coversDir;
  } catch {
    coversDirCache = "";
  }

  protocol.registerFileProtocol("anime", (request, callback) => {
    try {
      const raw = request.url.slice("anime://".length);
      const decoded = decodeURIComponent(raw);
      const normalized = decoded.replace(/\\/g, "/");
      const safe = normalized.replace(/^\/+/, "");
      if (!safe || safe.includes(":") || safe.startsWith("..")) {
        callback({ error: -324 });
        return;
      }
      const filePath = path.join(app.getPath("userData"), safe);
      callback({ path: filePath });
    } catch {
      callback({ error: -324 });
    }
  });

  protocol.registerFileProtocol("anime-cover", (request, callback) => {
    try {
      const raw = request.url.slice("anime-cover://".length);
      const decoded = decodeURIComponent(raw);
      const normalized = decoded.replace(/\\/g, "/");
      const safe = normalized.replace(/^\/+/, "");
      if (!safe || safe.includes(":") || safe.includes("..")) {
        callback({ error: -324 });
        return;
      }
      if (!coversDirCache) {
        callback({ error: -324 });
        return;
      }
      const filePath = path.join(coversDirCache, safe);
      callback({ path: filePath });
    } catch {
      callback({ error: -324 });
    }
  });

  protocol.registerFileProtocol("local", async (request, callback) => {
    try {
      const rawWithQuery = request.url.slice("local://".length);
      const raw = rawWithQuery.split("?")[0].split("#")[0];
      const decoded = decodeURIComponent(raw);
      let p = decoded.replace(/\\/g, "/");

      if (p.startsWith("/")) p = p.replace(/^\/+/, "");

      if (/^[a-zA-Z]\//.test(p)) {
        p = p.replace(/^([a-zA-Z])\//, "$1:/");
      }

      if (process.platform === "win32") {
        const winPath = path.win32.normalize(p.replace(/\//g, "\\"));
        if (!path.win32.isAbsolute(winPath)) {
          callback({ error: -324 });
          return;
        }
        callback({ path: winPath });
        return;
      }

      const posixPath = path.posix.normalize(p);
      if (!path.posix.isAbsolute(posixPath)) {
        callback({ error: -324 });
        return;
      }
      callback({ path: posixPath });
    } catch {
      callback({ error: -324 });
    }
  });

  ipcMain.handle("store:get", async () => getStore());

  ipcMain.handle("config:get", async () => getConfig());
  ipcMain.handle("config:setTmdbApiKey", async (_event, apiKey) => setTmdbApiKey(apiKey));
  ipcMain.handle("config:chooseCoversDir", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? BrowserWindow.getFocusedWindow() ?? null;
    const result = await dialog.showOpenDialog(win ?? undefined, {
      title: "选择封面保存目录",
      properties: ["openDirectory", "createDirectory"],
    });
    if (result.canceled || result.filePaths.length === 0) return getConfig();
    const nextDir = result.filePaths[0];
    const current = await getConfig();
    if (path.resolve(nextDir) === path.resolve(current.coversDir)) return current;

    const ask = await dialog.showMessageBox(win ?? undefined, {
      type: "question",
      title: "迁移封面文件夹",
      message: "是否将现有的封面图片移动到新文件夹？",
      buttons: ["移动并更新", "不移动，仅更改路径", "取消"],
      defaultId: 0,
      cancelId: 2,
    });
    if (ask.response === 2) return current;
    const updated = await setCoversDir(nextDir, { migrate: ask.response === 0 });
    coversDirCache = updated.coversDir;
    const store = await getStore();
    return { config: updated, store };
  });

  ipcMain.handle("bangumi:searchAnime", async (_event, keyword) => {
    const q = String(keyword ?? "").trim();
    if (!q) return [];

    const res = await bangumiHttp.post(
      "https://api.bgm.tv/v0/search/subjects",
      {
        keyword: q,
        sort: "rank",
        filter: {
          type: [2],
        },
      },
      {
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    const items = Array.isArray(res.data?.data) ? res.data.data : [];
    return items.slice(0, 10).map((x) => {
      const id = Number(x?.id);
      const nameCn = String(x?.name_cn ?? "").trim();
      const name = String(x?.name ?? "").trim();
      const date = String(x?.date ?? "").trim();
      const year = date ? date.slice(0, 4) : "";
      const images = x?.images ?? {};
      const thumb = String(images?.grid ?? images?.small ?? images?.medium ?? "");
      return {
        id,
        nameCn,
        name,
        year,
        date,
        posterThumbUrl: thumb,
      };
    });
  });

  ipcMain.handle("bangumi:getAnimeDetails", async (_event, subjectId) => {
    const id = Number(subjectId);
    if (!Number.isFinite(id)) throw new Error("无效的 Bangumi subject id");

    const res = await bangumiHttp.get(`https://api.bgm.tv/v0/subjects/${id}`);

    console.log("Bangumi Detail:", res.data);

    const nameCn = String(res.data?.name_cn ?? "").trim();
    const name = String(res.data?.name ?? "").trim();
    const images = res.data?.images ?? {};
    const posterUrl = String(images?.large ?? images?.common ?? images?.medium ?? "");

    const totalEpisodesRaw =
      res.data?.total_episodes ?? res.data?.eps ?? res.data?.totalEpisodes ?? res.data?.totalEpisodesRaw;
    const totalEpisodes = Number(totalEpisodesRaw ?? 0);

    const airWeekdayRaw = res.data?.air_weekday ?? res.data?.air_weekday?.id ?? res.data?.airWeekday;
    let airWeekday = Number(airWeekdayRaw ?? 0);
    if (!Number.isFinite(airWeekday) || airWeekday <= 0) {
      const infobox = Array.isArray(res.data?.infobox) ? res.data.infobox : [];
      const weekdayRow = infobox.find((x) => String(x?.key ?? "") === "放送星期");
      const rawValue = weekdayRow?.value;
      const text = Array.isArray(rawValue)
        ? rawValue.map((v) => String(v?.v ?? v ?? "")).join(" ")
        : String(rawValue?.v ?? rawValue ?? "");
      const t = text.trim();
      if (t.includes("一")) airWeekday = 1;
      else if (t.includes("二")) airWeekday = 2;
      else if (t.includes("三")) airWeekday = 3;
      else if (t.includes("四")) airWeekday = 4;
      else if (t.includes("五")) airWeekday = 5;
      else if (t.includes("六")) airWeekday = 6;
      else if (t.includes("日") || t.includes("天")) airWeekday = 7;
      else airWeekday = 0;
    }

    return {
      id,
      nameCn,
      name,
      totalEpisodes: Number.isFinite(totalEpisodes) ? totalEpisodes : 0,
      airWeekday: Number.isFinite(airWeekday) ? airWeekday : 0,
      posterUrl,
    };
  });

  ipcMain.handle("bangumi:prefetchCover", async (_event, draftId, url) => {
    const id = String(draftId ?? "").trim();
    const u = String(url ?? "").trim();
    if (!id || !u) return { ok: false };

    const fileName = await downloadCoverForDraft(id, u);
    if (!fileName) return { ok: false };
    const abs = coversDirCache ? path.join(coversDirCache, fileName) : "";
    const normalized = abs.replace(/\\/g, "/");
    return { ok: true, fileName, coverUrl: normalized ? `local:///${encodeURI(normalized)}` : "" };
  });

  ipcMain.handle("tmdb:searchTv", async (_event, query) => {
    const q = String(query ?? "").trim();
    if (!q) return [];
    const cfg = await getConfig();
    const key = String(cfg.tmdbApiKey ?? "").trim();
    if (!key) throw new Error("TMDB API Key 未设置");

    const res = await axios.get("https://api.themoviedb.org/3/search/tv", {
      params: {
        api_key: key,
        query: q,
        include_adult: false,
        language: "zh-CN",
      },
    });

    const items = Array.isArray(res.data?.results) ? res.data.results : [];
    return items.slice(0, 8).map((x) => {
      const posterPath = String(x?.poster_path ?? "");
      const firstAirDate = String(x?.first_air_date ?? "");
      const year = firstAirDate ? firstAirDate.slice(0, 4) : "";
      return {
        id: Number(x?.id),
        name: String(x?.name ?? x?.original_name ?? ""),
        year,
        posterThumbUrl: posterPath ? `https://image.tmdb.org/t/p/w185${posterPath}` : "",
        posterUrl: posterPath ? `https://image.tmdb.org/t/p/original${posterPath}` : "",
      };
    });
  });

  ipcMain.handle("tmdb:getTvDetails", async (_event, id) => {
    const tvId = Number(id);
    if (!Number.isFinite(tvId)) throw new Error("无效的 TMDB ID");
    const cfg = await getConfig();
    const key = String(cfg.tmdbApiKey ?? "").trim();
    if (!key) throw new Error("TMDB API Key 未设置");

    const res = await axios.get(`https://api.themoviedb.org/3/tv/${tvId}`, {
      params: {
        api_key: key,
        language: "zh-CN",
      },
    });

    const posterPath = String(res.data?.poster_path ?? "");
    return {
      id: tvId,
      name: String(res.data?.name ?? ""),
      totalEpisodes: Number(res.data?.number_of_episodes ?? 0),
      posterUrl: posterPath ? `https://image.tmdb.org/t/p/original${posterPath}` : "",
    };
  });
  ipcMain.handle("watching:increment", async (_event, id) => incrementEpisode(id));
  ipcMain.handle("watching:decrement", async (_event, id) => decrementEpisode(id));
  ipcMain.handle("watching:setStatus", async (_event, id, status) => setWatchingStatus(id, status));
  ipcMain.handle("watching:extendTotal", async (_event, id, delta) => extendTotalEpisodes(id, delta));
  ipcMain.handle("watching:add", async (_event, input) => addWatchingItem(input));
  ipcMain.handle("watching:archive", async (_event, id, input) => archiveWatchingItem(id, input));
  ipcMain.handle("history:addReview", async (_event, id, input) => addHistoryReview(id, input));
  ipcMain.handle("tags:add", async (_event, label) => addGlobalTag(label));
  ipcMain.handle("tags:remove", async (_event, label) => removeGlobalTag(label));

  ipcMain.handle("items:delete", async (event, id) => {
    const animeId = String(id ?? "").trim();
    if (!animeId) return { deleted: false, store: await getStore() };

    const win = BrowserWindow.fromWebContents(event.sender) ?? BrowserWindow.getFocusedWindow() ?? null;
    const store = await getStore();
    const item =
      store.watching.find((x) => x && x.id === animeId) ?? store.history.find((x) => x && x.id === animeId) ?? null;
    const title = String(item?.title ?? "").trim();

    const ask = await dialog.showMessageBox(win ?? undefined, {
      type: "warning",
      title: "删除剧集",
      message: `确定要删除《${title || "该剧集"}》吗？`,
      detail: "此操作将同时删除本地保存的封面图片且不可恢复。",
      buttons: ["删除", "取消"],
      defaultId: 1,
      cancelId: 1,
    });

    if (ask.response !== 0) return { deleted: false, store };
    return deleteAnimeById(animeId);
  });

  ipcMain.handle("files:pickImage", async (event) => {
    const filePath = await pickImageFromDialog(event, "选择封面图片");
    if (!filePath) return { canceled: true };
    return { canceled: false, filePath, fileUrl: pathToFileURL(filePath).toString() };
  });

  ipcMain.handle("covers:setForWatching", async (event, id) => {
    const filePath = await pickImageFromDialog(event, "更换封面");
    if (!filePath) return getStore();
    return setCoverForWatching(id, filePath);
  });

  ipcMain.handle("covers:setForWatchingPath", async (_event, id, filePath) => {
    if (!filePath) return getStore();
    return setCoverForWatching(id, filePath);
  });

  ipcMain.handle("covers:setForWatchingData", async (_event, id, payload) => {
    if (!payload || !payload.data) return getStore();
    return setCoverForWatchingData(id, payload);
  });

  ipcMain.handle("covers:setForHistory", async (event, id) => {
    const filePath = await pickImageFromDialog(event, "更换封面");
    if (!filePath) return getStore();
    return setCoverForHistory(id, filePath);
  });

  ipcMain.handle("covers:setForHistoryPath", async (_event, id, filePath) => {
    if (!filePath) return getStore();
    return setCoverForHistory(id, filePath);
  });

  ipcMain.handle("covers:setForHistoryData", async (_event, id, payload) => {
    if (!payload || !payload.data) return getStore();
    return setCoverForHistoryData(id, payload);
  });

  ipcMain.handle("export:csv", async () => {
    const csv = await getCsvExport();
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    const result = await dialog.showSaveDialog(win, {
      title: "导出数据为 CSV",
      defaultPath: path.join(app.getPath("desktop"), "AnimeTracker.csv"),
      filters: [{ name: "CSV", extensions: ["csv"] }],
    });
    if (result.canceled || !result.filePath) return { saved: false };
    await fs.writeFile(result.filePath, csv, "utf-8");
    return { saved: true, filePath: result.filePath };
  });

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

