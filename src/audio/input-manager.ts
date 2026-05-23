import type { AudioInputMode } from '../types';
import type { SpectrumAnalyser } from './analyser';
import {
  readCaptureMetadata,
  watchCaptureMetadata,
  type CaptureSourceMetadata,
} from '../capture/source-metadata';

interface ExtendedDisplayMediaOptions extends DisplayMediaStreamOptions {
  systemAudio?: 'include' | 'exclude';
  suppressLocalAudioPlayback?: boolean;
}

export type InputStatus = 'idle' | 'starting' | 'active' | 'error';

export interface InputManagerEvents {
  onStatusChange?: (status: InputStatus, message: string) => void;
  onStreamEnded?: () => void;
  onCaptureMetadata?: (metadata: CaptureSourceMetadata | null) => void;
}

export class InputManager {
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private monitorGain: GainNode | null = null;
  private hiddenVideo: HTMLVideoElement | null = null;
  private stopMetadataWatch: (() => void) | null = null;
  private status: InputStatus = 'idle';
  private statusMessage = 'Choose an audio source to begin';
  private readonly context: AudioContext;
  private readonly spectrumAnalyser: SpectrumAnalyser;
  private readonly events: InputManagerEvents;

  constructor(context: AudioContext, spectrumAnalyser: SpectrumAnalyser, events: InputManagerEvents = {}) {
    this.context = context;
    this.spectrumAnalyser = spectrumAnalyser;
    this.events = events;
  }

  getStatus(): { status: InputStatus; message: string } {
    return { status: this.status, message: this.statusMessage };
  }

  async start(mode: AudioInputMode): Promise<MediaStreamAudioSourceNode> {
    this.setStatus('starting', 'Requesting audio access…');
    await this.stop(false);

    try {
      this.stream = await this.captureStream(mode);
      this.attachTrackEndedHandlers();

      const audioTracks = this.stream.getAudioTracks();
      if (audioTracks.length === 0) {
        throw new Error(
          'No audio track detected. Enable "Share tab audio" or "Share system audio" in the browser picker.',
        );
      }

      this.sourceNode = this.context.createMediaStreamSource(this.stream);

      // Route full signal through gain + analyser; mute downstream monitor output.
      this.sourceNode.connect(this.spectrumAnalyser.input);
      this.monitorGain = this.context.createGain();
      this.monitorGain.gain.value = 0;
      this.spectrumAnalyser.node.connect(this.monitorGain);
      this.monitorGain.connect(this.context.destination);

      if (mode === 'tab' || mode === 'system') {
        this.startMetadataWatch(this.stream);
      } else {
        this.events.onCaptureMetadata?.(null);
      }

      this.setStatus('active', `${this.modeLabel(mode)} connected`);
      return this.sourceNode;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to start audio input.';
      this.setStatus('error', message);
      await this.stop(false);
      throw error;
    }
  }

  async stop(updateStatus = true): Promise<void> {
    this.sourceNode?.disconnect();
    this.monitorGain?.disconnect();
    this.spectrumAnalyser.node.disconnect();
    this.sourceNode = null;
    this.monitorGain = null;

    this.stopMetadataWatch?.();
    this.stopMetadataWatch = null;
    this.events.onCaptureMetadata?.(null);

    if (this.hiddenVideo) {
      this.hiddenVideo.pause();
      this.hiddenVideo.srcObject = null;
      this.hiddenVideo.remove();
      this.hiddenVideo = null;
    }

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }

    if (updateStatus) {
      this.setStatus('idle', 'Choose an audio source to begin');
    }
  }

  private async captureStream(mode: AudioInputMode): Promise<MediaStream> {
    switch (mode) {
      case 'mic':
        return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      case 'tab':
        return this.captureDisplayAudio(false);
      case 'system':
        return this.captureDisplayAudio(true);
    }
  }

  private async captureDisplayAudio(includeSystemAudio: boolean): Promise<MediaStream> {
    const supportedConstraints = navigator.mediaDevices.getSupportedConstraints() as MediaTrackSupportedConstraints & {
      suppressLocalAudioPlayback?: boolean;
      restrictOwnAudio?: boolean;
    };
    const displayMediaOptions: ExtendedDisplayMediaOptions = {
      video: {
        displaySurface: includeSystemAudio ? 'monitor' : 'browser',
      },
      audio: true,
    };

    if (includeSystemAudio) {
      displayMediaOptions.systemAudio = 'include';
    }

    if (supportedConstraints.suppressLocalAudioPlayback) {
      displayMediaOptions.suppressLocalAudioPlayback = true;
    }

    if (supportedConstraints.restrictOwnAudio) {
      const audioOptions =
        typeof displayMediaOptions.audio === 'object' ? displayMediaOptions.audio : {};
      displayMediaOptions.audio = {
        ...audioOptions,
        restrictOwnAudio: true,
      } as MediaTrackConstraints;
    }

    const stream = await navigator.mediaDevices.getDisplayMedia(displayMediaOptions);

    // Keep the video track alive in a hidden element — stopping it can silence tab capture.
    this.hiddenVideo = document.createElement('video');
    this.hiddenVideo.muted = true;
    this.hiddenVideo.playsInline = true;
    this.hiddenVideo.hidden = true;
    this.hiddenVideo.srcObject = stream;
    document.body.appendChild(this.hiddenVideo);
    await this.hiddenVideo.play();

    return stream;
  }

  private startMetadataWatch(stream: MediaStream): void {
    this.stopMetadataWatch?.();
    this.events.onCaptureMetadata?.(readCaptureMetadata(stream));
    this.stopMetadataWatch = watchCaptureMetadata(stream, (metadata) => {
      this.events.onCaptureMetadata?.(metadata);
    });
  }

  private attachTrackEndedHandlers(): void {
    if (!this.stream) {
      return;
    }

    for (const track of this.stream.getTracks()) {
      track.onended = () => {
        void this.stop();
        this.events.onStreamEnded?.();
      };
    }
  }

  private modeLabel(mode: AudioInputMode): string {
    switch (mode) {
      case 'mic':
        return 'Microphone';
      case 'tab':
        return 'Shared tab';
      case 'system':
        return 'Shared screen audio';
    }
  }

  private setStatus(status: InputStatus, message: string): void {
    this.status = status;
    this.statusMessage = message;
    this.events.onStatusChange?.(status, message);
  }
}
