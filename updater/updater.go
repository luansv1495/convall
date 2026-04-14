package updater

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	wailsRuntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

// GitHubRelease represents a minimal GitHub release response.
type GitHubRelease struct {
	TagName string  `json:"tag_name"`
	Name    string  `json:"name"`
	Body    string  `json:"body"`
	Assets  []Asset `json:"assets"`
}

// Asset represents a release asset from GitHub.
type Asset struct {
	Name               string `json:"name"`
	BrowserDownloadURL string `json:"browser_download_url"`
	Size               int64  `json:"size"`
}

// UpdateInfo is exposed to the frontend via bindings.
type UpdateInfo struct {
	Available   bool   `json:"available"`
	Version     string `json:"version"`
	Notes       string `json:"notes"`
	DownloadURL string `json:"downloadUrl"`
}

// Service handles auto-update logic by querying GitHub Releases.
type Service struct {
	ctx        context.Context
	owner      string
	repo       string
	currentVer string
}

func NewService(owner, repo, currentVersion string) *Service {
	return &Service{
		owner:      owner,
		repo:       repo,
		currentVer: currentVersion,
	}
}

func (s *Service) OnStartup(ctx context.Context) {
	s.ctx = ctx

	// Check for updates 5 seconds after startup
	go func() {
		time.Sleep(5 * time.Second)
		info, err := s.CheckForUpdate()
		if err == nil && info.Available {
			wailsRuntime.EventsEmit(s.ctx, "update:available", info)
		}
	}()
}

// GetCurrentVersion returns the current app version.
func (s *Service) GetCurrentVersion() string {
	return s.currentVer
}

// CheckForUpdate queries GitHub Releases API for the latest version.
func (s *Service) CheckForUpdate() (*UpdateInfo, error) {
	url := fmt.Sprintf("https://api.github.com/repos/%s/%s/releases/latest", s.owner, s.repo)

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return nil, fmt.Errorf("failed to check for updates: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return &UpdateInfo{Available: false}, nil
	}

	var release GitHubRelease
	if err := json.NewDecoder(resp.Body).Decode(&release); err != nil {
		return nil, fmt.Errorf("failed to parse release info: %w", err)
	}

	latestVer := strings.TrimPrefix(release.TagName, "v")
	if latestVer == s.currentVer {
		return &UpdateInfo{Available: false, Version: latestVer}, nil
	}

	downloadURL := s.findAssetURL(release.Assets)

	return &UpdateInfo{
		Available:   true,
		Version:     latestVer,
		Notes:       release.Body,
		DownloadURL: downloadURL,
	}, nil
}

// DownloadAndApplyUpdate downloads the new binary and replaces the current one.
func (s *Service) DownloadAndApplyUpdate(downloadURL string) error {
	if downloadURL == "" {
		return fmt.Errorf("no download URL provided")
	}

	wailsRuntime.EventsEmit(s.ctx, "update:progress", map[string]interface{}{
		"progress": 0,
		"status":   "downloading",
	})

	client := &http.Client{Timeout: 5 * time.Minute}
	resp, err := client.Get(downloadURL)
	if err != nil {
		return fmt.Errorf("failed to download update: %w", err)
	}
	defer resp.Body.Close()

	execPath, err := os.Executable()
	if err != nil {
		return fmt.Errorf("failed to get executable path: %w", err)
	}
	execPath, err = filepath.EvalSymlinks(execPath)
	if err != nil {
		return fmt.Errorf("failed to resolve executable path: %w", err)
	}

	tmpPath := execPath + ".update"
	out, err := os.Create(tmpPath)
	if err != nil {
		return fmt.Errorf("failed to create temp file: %w", err)
	}
	defer out.Close()

	written, err := io.Copy(out, resp.Body)
	if err != nil {
		os.Remove(tmpPath)
		return fmt.Errorf("failed to write update: %w", err)
	}

	out.Close()

	wailsRuntime.EventsEmit(s.ctx, "update:progress", map[string]interface{}{
		"progress": 80,
		"status":   "applying",
		"bytes":    written,
	})

	// Make the new binary executable (Unix)
	if runtime.GOOS != "windows" {
		if err := os.Chmod(tmpPath, 0o755); err != nil {
			os.Remove(tmpPath)
			return fmt.Errorf("failed to set permissions: %w", err)
		}
	}

	backupPath := execPath + ".bak"
	os.Remove(backupPath)

	if err := os.Rename(execPath, backupPath); err != nil {
		os.Remove(tmpPath)
		return fmt.Errorf("failed to backup current binary: %w", err)
	}

	if err := os.Rename(tmpPath, execPath); err != nil {
		// Rollback: restore the backup
		os.Rename(backupPath, execPath)
		return fmt.Errorf("failed to apply update: %w", err)
	}

	os.Remove(backupPath)

	wailsRuntime.EventsEmit(s.ctx, "update:progress", map[string]interface{}{
		"progress": 100,
		"status":   "done",
	})

	return nil
}

// findAssetURL picks the correct asset for the current OS/arch.
func (s *Service) findAssetURL(assets []Asset) string {
	osName := runtime.GOOS
	archName := runtime.GOARCH

	for _, asset := range assets {
		name := strings.ToLower(asset.Name)
		if strings.Contains(name, osName) && strings.Contains(name, archName) {
			return asset.BrowserDownloadURL
		}
	}

	// Fallback: try to match just the OS
	for _, asset := range assets {
		name := strings.ToLower(asset.Name)
		if strings.Contains(name, osName) {
			return asset.BrowserDownloadURL
		}
	}

	return ""
}
