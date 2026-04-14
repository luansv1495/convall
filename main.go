package main

import (
	"context"
	"embed"
	"log"

	"github.com/convall/convall/converter/image"
	"github.com/convall/convall/converter/media"
	"github.com/convall/convall/updater"
	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	app := NewApp()
	imageConverter := image.NewConverter()
	mediaConverter := media.NewConverter()
	updateService := updater.NewService("convall", "convall", "0.1.0")

	err := wails.Run(&options.App{
		Title:     "convall",
		Width:     1024,
		Height:    680,
		MinWidth:  800,
		MinHeight: 600,
		Frameless: true,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		Windows: &windows.Options{
			WebviewIsTransparent: true,
			WindowIsTranslucent:  true,
		},
		DragAndDrop: &options.DragAndDrop{
			EnableFileDrop:     true,
			DisableWebViewDrop: true,
			CSSDropProperty:    "--wails-drop-target",
			CSSDropValue:       "drop",
		},
		BackgroundColour: &options.RGBA{R: 10, G: 10, B: 10, A: 1},
		OnStartup: func(ctx context.Context) {
			app.OnStartup(ctx)
			imageConverter.OnStartup(ctx)
			mediaConverter.OnStartup(ctx)
			updateService.OnStartup(ctx)
		},
		Bind: []interface{}{
			app,
			imageConverter,
			mediaConverter,
			updateService,
		},
	})
	if err != nil {
		log.Fatal(err)
	}
}
