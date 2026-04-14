package main

import (
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// FileInfo represents a file with its real filesystem path.
type FileInfo struct {
	Name string `json:"name"`
	Path string `json:"path"`
	Size int64  `json:"size"`
	Ext  string `json:"ext"`
}

// App provides general app bindings (file picking, etc).
type App struct {
	ctx context.Context
}

func NewApp() *App {
	return &App{}
}

func (a *App) OnStartup(ctx context.Context) {
	a.ctx = ctx
}

// PickFiles opens a native file dialog and returns file info with real paths.
func (a *App) PickFiles() ([]FileInfo, error) {
	paths, err := runtime.OpenMultipleFilesDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Select files to convert",
	})
	if err != nil {
		return nil, err
	}
	return buildFileInfos(paths), nil
}

// GetFileInfos resolves an array of file paths into FileInfo structs.
func (a *App) GetFileInfos(paths []string) []FileInfo {
	return buildFileInfos(paths)
}

func buildFileInfos(paths []string) []FileInfo {
	infos := make([]FileInfo, 0, len(paths))
	for _, p := range paths {
		stat, err := os.Stat(p)
		if err != nil {
			continue
		}
		ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(p), "."))
		infos = append(infos, FileInfo{
			Name: filepath.Base(p),
			Path: p,
			Size: stat.Size(),
			Ext:  ext,
		})
	}
	return infos
}

// SaveFile opens a native save dialog for a single converted file.
func (a *App) SaveFile(sourcePath string) (string, error) {
	name := filepath.Base(sourcePath)
	ext := strings.TrimPrefix(filepath.Ext(name), ".")
	dest, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:           "Save converted file",
		DefaultFilename: name,
		Filters: []runtime.FileFilter{
			{DisplayName: strings.ToUpper(ext) + " Files", Pattern: "*." + ext},
		},
	})
	if err != nil {
		return "", err
	}
	if dest == "" {
		return "", nil // user cancelled
	}
	if err := copyFile(sourcePath, dest); err != nil {
		return "", fmt.Errorf("failed to save file: %w", err)
	}
	return dest, nil
}

// SaveFiles opens a native directory picker and copies all converted files into a convall-<date> subfolder.
func (a *App) SaveFiles(sourcePaths []string) (string, error) {
	dir, err := runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
		Title: "Choose folder to save converted files",
	})
	if err != nil {
		return "", err
	}
	if dir == "" {
		return "", nil // user cancelled
	}

	folder := filepath.Join(dir, "convall-"+time.Now().Format("2006-01-02"))
	if err := os.MkdirAll(folder, 0o755); err != nil {
		return "", fmt.Errorf("failed to create folder: %w", err)
	}

	for _, src := range sourcePaths {
		dest := filepath.Join(folder, filepath.Base(src))
		if err := copyFile(src, dest); err != nil {
			return "", fmt.Errorf("failed to copy %s: %w", filepath.Base(src), err)
		}
	}
	return folder, nil
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()

	if _, err := io.Copy(out, in); err != nil {
		return err
	}
	return out.Close()
}
