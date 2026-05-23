import type { VisualizerFrame } from '../types';

export type FrameListener = (frame: VisualizerFrame) => void;

export class VisualizerLoop {
  private running = false;
  private rafId = 0;
  private lastCastSentAt = 0;
  private readonly castIntervalMs = 1000 / 30;
  private readonly getFrame: () => VisualizerFrame | null;
  private readonly render: (frame: VisualizerFrame) => void;
  private readonly onFrame?: FrameListener;

  constructor(
    getFrame: () => VisualizerFrame | null,
    render: (frame: VisualizerFrame) => void,
    onFrame?: FrameListener,
  ) {
    this.getFrame = getFrame;
    this.render = render;
    this.onFrame = onFrame;
  }

  start(): void {
    if (this.running) {
      return;
    }

    this.running = true;
    this.tick();
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private tick = (): void => {
    if (!this.running) {
      return;
    }

    const frame = this.getFrame();
    if (frame) {
      this.render(frame);

      const now = performance.now();
      if (this.onFrame && now - this.lastCastSentAt >= this.castIntervalMs) {
        this.lastCastSentAt = now;
        this.onFrame(frame);
      }
    }

    this.rafId = requestAnimationFrame(this.tick);
  };
}
