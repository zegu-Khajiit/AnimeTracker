/// <reference types="vite/client" />

import type { Store } from "@/types/store";

declare global {
  interface Window {
    animeTracker?: {
      getStore: () => Promise<Store>;
      incrementEpisode: (id: string) => Promise<Store>;
      decrementEpisode: (id: string) => Promise<Store>;
      setWatchingStatus: (id: string, status: "watching" | "completed") => Promise<Store>;
      extendTotalEpisodes: (id: string, delta: number) => Promise<Store>;
      addWatchingItem: (input: {
        id?: string;
        title: string;
        totalEpisodes?: number;
        updateDay: string;
        startDate: string;
        coverUrl?: string;
        coverSourcePath?: string;
        coverRemoteUrl?: string;
        coverFileName?: string;
        coverData?: {
          data: Uint8Array;
          ext?: string;
        };
      }) => Promise<Store>;
      archiveWatchingItem: (
        id: string,
        input?: {
          rating?: number;
          tags?: string[];
          review?: string;
          status?: "completed" | "abandoned";
        },
      ) => Promise<Store>;
      addHistoryReview: (
        id: string,
        input?: {
          rating?: number;
          tags?: string[];
          content?: string;
        },
      ) => Promise<Store>;
      addGlobalTag: (label: string) => Promise<Store>;
      removeGlobalTag: (label: string) => Promise<Store>;
      exportCsv: () => Promise<{ saved: boolean; filePath?: string }>;

      getConfig: () => Promise<{ tmdbApiKey: string; coversDir: string }>;
      setTmdbApiKey: (apiKey: string) => Promise<{ tmdbApiKey: string; coversDir: string }>;
      chooseCoversDir: () => Promise<
        | { tmdbApiKey: string; coversDir: string }
        | { config: { tmdbApiKey: string; coversDir: string }; store: Store }
      >;

      tmdbSearchTv: (
        query: string,
      ) => Promise<
        {
          id: number;
          name: string;
          year: string;
          posterThumbUrl: string;
          posterUrl: string;
        }[]
      >;
      tmdbGetTvDetails: (
        id: number,
      ) => Promise<{
        id: number;
        name: string;
        totalEpisodes: number;
        posterUrl: string;
      }>;

      bangumiSearchAnime: (
        keyword: string,
      ) => Promise<
        {
          id: number;
          nameCn: string;
          name: string;
          year: string;
          date: string;
          posterThumbUrl: string;
        }[]
      >;
      bangumiGetAnimeDetails: (id: number) => Promise<{
        id: number;
        nameCn: string;
        name: string;
        totalEpisodes: number;
        airWeekday: number;
        posterUrl: string;
      }>;
      bangumiPrefetchCover: (draftId: string, url: string) => Promise<{
        ok: boolean;
        fileName?: string;
        coverUrl?: string;
      }>;

      pickImageFile: () => Promise<{ canceled: boolean; filePath?: string; fileUrl?: string }>;
      setCoverForWatching: (id: string) => Promise<Store>;
      setCoverForHistory: (id: string) => Promise<Store>;

      setCoverForWatchingPath: (id: string, filePath: string) => Promise<Store>;
      setCoverForHistoryPath: (id: string, filePath: string) => Promise<Store>;

      setCoverForWatchingData: (
        id: string,
        payload: {
          data: Uint8Array;
          ext?: string;
        },
      ) => Promise<Store>;
      setCoverForHistoryData: (
        id: string,
        payload: {
          data: Uint8Array;
          ext?: string;
        },
      ) => Promise<Store>;

      deleteAnime: (id: string) => Promise<{ deleted: boolean; store: Store }>;
    };
  }
}

export {};
