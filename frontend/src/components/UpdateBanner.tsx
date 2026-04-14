import { useState, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Download, X } from "lucide-react";
import { EventsOn } from "@wails/runtime/runtime";
import { DownloadAndApplyUpdate } from "@wails/go/updater/Service";

interface UpdateInfoData {
  available: boolean;
  version: string;
  notes: string;
  downloadUrl: string;
}

export function UpdateBanner() {
  const { t } = useTranslation();
  const [updateInfo, setUpdateInfo] = useState<UpdateInfoData | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    cleanupRef.current = EventsOn("update:available", (data: unknown) => {
      setUpdateInfo(data as UpdateInfoData);
    });
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const handleUpdate = async () => {
    if (!updateInfo?.downloadUrl) return;
    setDownloading(true);
    try {
      await DownloadAndApplyUpdate(updateInfo.downloadUrl);
    } catch (err) {
      console.error("Update failed:", err);
    } finally {
      setDownloading(false);
    }
  };

  if (!updateInfo?.available || dismissed) return null;

  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
      <div className="flex items-center gap-3">
        <Download className="h-5 w-5 text-primary" />
        <div>
          <p className="text-sm font-medium">{t("update.available")}</p>
          <p className="text-xs text-muted-foreground">
            {t("update.version", { version: updateInfo.version })}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={handleUpdate}
          disabled={downloading}
          className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          {downloading ? t("update.downloading") : t("update.download")}
        </button>
        <button
          onClick={() => setDismissed(true)}
          className="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
