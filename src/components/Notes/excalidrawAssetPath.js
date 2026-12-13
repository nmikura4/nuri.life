// Шрифты Excalidraw - со своего домена: CSP (font-src 'self') не пускает их CDN.
// vite.config.js кладёт их в /excalidraw-assets/fonts при сборке и отдаёт оттуда же в dev.
if (typeof window !== 'undefined') window.EXCALIDRAW_ASSET_PATH = '/excalidraw-assets/';
