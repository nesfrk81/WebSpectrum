import { CAST_NAMESPACE, type VisualizerFrame } from '../types';
import { getThemeById } from '../visualizer/theme-store';
import type { VisualTheme } from '../visualizer/theme-types';
import { BarRenderer } from '../visualizer/bar-renderer';

interface CastCustomMessageEvent {
  data: unknown;
}

interface CastReceiverContextInstance {
  addCustomMessageListener(namespace: string, handler: (event: CastCustomMessageEvent) => void): void;
  start(): void;
}

interface CastReceiverFramework {
  CastReceiverContext: {
    getInstance(): CastReceiverContextInstance;
  };
}

declare const cast: {
  framework: CastReceiverFramework;
};

interface ParsedCastFrame {
  bars: number[];
  theme: VisualTheme;
}

function isVisualTheme(value: unknown): value is VisualTheme {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const theme = value as VisualTheme;
  return typeof theme.id === 'string' && typeof theme.background === 'string';
}

function parseCastFrame(data: unknown): ParsedCastFrame | null {
  if (!data || typeof data !== 'object') {
    return null;
  }

  const frame = data as VisualizerFrame & { theme?: unknown; v?: number };
  if (!Array.isArray(frame.bars)) {
    return null;
  }

  if (frame.v === 2 && isVisualTheme(frame.theme)) {
    return { bars: frame.bars, theme: frame.theme };
  }

  if (typeof frame.theme === 'string') {
    return { bars: frame.bars, theme: getThemeById(frame.theme) };
  }

  return { bars: frame.bars, theme: getThemeById('neon') };
}

export function startCastReceiver(canvas: HTMLCanvasElement): void {
  const context = cast.framework.CastReceiverContext.getInstance();
  const renderer = new BarRenderer(canvas);

  const resize = (): void => {
    renderer.resize();
    renderer.drawIdle('WebSpectrum');
  };

  window.addEventListener('resize', resize);
  resize();

  let lastBars: number[] = [];
  let lastTheme = getThemeById('neon');
  let lastFrameAt = performance.now();

  context.addCustomMessageListener(CAST_NAMESPACE, (event) => {
    const parsed = parseCastFrame(event.data);
    if (!parsed) {
      return;
    }

    lastBars = parsed.bars;
    lastTheme = parsed.theme;
    lastFrameAt = performance.now();
    renderer.setTheme(lastTheme);
    renderer.drawBars(lastBars);
  });

  const decayLoop = (): void => {
    if (performance.now() - lastFrameAt > 250 && lastBars.length > 0) {
      lastBars = lastBars.map((value) => Math.max(0, value - 8));
      renderer.setTheme(lastTheme);
      renderer.drawBars(lastBars);
    }

    requestAnimationFrame(decayLoop);
  };

  decayLoop();
  context.start();
}
