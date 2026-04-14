package ffmpeg

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync"
)

var (
	resolvedPath string
	once         sync.Once
)

// Path returns the absolute path to the ffmpeg binary.
// It checks for a bundled copy next to the executable first,
// then falls back to the system PATH.
func Path() string {
	once.Do(func() {
		resolvedPath = resolve()
	})
	return resolvedPath
}

func resolve() string {
	name := binaryName()

	// 1. Check next to the running executable (production builds)
	if exe, err := os.Executable(); err == nil {
		dir := filepath.Dir(exe)
		candidate := filepath.Join(dir, name)
		if _, err := os.Stat(candidate); err == nil {
			return candidate
		}
	}

	// 2. Check build/bin relative to working directory (wails dev)
	if wd, err := os.Getwd(); err == nil {
		candidate := filepath.Join(wd, "build", "bin", name)
		if _, err := os.Stat(candidate); err == nil {
			return candidate
		}
	}

	// 3. Fall back to system PATH
	if p, err := exec.LookPath(name); err == nil {
		return p
	}

	// 4. Return bare name as last resort (will fail with a clear error)
	return name
}

func binaryName() string {
	if runtime.GOOS == "windows" {
		return "ffmpeg.exe"
	}
	return "ffmpeg"
}
