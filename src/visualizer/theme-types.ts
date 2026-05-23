export type BarStyle = 'gradient' | 'lines' | 'solid';
export type ColorMode = 'solid' | 'gradient' | 'frequencyBands';
export type BandBlend = 'smooth' | 'stepped';

export interface VisualTheme {
  id: string;
  name: string;
  background: string;
  barStyle: BarStyle;
  colorMode: ColorMode;
  solidColor: string;
  gradientTop: string;
  gradientBottom: string;
  bandLow: string;
  bandMid: string;
  bandHigh: string;
  /** How the three band colors transition: smooth gradient or hard steps. */
  bandBlend: BandBlend;
  scanlineGap: number;
  peakHoldEnabled: boolean;
  /** 0 = fast drop, 100 = hold at peak (minimal falloff). */
  peakHoldFalloff: number;
  peakHoldColor: string;
  glow: string;
  builtin?: boolean;
}

export const DEFAULT_THEME_ID = 'neon';

export function cloneTheme(theme: VisualTheme): VisualTheme {
  return structuredClone(theme);
}
