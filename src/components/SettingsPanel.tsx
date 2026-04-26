import { FolderOpen } from "lucide-react";
import type { Store } from "@/types/store";

type AppConfig = {
  tmdbApiKey: string;
  coversDir: string;
};

type ChooseCoversDirResponse =
  | AppConfig
  | {
      config: AppConfig;
      store: Store;
    };

export function SettingsPanel({
  config,
  onConfigChange,
  onStoreChange,
  onError,
}: {
  config: AppConfig | null;
  onConfigChange: (next: AppConfig) => void;
  onStoreChange: (next: Store) => void;
  onError: (message: string) => void;
}) {
  const onChooseCoversDir = async () => {
    if (!window.animeTracker?.chooseCoversDir) {
      onError("当前环境不支持选择目录");
      return;
    }
    try {
      const res = (await window.animeTracker.chooseCoversDir()) as ChooseCoversDirResponse;
      if ("config" in res) {
        onConfigChange(res.config);
        onStoreChange(res.store);
        return;
      }
      onConfigChange(res);
    } catch {
      onError("更改封面目录失败");
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-6">
      <div className="text-sm font-semibold text-zinc-100">设置</div>
      <div className="mt-1 text-xs text-zinc-400">本地保存到 config.json（不会上传到网络）</div>

      <div className="mt-6 grid gap-4">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium text-zinc-100">
                <FolderOpen className="h-4 w-4 text-indigo-400" />
                封面保存路径
              </div>
              <div className="mt-1 text-xs text-zinc-500">更改 covers 文件夹的存放位置</div>
            </div>
            <button
              type="button"
              onClick={onChooseCoversDir}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-900"
            >
              <FolderOpen className="h-4 w-4" />
              选择文件夹
            </button>
          </div>

          <div className="mt-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300">
              {config?.coversDir ? config.coversDir : "加载中…"}
            </div>
            <div className="mt-2 text-xs text-zinc-500">更改路径时会提示是否迁移现有封面</div>
          </div>
        </div>
      </div>
    </div>
  );
}

