import { useState, useCallback, useEffect, useRef } from "react";
import { EventsOn } from "@wails/runtime/runtime";

export interface ConversionProgress {
  file: string;
  progress: number;
  status: "starting" | "converting" | "done" | "error";
  outputPath?: string;
}

export function useConversionProgress() {
  const [progressMap, setProgressMap] = useState<
    Map<string, ConversionProgress>
  >(new Map());
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    cleanupRef.current = EventsOn("conversion:progress", (data: unknown) => {
      const p = data as ConversionProgress;
      console.log(p);

      setProgressMap((prev) => {
        const next = new Map(prev);
        next.set(p.file, p);
        return next;
      });
    });
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const getProgress = useCallback(
    (filePath: string): ConversionProgress | null =>
      progressMap.get(filePath) ?? null,
    [progressMap],
  );

  const reset = useCallback((filePath?: string) => {
    if (filePath) {
      setProgressMap((prev) => {
        const next = new Map(prev);
        next.delete(filePath);
        return next;
      });
    } else {
      setProgressMap(new Map());
    }
  }, []);

  return { progressMap, getProgress, reset };
}
