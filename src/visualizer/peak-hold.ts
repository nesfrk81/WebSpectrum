/** Map theme slider (0 = fast drop, 100 = hold at peak) to per-frame decay. */
export function peakHoldFalloffToDecay(falloff: number): number {
  const normalized = Math.max(0, Math.min(100, falloff)) / 100;
  return 0.85 + normalized * 0.15;
}

export class PeakHold {
  private peaks: Float32Array = new Float32Array(0);

  reset(barCount: number): void {
    this.peaks = new Float32Array(barCount);
  }

  update(bars: number[], falloff: number): number[] {
    if (this.peaks.length !== bars.length) {
      this.reset(bars.length);
    }

    const decay = peakHoldFalloffToDecay(falloff);
    const output: number[] = [];

    for (let i = 0; i < bars.length; i += 1) {
      const value = bars[i] ?? 0;
      const previous = this.peaks[i] ?? 0;
      const peak = Math.max(value, previous * decay);
      this.peaks[i] = peak;
      output.push(peak);
    }

    return output;
  }
}
