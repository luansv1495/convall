package media

import (
	"bufio"
	"bytes"
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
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

// SupportedAudioFormats returns audio formats available for conversion.
func (c *Converter) SupportedAudioFormats() []string {
	return []string{"mp3", "wav", "aac", "flac", "ogg", "wma", "m4a", "opus", "aiff", "ac3", "amr"}
}

// SupportedVideoFormats returns video formats available for conversion.
func (c *Converter) SupportedVideoFormats() []string {
	return []string{"mp4", "mkv", "avi", "mov", "webm", "flv", "wmv", "ts", "m4v", "3gp", "ogv", "mpg", "mpeg"}
}

// SupportedExtensions returns all extensions this converter handles (audio + video).
func (c *Converter) SupportedExtensions() []string {
	return append(c.SupportedAudioFormats(), c.SupportedVideoFormats()...)
}

// TargetFormatsFor returns suggested output formats based on the input file extension.
func (c *Converter) TargetFormatsFor(filename string) []string {
	ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(filename), "."))

	audioSet := make(map[string]bool)
	for _, f := range c.SupportedAudioFormats() {
		audioSet[f] = true
	}
	videoSet := make(map[string]bool)
	for _, f := range c.SupportedVideoFormats() {
		videoSet[f] = true
	}

	// Only return targets if the input extension is a supported media format
	if !audioSet[ext] && !videoSet[ext] {
		return []string{}
	}

	var pool []string
	if audioSet[ext] {
		pool = c.SupportedAudioFormats()
	} else {
		pool = c.SupportedVideoFormats()
	}

	targets := make([]string, 0, len(pool)-1)
	for _, f := range pool {
		if f != ext {
			targets = append(targets, f)
		}
	}
	return targets
}

// ConvertMedia converts an audio or video file to the target format using FFmpeg.
// Progress is reported via Wails runtime events by parsing FFmpeg stderr output.
func (c *Converter) ConvertMedia(inputPath string, outputFormat string) (string, error) {
	dir := os.TempDir()
	base := strings.TrimSuffix(filepath.Base(inputPath), filepath.Ext(inputPath))
	outputPath := filepath.Join(dir, base+"."+outputFormat)

	cmd := exec.Command(ffmpeg.Path(), "-y", "-progress", "pipe:1", "-i", inputPath, outputPath)
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return "", fmt.Errorf("failed to get stdout pipe: %w", err)
	}
	var stderrBuf bytes.Buffer
	cmd.Stderr = &stderrBuf

	runtime.EventsEmit(c.ctx, "conversion:progress", map[string]interface{}{
		"file":     inputPath,
		"progress": 0,
		"status":   "starting",
	})

	if err := cmd.Start(); err != nil {
		runtime.EventsEmit(c.ctx, "conversion:progress", map[string]interface{}{
			"file":     inputPath,
			"progress": 0,
			"status":   "error",
		})
		return "", fmt.Errorf("failed to start ffmpeg: %w", err)
	}

	// Parse FFmpeg progress output from stdout; duration from stderr is read after completion
	go func() {
		scanner := bufio.NewScanner(stdout)
		timeRegex := regexp.MustCompile(`out_time_ms=(\d+)`)
		var durationMs int64

		for scanner.Scan() {
			line := scanner.Text()

			// Try to get duration from stderr buffer (ffmpeg writes it early)
			if durationMs == 0 {
				durationRegex := regexp.MustCompile(`Duration:\s*(\d{2}):(\d{2}):(\d{2})\.(\d{2})`)
				if matches := durationRegex.FindStringSubmatch(stderrBuf.String()); matches != nil {
					h, _ := strconv.ParseInt(matches[1], 10, 64)
					m, _ := strconv.ParseInt(matches[2], 10, 64)
					s, _ := strconv.ParseInt(matches[3], 10, 64)
					cs, _ := strconv.ParseInt(matches[4], 10, 64)
					durationMs = (h*3600+m*60+s)*1000000 + cs*10000
				}
			}

			if matches := timeRegex.FindStringSubmatch(line); matches != nil && durationMs > 0 {
				currentMs, _ := strconv.ParseInt(matches[1], 10, 64)
				progress := int(float64(currentMs) / float64(durationMs) * 100)
				if progress > 100 {
					progress = 100
				}
				runtime.EventsEmit(c.ctx, "conversion:progress", map[string]interface{}{
					"file":     inputPath,
					"progress": progress,
					"status":   "converting",
				})
			}
		}
	}()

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
