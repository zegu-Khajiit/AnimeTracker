export type UpdateDay =
  | "周一"
  | "周二"
  | "周三"
  | "周四"
  | "周五"
  | "周六"
  | "周日"
  | "已完结"
  | "不定时";

export type WatchingItem = {
  id: string;
  title: string;
  coverUrl: string;
  cover?: string;
  startDate: string;
  updateDay: UpdateDay;
  currentEpisode: number;
  totalEpisodes: number;
  lastWatchedAt?: string;
  status?: "watching" | "completed" | "abandoned";
  updatedAt?: string;
};

export type ReviewEntry = {
  timestamp: string;
  rating?: number;
  tags?: string[];
  content?: string;
};

export type HistoryItem = {
  id: string;
  title: string;
  coverUrl: string;
  cover?: string;
  startDate: string;
  updateDay: UpdateDay;
  totalEpisodes: number;
  completedAt: string;
  status?: "completed" | "abandoned";
  reviews: ReviewEntry[];
};

export type Store = {
  watching: WatchingItem[];
  history: HistoryItem[];
  tags: string[];
};

