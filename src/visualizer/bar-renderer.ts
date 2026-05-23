import { createPreviewBars, drawBars } from './draw-bars';
import { PeakHold } from './peak-hold';
import { getThemeById } from './theme-store';
import type { VisualTheme } from './theme-types';
import { DEFAULT_THEME_ID } from './theme-types';

export class BarRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private theme: VisualTheme;
  private readonly canvas: HTMLCanvasElement;
  private readonly peakHold = new PeakHold();

  constructor(canvas: HTMLCanvasElement, theme: VisualTheme = getThemeById(DEFAULT_THEME_ID)) {
    this.canvas = canvas;
    this.theme = theme;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context unavailable.');
    }

    this.ctx = context;
  }

  setTheme(theme: VisualTheme): void {
    this.theme = theme;
  }

  getTheme(): VisualTheme {
    return this.theme;
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.floor(rect.width * dpr);
    this.canvas.height = Math.floor(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  clear(): void {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.ctx.fillStyle = this.theme.background;
    this.ctx.fillRect(0, 0, width, height);
  }

  drawBars(bars: number[]): void {
    const { width, height } = this.canvas.getBoundingClientRect();
    const peaks = this.theme.peakHoldEnabled
      ? this.peakHold.update(bars, this.theme.peakHoldFalloff)
      : undefined;

    drawBars({
      ctx: this.ctx,
      width,
      height,
      bars,
      peaks,
      theme: this.theme,
    });
  }

  drawPreview(bars: number[] = createPreviewBars(48)): void {
    this.drawBars(bars);
  }

  drawIdle(message: string): void {
    this.clear();

    const { width, height } = this.canvas.getBoundingClientRect();

    this.ctx.fillStyle = this.theme.gradientTop;
    this.ctx.font = '600 24px system-ui, sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(message, width / 2, height / 2 - 8);

    this.ctx.fillStyle = this.theme.solidColor;
    this.ctx.font = '16px system-ui, sans-serif';
    this.ctx.fillText('Waiting for spectrum data…', width / 2, height / 2 + 24);
  }
}
