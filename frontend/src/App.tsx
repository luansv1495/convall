import { useState, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Header } from "@/components/Header";
import { DropZone } from "@/components/DropZone";
import { FileCard } from "@/components/FileCard";
import { UpdateBanner } from "@/components/UpdateBanner";
import { useConversionProgress } from "@/hooks/useConversionProgress";
import {
  ConvertImage,
  SupportedExtensions as ImageExtensions,
} from "@wails/go/image/Converter";
import {
  ConvertMedia,
  SupportedExtensions as MediaExtensions,
} from "@wails/go/media/Converter";
import {
  PickFiles,
  GetFileInfos,
  SaveFile,
  SaveFiles,
} from "@wails/go/main/App";
import { EventsOn } from "@wails/runtime/runtime";

interface FileEntry {
  id: string;
  name: string;
  path: string;
  size: number;
  ext: string;
}

export default function App() {
  const { t } = useTranslation();
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [imageExts, setImageExts] = useState<Set<string>>(new Set());
  const [mediaExts, setMediaExts] = useState<Set<string>>(new Set());
  const [allExts, setAllExts] = useState<Set<string>>(new Set());
  const [selectedFormats, setSelectedFormats] = useState<Map<string, string>>(
    new Map(),
  );
  const { getProgress, reset: resetProgress } = useConversionProgress();
  const dropCleanupRef = useRef<(() => void) | null>(null);

  // Load supported extensions from Go backend on mount
  useEffect(() => {
    Promise.all([
      ImageExtensions().catch(() => [] as string[]),
      MediaExtensions().catch(() => [] as string[]),
    ]).then(([img, med]) => {
      setImageExts(new Set(img));
      setMediaExts(new Set(med));
      setAllExts(new Set([...img, ...med]));
    });
  }, []);

  // Add resolved file entries, filtering by supported extensions
  const addFiles = useCallback(
    (
      infos: Array<{ name: string; path: string; size: number; ext: string }>,
    ) => {
      const entries = infos
        .filter((f) => allExts.has(f.ext))
        .map((f) => ({
          id: `${f.path}-${Date.now()}-${Math.random()}`,
          name: f.name,
          path: f.path,
          size: f.size,
          ext: f.ext,
        }));
      setFiles((prev) => [...prev, ...entries]);
    },
    [allExts],
  );

  // Listen for native Wails file drop events
  useEffect(() => {
    dropCleanupRef.current = EventsOn(
      "wails:file-drop",
      (...args: unknown[]) => {
        // Wails sends (x, y, paths) — find the string array
        let paths: string[] = [];
        for (const arg of args) {
          if (Array.isArray(arg)) {
            paths = arg as string[];
            break;
          }
        }
        if (paths.length > 0) {
          GetFileInfos(paths).then((infos) => {
            if (infos) addFiles(infos);
          });
        }
      },
    );
    return () => {
      dropCleanupRef.current?.();
    };
  }, [addFiles]);

  // Open native file dialog via Go binding
  const handlePickFiles = useCallback(async () => {
    try {
      const infos = await PickFiles();
      if (infos) addFiles(infos);
    } catch (err) {
      console.error("Pick files error:", err);
    }
  }, [addFiles]);

  const handleRemove = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    setSelectedFormats((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const handleFormatChange = useCallback((id: string, format: string) => {
    setSelectedFormats((prev) => new Map(prev).set(id, format));
  }, []);

  // Fire-and-forget conversion (runs in separate Go goroutine)
  const convertFile = useCallback(
    (entry: FileEntry, format: string) => {
      if (imageExts.has(entry.ext)) {
        ConvertImage(entry.path, format).catch((err: unknown) =>
          console.error("Conversion error:", err),
        );
      } else if (mediaExts.has(entry.ext)) {
        ConvertMedia(entry.path, format).catch((err: unknown) =>
          console.error("Conversion error:", err),
        );
      }
    },
    [imageExts, mediaExts],
  );

  const handleConvert = useCallback(
    (id: string, format: string) => {
      const entry = files.find((f) => f.id === id);
      if (entry) convertFile(entry, format);
    },
    [files, convertFile],
  );

  // Batch: convert pending files in batches of 10 to avoid CPU overload
  const handleConvertAll = useCallback(async () => {
    const pending: { entry: FileEntry; fmt: string }[] = [];
    for (const entry of files) {
      const p = getProgress(entry.path);
      if (
        p?.status === "done" ||
        p?.status === "converting" ||
        p?.status === "starting"
      )
        continue;
      const fmt = selectedFormats.get(entry.id);
      if (fmt) pending.push({ entry, fmt });
    }

    const BATCH_SIZE = 10;
    for (let i = 0; i < pending.length; i += BATCH_SIZE) {
      const batch = pending.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(({ entry, fmt }) => {
          if (imageExts.has(entry.ext)) {
            return ConvertImage(entry.path, fmt).catch((err: unknown) =>
              console.error("Conversion error:", err),
            );
          } else if (mediaExts.has(entry.ext)) {
            return ConvertMedia(entry.path, fmt).catch((err: unknown) =>
              console.error("Conversion error:", err),
            );
          }
        }),
      );
    }
  }, [files, selectedFormats, getProgress, imageExts, mediaExts]);

  const handleClearAll = useCallback(() => {
    setFiles([]);
    setSelectedFormats(new Map());
    resetProgress();
  }, [resetProgress]);

  // Download a single converted file via native save dialog
  const handleDownload = useCallback(
    (filePath: string) => {
      const p = getProgress(filePath);
      if (p?.outputPath) {
        SaveFile(p.outputPath).catch((err: unknown) =>
          console.error("Save error:", err),
        );
      }
    },
    [getProgress],
  );

  // Download all converted files
  const handleDownloadAll = useCallback(() => {
    const outputPaths = files
      .map((f) => getProgress(f.path)?.outputPath)
      .filter((p): p is string => !!p);
    if (outputPaths.length === 0) return;
    if (outputPaths.length === 1) {
      SaveFile(outputPaths[0]).catch((err: unknown) =>
        console.error("Save error:", err),
      );
    } else {
      SaveFiles(outputPaths).catch((err: unknown) =>
        console.error("Save error:", err),
      );
    }
  }, [files, getProgress]);

  const pendingCount = files.filter((f) => {
    const p = getProgress(f.path);
    return (
      !p ||
      (p.status !== "done" &&
        p.status !== "converting" &&
        p.status !== "starting")
    );
  }).length;

  const doneCount = files.filter(
    (f) => getProgress(f.path)?.status === "done",
  ).length;

  const hasActiveConversions = files.some((f) => {
    const s = getProgress(f.path)?.status;
    return s === "converting" || s === "starting";
  });

  return (
    <div className="flex h-screen flex-col">
      <Header />

      <main className="flex-1 overflow-auto px-6 pb-6 pt-4">
        <div className="mx-auto flex max-w-3xl flex-col gap-4">
          <UpdateBanner />

          <DropZone onPickFiles={handlePickFiles} />

          {files.length > 0 && (
            <div className="flex flex-col gap-3">
              {/* Batch toolbar */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  {files.length}{" "}
                  {files.length === 1 ? t("batch.file") : t("batch.files")}
                </span>
                <div className="flex items-center gap-2">
                  {doneCount > 0 && (
                    <button
                      onClick={handleDownloadAll}
                      disabled={hasActiveConversions}
                      className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {t("download.all", { count: doneCount })}
                    </button>
                  )}
                  {pendingCount > 0 && (
                    <button
                      onClick={handleConvertAll}
                      className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                      {t("batch.convertAll", { count: pendingCount })}
                    </button>
                  )}
                  <button
                    onClick={handleClearAll}
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {t("batch.clearAll")}
                  </button>
                </div>
              </div>

              {/* Compact file list */}
              <div className="rounded-lg border bg-card divide-y overflow-hidden">
                {files.map((entry) => {
                  const p = getProgress(entry.path);
                  return (
                    <FileCard
                      key={entry.id}
                      id={entry.id}
                      name={entry.name}
                      path={entry.path}
                      size={entry.size}
                      ext={entry.ext}
                      progress={p?.progress ?? null}
                      status={p?.status ?? null}
                      onRemove={() => handleRemove(entry.id)}
                      onConvert={(format) => handleConvert(entry.id, format)}
                      onFormatChange={(format) =>
                        handleFormatChange(entry.id, format)
                      }
                      onDownload={() => handleDownload(entry.path)}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t px-6 py-1.5 text-center text-[10px] text-muted-foreground">
        convall v0.1.0
      </footer>
    </div>
  );
}
