import { useState, useEffect, useCallback, useRef, memo } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  X,
  ChevronDown,
  Play,
  Check,
  AlertCircle,
  Loader2,
  Download,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TargetFormatsFor as ImageTargetFormatsFor } from "@wails/go/image/Converter";
import { TargetFormatsFor as MediaTargetFormatsFor } from "@wails/go/media/Converter";

interface FileCardProps {
  id: string;
  name: string;
  path: string;
  size: number;
  ext: string;
  progress: number | null;
  status: string | null;
  onRemove: () => void;
  onConvert: (format: string) => void;
  onFormatChange: (format: string) => void;
  onDownload: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1048576).toFixed(1) + " MB";
}

function getExtBadgeColor(ext: string): string {
  const imageExts = [
    "png",
    "jpg",
    "jpeg",
    "webp",
    "bmp",
    "gif",
    "tiff",
    "ico",
    "avif",
  ];
  const audioExts = ["mp3", "wav", "aac", "flac", "ogg", "wma", "m4a", "opus"];
  if (imageExts.includes(ext)) return "bg-blue-500/15 text-blue-500";
  if (audioExts.includes(ext)) return "bg-amber-500/15 text-amber-500";
  return "bg-purple-500/15 text-purple-500";
}

export const FileCard = memo(function FileCard({
  name,
  size,
  ext,
  progress,
  status,
  onRemove,
  onConvert,
  onFormatChange,
  onDownload,
}: FileCardProps) {
  const { t } = useTranslation();
  const [formats, setFormats] = useState<string[]>([]);
  const [selectedFormat, setSelectedFormat] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0 });

  // Close dropdown on click outside
  useEffect(() => {
    if (!showDropdown) return;
    function handleClick(e: MouseEvent) {
      if (
        triggerRef.current?.contains(e.target as Node) ||
        dropdownRef.current?.contains(e.target as Node)
      )
        return;
      setShowDropdown(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showDropdown]);

  // Compute portal position when dropdown opens
  useEffect(() => {
    if (!showDropdown || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setDropdownPos({ top: rect.bottom + 4, left: rect.right - 96 });
  }, [showDropdown]);

  useEffect(() => {
    Promise.all([
      ImageTargetFormatsFor(name).catch(() => [] as string[]),
      MediaTargetFormatsFor(name).catch(() => [] as string[]),
    ]).then(([imgFmts, mediaFmts]) => {
      const fmts = imgFmts.length > 0 ? imgFmts : mediaFmts;
      setFormats(fmts);
      if (fmts.length > 0) {
        setSelectedFormat(fmts[0]);
        onFormatChange(fmts[0]);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);

  const handleSelectFormat = useCallback(
    (fmt: string) => {
      setSelectedFormat(fmt);
      setShowDropdown(false);
      onFormatChange(fmt);
    },
    [onFormatChange],
  );

  const handleConvert = useCallback(() => {
    if (selectedFormat) onConvert(selectedFormat);
  }, [selectedFormat, onConvert]);

  const isConverting = status === "starting" || status === "converting";
  const isDone = status === "done";
  const isError = status === "error";

  return (
    <div className="group relative flex items-center gap-3 px-3 py-2.5 hover:bg-muted/40 transition-colors">
      {/* Extension badge */}
      <span
        className={cn(
          "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
          getExtBadgeColor(ext),
        )}
      >
        {ext}
      </span>

      {/* File info */}
      <div className="flex-1 min-w-0 flex items-center gap-2">
        <p className="truncate text-sm">{name}</p>
        <span className="shrink-0 text-[10px] text-muted-foreground">
          {formatSize(size)}
        </span>
      </div>

      {/* Progress bar (overlays bottom of row when active) */}
      {progress !== null && (
        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-muted">
          <div
            className={cn(
              "h-full transition-all duration-300",
              isError ? "bg-destructive" : "bg-primary",
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Status / Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {isDone && (
          <span className="flex items-center gap-1 text-[11px] font-medium text-primary">
            <Check className="h-3.5 w-3.5" />
            {t("conversion.done")}
          </span>
        )}

        {isDone && (
          <button
            onClick={onDownload}
            className="rounded bg-primary p-1.5 text-primary-foreground hover:bg-primary/90 transition-colors"
            title={t("download.save")}
          >
            <Download className="h-3 w-3" />
          </button>
        )}

        {isError && (
          <span className="flex items-center gap-1 text-[11px] font-medium text-destructive">
            <AlertCircle className="h-3.5 w-3.5" />
            {t("conversion.error")}
          </span>
        )}

        {isConverting && (
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {progress ?? 0}%
          </span>
        )}

        {formats.length > 0 && !isConverting && !isDone && (
          <>
            {/* Arrow indicator */}
            <span className="text-[10px] text-muted-foreground">→</span>

            {/* Format selector */}
            <div className="relative">
              <button
                ref={triggerRef}
                onClick={() => setShowDropdown(!showDropdown)}
                className="flex items-center gap-0.5 rounded border bg-background px-2 py-1 text-[11px] font-medium hover:bg-muted transition-colors"
              >
                .{selectedFormat}
                <ChevronDown className="h-2.5 w-2.5" />
              </button>
              {showDropdown &&
                createPortal(
                  <div
                    ref={dropdownRef}
                    className="fixed z-[9999] max-h-48 w-24 overflow-auto rounded-md border bg-card p-0.5 shadow-lg"
                    style={{ top: dropdownPos.top, left: dropdownPos.left }}
                  >
                    {formats.map((fmt) => (
                      <button
                        key={fmt}
                        onClick={() => handleSelectFormat(fmt)}
                        className={cn(
                          "w-full rounded-sm px-2 py-1 text-left text-[11px] hover:bg-muted transition-colors",
                          fmt === selectedFormat &&
                            "bg-primary/10 text-primary font-medium",
                        )}
                      >
                        .{fmt}
                      </button>
                    ))}
                  </div>,
                  document.body,
                )}
            </div>

            {/* Convert button */}
            <button
              onClick={handleConvert}
              className="rounded bg-primary p-1.5 text-primary-foreground hover:bg-primary/90 transition-colors"
              title={t("conversion.start")}
            >
              <Play className="h-3 w-3" />
            </button>
          </>
        )}

        {/* Remove */}
        <button
          onClick={onRemove}
          className="rounded p-1 text-muted-foreground/50 hover:text-foreground hover:bg-muted transition-colors opacity-0 group-hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
});
