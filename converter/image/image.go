package image

import (
	"bytes"
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/convall/convall/ffmpeg"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type Converter struct {
	ctx context.Context
}

func NewConverter() *Converter {
	return &Converter{}
}

func (c *Converter) OnStartup(ctx context.Context) {
	c.ctx = ctx
}

// SupportedFormats returns the image formats available for conversion.
func (c *Converter) SupportedFormats() []string {
	return []string{"png", "jpg", "jpeg", "webp", "bmp", "gif", "tiff", "avif", "qoi", "tga", "ppm", "pgm", "pbm"}
}

// SupportedExtensions returns extensions this converter handles (same as formats for images).
func (c *Converter) SupportedExtensions() []string {
	return c.SupportedFormats()
}

// TargetFormatsFor returns suggested output formats based on the input file extension.
func (c *Converter) TargetFormatsFor(filename string) []string {
	ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(filename), "."))
	all := c.SupportedFormats()

	// Only return targets if the input extension is a supported image format
	supported := false
	for _, f := range all {
		if f == ext {
			supported = true
			break
		}
	}
	if !supported {
		return []string{}
	}

	targets := make([]string, 0, len(all)-1)
	for _, f := range all {
		if f != ext {
			targets = append(targets, f)
		}
	}
	return targets
}

// ConvertImage converts an image file to the target format using FFmpeg.
// It emits progress events to the frontend via Wails runtime events.
func (c *Converter) ConvertImage(inputPath string, outputFormat string) (string, error) {
	ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(inputPath), "."))
	if ext == outputFormat {
		return "", fmt.Errorf("input and output formats are the same: %s", ext)
	}

	dir := os.TempDir()
	base := strings.TrimSuffix(filepath.Base(inputPath), filepath.Ext(inputPath))
	outputPath := filepath.Join(dir, base+"."+outputFormat)

	runtime.EventsEmit(c.ctx, "conversion:progress", map[string]interface{}{
		"file":     inputPath,
		"progress": 0,
		"status":   "starting",
	})

	// Build FFmpeg args; for animated formats (gif) converting to static, take first frame
	args := []string{"-y", "-i", inputPath}
	animatedInputs := map[string]bool{"gif": true, "webp": true, "avif": true}
	staticOutputs := map[string]bool{"png": true, "jpg": true, "jpeg": true, "bmp": true, "tiff": true, "qoi": true, "tga": true, "ppm": true, "pgm": true, "pbm": true}
	if animatedInputs[ext] && staticOutputs[outputFormat] {
		args = append(args, "-frames:v", "1")
	}
	// JPEG does not support alpha channel; force pixel format
	if outputFormat == "jpg" || outputFormat == "jpeg" {
		args = append(args, "-pix_fmt", "yuvj420p")
	}
	args = append(args, outputPath)

	cmd := exec.Command(ffmpeg.Path(), args...)
	var stderrBuf bytes.Buffer
	cmd.Stderr = &stderrBuf
	if err := cmd.Start(); err != nil {
		runtime.EventsEmit(c.ctx, "conversion:progress", map[string]interface{}{
			"file":     inputPath,
			"progress": 0,
			"status":   "error",
		})
		return "", fmt.Errorf("failed to start ffmpeg: %w", err)
	}

	runtime.EventsEmit(c.ctx, "conversion:progress", map[string]interface{}{
		"file":     inputPath,
		"progress": 50,
		"status":   "converting",
	})

	if err := cmd.Wait(); err != nil {
		runtime.EventsEmit(c.ctx, "conversion:progress", map[string]interface{}{
			"file":     inputPath,
			"progress": 0,
			"status":   "error",
		})
		return "", fmt.Errorf("ffmpeg conversion failed: %w\n%s", err, stderrBuf.String())
	}

	runtime.EventsEmit(c.ctx, "conversion:progress", map[string]interface{}{
		"file":       inputPath,
		"progress":   100,
		"status":     "done",
		"outputPath": outputPath,
	})

	return outputPath, nil
}
