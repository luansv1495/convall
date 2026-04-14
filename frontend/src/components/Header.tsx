import { useTranslation } from "react-i18next";
import { Sun, Moon, Globe, Minus, Square, X } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "pt-BR", label: "Português" },
  { code: "es", label: "Español" },
];

export function Header() {
  const { t, i18n } = useTranslation();
  const { dark, toggle } = useTheme();

  const minimize = () => {
    (
      window as unknown as { runtime?: { WindowMinimise?: () => void } }
    ).runtime?.WindowMinimise?.();
  };
  const toggleMax = () => {
    (
      window as unknown as { runtime?: { WindowToggleMaximise?: () => void } }
    ).runtime?.WindowToggleMaximise?.();
  };
  const close = () => {
    (
      window as unknown as { runtime?: { Quit?: () => void } }
    ).runtime?.Quit?.();
  };

  return (
    <header
      className="flex items-center justify-between pl-4 pr-0 py-0 border-b bg-card select-none"
      style={{ ["--wails-draggable" as string]: "drag" }}
    >
      {/* Left: Brand */}
      <div className="flex items-center gap-3 py-2.5">
        <h1 className="text-base font-bold tracking-tight">
          <span className="text-primary">conv</span>all
        </h1>
        <span className="text-[10px] text-muted-foreground">
          {t("app.subtitle")}
        </span>
      </div>

      {/* Right: Controls (no-drag zone) */}
      <div
        className="flex items-center h-full"
        style={{ ["--wails-draggable" as string]: "no-drag" }}
      >
        {/* Language picker */}
        <div className="relative group px-1">
          <button className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs hover:bg-muted transition-colors">
            <Globe className="h-3.5 w-3.5" />
            {LANGUAGES.find((l) => l.code === i18n.language)?.label ??
              "English"}
          </button>
          <div className="invisible group-hover:visible absolute right-0 top-full z-50 mt-0.5 w-32 rounded-md border bg-card p-1 shadow-lg opacity-0 group-hover:opacity-100 transition-all">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                onClick={() => i18n.changeLanguage(lang.code)}
                className="w-full rounded-sm px-2 py-1 text-left text-xs hover:bg-muted transition-colors"
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        {/* Theme toggle */}
        <button
          onClick={toggle}
          className="px-2 py-2 hover:bg-muted transition-colors"
          aria-label={t(dark ? "settings.light" : "settings.dark")}
        >
          {dark ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Moon className="h-3.5 w-3.5" />
          )}
        </button>

        {/* Window controls */}
        <button
          onClick={minimize}
          className="px-3 py-2.5 hover:bg-muted transition-colors"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={toggleMax}
          className="px-3 py-2.5 hover:bg-muted transition-colors"
        >
          <Square className="h-3 w-3" />
        </button>
        <button
          onClick={close}
          className="px-3 py-2.5 hover:bg-destructive hover:text-destructive-foreground transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
