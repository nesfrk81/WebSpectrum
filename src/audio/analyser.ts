export const MIN_DISPLAY_FREQ = 20;
export const MAX_DISPLAY_FREQ = 20_000;

export interface AnalyserSettings {
  fftSize: number;
  smoothingTimeConstant: number;
  minDecibels: number;
  maxDecibels: number;
}

export const DEFAULT_ANALYSER_SETTINGS: AnalyserSettings = {
  fftSize: 16384,
  smoothingTimeConstant: 0.3,
  minDecibels: -90,
  maxDecibels: -10,
};

/** Map UI slider (0 = instant, 100 = very smooth) to AnalyserNode smoothing. */
export function smoothingSliderToConstant(slider: number): number {
  const normalized = Math.max(0, Math.min(100, slider)) / 100;
  return normalized * 0.95;
}

export class SpectrumAnalyser {
  /** Connect audio sources here; includes pre-analyser gain for sensitivity. */
  readonly input: GainNode;
  readonly node: AnalyserNode;
  private readonly floatBuffer: Float32Array<ArrayBuffer>;

  constructor(context: AudioContext, settings: AnalyserSettings = DEFAULT_ANALYSER_SETTINGS) {
    this.input = context.createGain();
    this.node = context.createAnalyser();
    this.node.fftSize = settings.fftSize;
    this.node.smoothingTimeConstant = settings.smoothingTimeConstant;
    this.node.minDecibels = settings.minDecibels;
    this.node.maxDecibels = settings.maxDecibels;
    this.floatBuffer = new Float32Array(this.node.frequencyBinCount);
    this.input.connect(this.node);
  }

  /** Higher values boost gain and make it easier for bars (and red peaks) to reach the top. */
  setSensitivity(sensitivity: number): void {
    const normalized = Math.max(0, Math.min(100, sensitivity)) / 100;
    this.input.gain.value = 1 + normalized * 4;
    this.node.minDecibels = -90;
    this.node.maxDecibels = -55 + normalized * 40;
  }

  setSmoothing(slider: number): void {
    this.node.smoothingTimeConstant = smoothingSliderToConstant(slider);
  }

  getFloatFrequencyData(): Float32Array<ArrayBuffer> {
    this.node.getFloatFrequencyData(this.floatBuffer);
    return this.floatBuffer;
  }

  get fftSize(): number {
    return this.node.fftSize;
  }

  get minDecibels(): number {
    return this.node.minDecibels;
  }

  get maxDecibels(): number {
    return this.node.maxDecibels;
  }
}

export interface BarBinRange {
  start: number;
  end: number;
}

export function frequencyToBinIndex(frequency: number, sampleRate: number, fftSize: number): number {
  const maxIndex = fftSize / 2 - 1;
  const index = Math.floor((frequency * fftSize) / sampleRate);
  return Math.max(0, Math.min(index, maxIndex));
}

function decibelsToByte(value: number, minDecibels: number, maxDecibels: number): number {
  const range = maxDecibels - minDecibels;
  if (range <= 0) {
    return 0;
  }

  const normalized = (value - minDecibels) / range;
  return Math.max(0, Math.min(255, Math.round(normalized * 255)));
}

/**
 * Split FFT bins from 20 Hz–20 kHz into contiguous, non-overlapping ranges
 * for each display bar. Every bar gets at least one bin.
 */
export function buildBarBinRanges(
  barCount: number,
  sampleRate: number,
  fftSize: number,
): BarBinRange[] {
  const minBin = frequencyToBinIndex(MIN_DISPLAY_FREQ, sampleRate, fftSize);
  const maxBin = frequencyToBinIndex(MAX_DISPLAY_FREQ, sampleRate, fftSize);
  const totalBins = maxBin - minBin + 1;

  if (barCount <= 0 || totalBins <= 0) {
    return [];
  }

  const logMin = Math.log10(MIN_DISPLAY_FREQ);
  const logMax = Math.log10(MAX_DISPLAY_FREQ);
  const logRange = logMax - logMin;

  const idealCounts = Array.from({ length: barCount }, (_, i) => {
    const lowFreq = 10 ** (logMin + (logRange * i) / barCount);
    const highFreq = 10 ** (logMin + (logRange * (i + 1)) / barCount);
    const start = frequencyToBinIndex(lowFreq, sampleRate, fftSize);
    const end = frequencyToBinIndex(highFreq, sampleRate, fftSize);
    return Math.max(0, end - start + 1);
  });

  const counts = idealCounts.map((count) => Math.max(1, count));
  let assigned = counts.reduce((sum, count) => sum + count, 0);

  while (assigned > totalBins) {
    const trimIndex = counts.findIndex((count) => count > 1);
    if (trimIndex === -1) {
      break;
    }
    counts[trimIndex] -= 1;
    assigned -= 1;
  }

  let remaining = totalBins - assigned;
  for (let i = barCount - 1; i >= 0 && remaining > 0; i -= 1) {
    counts[i] += 1;
    remaining -= 1;
  }

  const ranges: BarBinRange[] = [];
  let cursor = minBin;

  for (let i = 0; i < barCount; i += 1) {
    const end = i === barCount - 1 ? maxBin : cursor + counts[i]! - 1;
    ranges.push({ start: cursor, end });
    cursor = end + 1;
  }

  return ranges;
}

/**
 * Map FFT bins to log-spaced bars (20 Hz–20 kHz).
 * Uses a full partition of bins so no bar is left without data.
 */
export function mapFrequencyBars(
  source: Float32Array<ArrayBuffer>,
  barCount: number,
  sampleRate: number,
  fftSize: number,
  minDecibels: number,
  maxDecibels: number,
): number[] {
  const ranges = buildBarBinRanges(barCount, sampleRate, fftSize);
  const peaks = new Array<number>(barCount).fill(minDecibels);

  for (let barIndex = 0; barIndex < ranges.length; barIndex += 1) {
    const { start, end } = ranges[barIndex]!;
    for (let bin = start; bin <= end; bin += 1) {
      peaks[barIndex] = Math.max(peaks[barIndex]!, source[bin] ?? minDecibels);
    }
  }

  return peaks.map((decibels) => decibelsToByte(decibels, minDecibels, maxDecibels));
}

export function getBarCountForWidth(width: number): number {
  if (width < 480) {
    return 32;
  }

  if (width < 960) {
    return 48;
  }

  if (width < 1440) {
    return 64;
  }

  return 96;
}
