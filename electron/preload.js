import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("animeTracker", {
  getConfig: () => ipcRenderer.invoke("config:get"),
  chooseCoversDir: () => ipcRenderer.invoke("config:chooseCoversDir"),

  bangumiSearchAnime: (keyword) => ipcRenderer.invoke("bangumi:searchAnime", keyword),
  bangumiGetAnimeDetails: (id) => ipcRenderer.invoke("bangumi:getAnimeDetails", id),
  bangumiPrefetchCover: (draftId, url) => ipcRenderer.invoke("bangumi:prefetchCover", draftId, url),

  getStore: () => ipcRenderer.invoke("store:get"),
  incrementEpisode: (id) => ipcRenderer.invoke("watching:increment", id),
  decrementEpisode: (id) => ipcRenderer.invoke("watching:decrement", id),
  setWatchingStatus: (id, status) => ipcRenderer.invoke("watching:setStatus", id, status),
  extendTotalEpisodes: (id, delta) => ipcRenderer.invoke("watching:extendTotal", id, delta),
  addWatchingItem: (input) => ipcRenderer.invoke("watching:add", input),
  archiveWatchingItem: (id, input) => ipcRenderer.invoke("watching:archive", id, input),
  addHistoryReview: (id, input) => ipcRenderer.invoke("history:addReview", id, input),
  addGlobalTag: (label) => ipcRenderer.invoke("tags:add", label),
  removeGlobalTag: (label) => ipcRenderer.invoke("tags:remove", label),
  exportCsv: () => ipcRenderer.invoke("export:csv"),

  pickImageFile: () => ipcRenderer.invoke("files:pickImage"),
  setCoverForWatching: (id) => ipcRenderer.invoke("covers:setForWatching", id),
  setCoverForHistory: (id) => ipcRenderer.invoke("covers:setForHistory", id),

  setCoverForWatchingPath: (id, filePath) => ipcRenderer.invoke("covers:setForWatchingPath", id, filePath),
  setCoverForHistoryPath: (id, filePath) => ipcRenderer.invoke("covers:setForHistoryPath", id, filePath),

  setCoverForWatchingData: (id, payload) => ipcRenderer.invoke("covers:setForWatchingData", id, payload),
  setCoverForHistoryData: (id, payload) => ipcRenderer.invoke("covers:setForHistoryData", id, payload),
});

