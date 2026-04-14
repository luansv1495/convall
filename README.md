# convall

> Universal File Converter — Desktop App (Windows, macOS, Linux)

Built with **Wails v2** (Go + React/TypeScript), **Tailwind CSS**, **Shadcn UI** patterns, and **FFmpeg**.

## Prerequisites

- [Go 1.22+](https://go.dev/dl/)
- [Node.js 20+](https://nodejs.org/)
- [Wails CLI v2](https://wails.io/docs/gettingstarted/installation): `go install github.com/wailsapp/wails/v2/cmd/wails@latest`
- [FFmpeg](https://ffmpeg.org/download.html) in your `PATH`

## Project Structure

```
convall/
├── main.go                     # Wails app entry point & bindings
├── wails.json                  # Wails project config
├── go.mod
│
├── converter/
│   ├── image/
│   │   └── image.go            # Image conversion via FFmpeg
│   └── media/
│       └── media.go            # Audio/Video conversion with progress tracking
│
├── updater/
│   └── updater.go              # Auto-update via GitHub Releases API
│
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── tsconfig.json
    │
    ├── wailsjs/                # Wails runtime & Go binding stubs
    │   ├── runtime/runtime.ts
    │   └── go/bindings.ts
    │
    └── src/
        ├── main.tsx            # React entry point
        ├── App.tsx             # Main application component
        ├── globals.css         # Tailwind + Shadcn CSS variables (green accent)
        │
        ├── components/
        │   ├── Header.tsx      # App header with theme toggle & language picker
        │   ├── DropZone.tsx    # Drag & Drop file upload area
        │   ├── FileCard.tsx    # File card with format picker & convert button
        │   └── UpdateBanner.tsx # Auto-update notification banner
        │
        ├── hooks/
        │   ├── useTheme.ts     # Dark/Light mode hook
        │   └── useConversionProgress.ts  # Wails event listener for progress
        │
        ├── lib/
        │   └── utils.ts        # cn() — clsx + tailwind-merge utility
        │
        └── i18n/
            ├── index.ts        # i18next configuration
            └── locales/
                ├── en.json     # English
                ├── pt-BR.json  # Português (Brasil)
                └── es.json     # Español
```

## Setup

```bash
# 1. Install frontend dependencies
cd frontend
npm install
cd ..

# 2. Download Go dependencies
go mod tidy

# 3. Generate Wails bindings (replaces the stubs in wailsjs/)
wails generate module

# 4. Run in development mode (hot reload)
wails dev

# 5. Build for production
wails build
```

## Architecture Highlights

### Backend (Go)

- **Modular converters**: `converter/image` and `converter/media` are independent modules. Each exposes `SupportedFormats()`, `TargetFormatsFor()`, and `Convert*()` as Wails bindings.
- **Real-time progress**: FFmpeg stderr is parsed for `out_time_ms` to calculate conversion progress. Events are emitted to the frontend via `runtime.EventsEmit()`.
- **Auto-update**: The `updater` package queries the GitHub Releases API on startup. When a new version is found, it emits an `update:available` event. `DownloadAndApplyUpdate()` performs a safe binary replacement with backup/rollback.

### Frontend (React + TypeScript)

- **Green accent theme**: CSS variables in `globals.css` map `--primary` to `hsl(160 84% 39%)` (emerald/teal). Fully supports dark and light modes.
- **i18n ready**: `react-i18next` with `i18next-browser-languagedetector` and 3 locales (EN, PT-BR, ES).
- **Drag & Drop**: The `DropZone` component handles drag events and file selection.
- **Smart format selection**: `FileCard` calls the Go backend to get valid target formats based on the source file extension.

## Adding New Converters

1. Create a new package under `converter/` (e.g., `converter/document`).
2. Implement `SupportedFormats()`, `TargetFormatsFor()`, and a `Convert*()` method.
3. Add the converter to the `Bind` array in `main.go`.
4. Run `wails generate module` to regenerate TypeScript bindings.
5. Update the `FileCard` component to route the new extensions to the new converter.
