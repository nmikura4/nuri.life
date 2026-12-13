import './excalidrawAssetPath';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Excalidraw, exportToBlob } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import { parseScene, serializeScene, strokeWidthForSize } from './drawingScene';

// Холст рисунка (Veyvo №945): Excalidraw вместо tldraw. Грузится лениво из NoteModal.
// Фон и узор рисуем сами под прозрачным холстом, чтобы цвета фона и узоры остались прежними.

const PREVIEW_MAX = 800;

const PatternLayer = ({ pattern, view }) => {
  if (!pattern || pattern === 'none') return null;
  const z = view.zoom || 1;
  const s = (pattern === 'lines' ? 36 : pattern === 'grid' ? 30 : 24) * z;
  const mod = (v) => ((v % s) + s) % s;
  const xo = mod(0.5 + view.scrollX * z);
  const yo = mod(0.5 + view.scrollY * z);
  const stroke = 'rgba(0, 0, 0, 0.08)';
  return (
    <svg className="drawing-pattern" aria-hidden="true">
      <defs>
        <pattern id="drawing-pattern" width={s} height={s} patternUnits="userSpaceOnUse">
          {pattern === 'dots' && <circle cx={xo} cy={yo} r={1.5} fill={stroke} />}
          {pattern === 'lines' && <line x1={0} y1={yo} x2={s} y2={yo} stroke={stroke} strokeWidth={1.5} />}
          {pattern === 'grid' && (
            <>
              <line x1={xo} y1={0} x2={xo} y2={s} stroke={stroke} strokeWidth={1.5} />
              <line x1={0} y1={yo} x2={s} y2={yo} stroke={stroke} strokeWidth={1.5} />
            </>
          )}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#drawing-pattern)" />
    </svg>
  );
};

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onloadend = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

const DrawingCanvas = ({ sceneJson, background, pattern, penSize, onReady }) => {
  const apiRef = useRef(null);
  const [view, setView] = useState({ scrollX: 0, scrollY: 0, zoom: 1 });
  const strokeWidth = strokeWidthForSize(penSize);

  // Сцена читается один раз при открытии: дальше холст живёт своим состоянием
  const [initialData] = useState(() => {
    const scene = parseScene(sceneJson);
    return {
      elements: scene?.elements || [],
      files: scene?.files || {},
      appState: { viewBackgroundColor: 'transparent', currentItemStrokeWidth: strokeWidth },
      scrollToContent: Boolean(scene?.elements?.length),
    };
  });

  useEffect(() => {
    apiRef.current?.updateScene({ appState: { currentItemStrokeWidth: strokeWidth } });
  }, [strokeWidth]);

  const handle = useMemo(() => ({
    // Снимок для сохранения: JSON сцены, число элементов, превью PNG (или undefined, если не вышло)
    async getSnapshot() {
      const api = apiRef.current;
      if (!api) return null;
      const elements = api.getSceneElements();
      const files = api.getFiles();
      const { count, json } = serializeScene(elements, files);
      let image;
      if (count > 0) {
        try {
          const blob = await exportToBlob({
            elements,
            files,
            appState: { ...api.getAppState(), exportBackground: true, viewBackgroundColor: background || '#ffffff' },
            mimeType: 'image/png',
            getDimensions: (w, h) => {
              const scale = Math.min(1, PREVIEW_MAX / Math.max(w, h, 1));
              return { width: Math.round(w * scale), height: Math.round(h * scale), scale };
            },
          });
          image = await blobToDataUrl(blob);
        } catch (e) {
          console.error('Drawing preview export failed', e);
        }
      }
      return { count, json, image };
    },
  }), [background]);

  useEffect(() => { onReady?.(handle); }, [handle, onReady]);

  return (
    <div className="drawing-canvas" style={{ background: background || '#ffffff' }}>
      <PatternLayer pattern={pattern} view={view} />
      <Excalidraw
        excalidrawAPI={(api) => { apiRef.current = api; }}
        initialData={initialData}
        theme="light"
        onScrollChange={(scrollX, scrollY, zoom) => setView({ scrollX, scrollY, zoom: zoom?.value ?? 1 })}
        UIOptions={{ canvasActions: { changeViewBackgroundColor: false, loadScene: false, saveToActiveFile: false, export: false, saveAsImage: true, toggleTheme: false, clearCanvas: true } }}
      />
    </div>
  );
};

export default DrawingCanvas;
