import type { VisualTheme } from './visualizer/theme-types';

export type AudioInputMode = 'mic' | 'tab' | 'system';

export type ThemeId = string;

export interface UserPreferences {
  theme: ThemeId;
  sensitivity: number;
  smoothing: number;
  lastInputMode: AudioInputMode;
  onboardingDismissed: boolean;
}

export interface VisualizerFrame {
  v: number;
  bars: number[];
  theme: VisualTheme;
  barCount: number;
  ts: number;
}

export const CAST_NAMESPACE = 'urn:x-cast:com.webspectrum.visualizer';

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'neon',
  sensitivity: 75,
  smoothing: 30,
  lastInputMode: 'mic',
  onboardingDismissed: false,
};
