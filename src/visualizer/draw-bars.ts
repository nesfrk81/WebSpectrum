import type { VisualTheme } from './theme-types';

export interface DrawBarsOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  bars: number[];
  peaks?: number[];
  theme: VisualTheme;
}

function getLineMetrics(scanlineGap: number): { lineHeight: number; step: number } {
  const lineHeight = Math.max(2, 4 - scanlineGap * 0.2);
  return { lineHeight, step: lineHeight + scanlineGap };
}

function applyScanlineOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scanlineGap: number,
  gapColor: string,
): void {
  const { lineHeight, step } = getLineMetrics(scanlineGap);
  const gapHeight = step - lineHeight;
  if (gapHeight <= 0) {
    return;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = gapColor;
  for (let y = 0; y < height; y += step) {
    ctx.fillRect(0, y + lineHeight, width, gapHeight);
  }
  ctx.restore();
}

export function createAmplitudeBandGradient(
  ctx: CanvasRenderingContext2D,
  theme: VisualTheme,
  canvasHeight: number,
): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, canvasHeight, 0, 0);

  if (theme.bandBlend === 'stepped') {
    const midStart = 0.55;
    const highStart = 0.85;
    gradient.addColorStop(0, theme.bandLow);
    gradient.addColorStop(midStart, theme.bandLow);
    gradient.addColorStop(midStart, theme.bandMid);
    gradient.addColorStop(highStart, theme.bandMid);
    gradient.addColorStop(highStart, theme.bandHigh);
    gradient.addColorStop(1, theme.bandHigh);
    return gradient;
  }

  gradient.addColorStop(0, theme.bandLow);
  gradient.addColorStop(0.55, theme.bandMid);
  gradient.addColorStop(1, theme.bandHigh);
  return gradient;
}

export function createBarGradient(
  ctx: CanvasRenderingContext2D,
  theme: VisualTheme,
  canvasHeight: number,
  y: number,
  barBottom: number,
  sharedAmplitudeGradient?: CanvasGradient,
): CanvasGradient | string {
  if (theme.colorMode === 'solid') {
    return theme.solidColor;
  }

  if (theme.colorMode === 'frequencyBands') {
    return sharedAmplitudeGradient ?? createAmplitudeBandGradient(ctx, theme, canvasHeight);
  }

  const gradient = ctx.createLinearGradient(0, y, 0, barBottom);
  gradient.addColorStop(0, theme.gradientTop);
  gradient.addColorStop(1, theme.gradientBottom);
  return gradient;
}

function drawSolidBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  barHeight: number,
  fill: CanvasGradient | string,
  glow: string,
  normalized: number,
  enableGlow: boolean,
): void {
  ctx.fillStyle = fill;
  ctx.shadowBlur = enableGlow && normalized > 0.65 ? 16 : 0;
  ctx.shadowColor = glow;
  ctx.fillRect(x, y, width, barHeight);
  ctx.shadowBlur = 0;
}

function drawPeakMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  markerY: number,
  width: number,
  color: string,
): void {
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.fillRect(x, markerY, width, 2);
}

export function drawBars(options: DrawBarsOptions): void {
  const { ctx, width, height, bars, peaks, theme } = options;
  const barWidth = width / bars.length;
  const gap = Math.max(1, barWidth * 0.18);
  const useLines = theme.barStyle === 'lines';
  const amplitudeGradient =
    theme.colorMode === 'frequencyBands'
      ? createAmplitudeBandGradient(ctx, theme, height)
      : undefined;

  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < bars.length; i += 1) {
    const value = bars[i] ?? 0;
    const normalized = value / 255;
    const barHeight = Math.max(2, normalized * height * 0.92);
    const x = i * barWidth + gap / 2;
    const y = height - barHeight;
    const drawWidth = Math.max(1, barWidth - gap);
    const fill = createBarGradient(ctx, theme, height, y, height, amplitudeGradient);

    drawSolidBar(
      ctx,
      x,
      y,
      drawWidth,
      barHeight,
      fill,
      theme.glow,
      normalized,
      !useLines,
    );
  }

  if (useLines) {
    applyScanlineOverlay(ctx, width, height, theme.scanlineGap, theme.background);
  }

  if (theme.peakHoldEnabled && peaks) {
    for (let i = 0; i < bars.length; i += 1) {
      const x = i * barWidth + gap / 2;
      const drawWidth = Math.max(1, barWidth - gap);
      const peakValue = peaks[i] ?? 0;
      const peakHeight = Math.max(2, (peakValue / 255) * height * 0.92);
      const markerY = height - peakHeight;
      drawPeakMarker(ctx, x, markerY, drawWidth, theme.peakHoldColor);
    }
  }

  ctx.shadowBlur = 0;
}

export function createPreviewBars(count: number): number[] {
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const wave = Math.sin(i * 0.45) * 0.35 + Math.sin(i * 0.12) * 0.25;
    bars.push(Math.max(20, Math.min(255, Math.round((0.35 + wave) * 255))));
  }
  return bars;
}
