export type CaptureSurface = 'browser' | 'window' | 'monitor' | 'unknown';

export interface CaptureSourceMetadata {
  title: string | null;
  subtitle: string | null;
  hint: string | null;
  surface: CaptureSurface;
}

interface CaptureHandle {
  handle?: string;
  origin?: string;
}

interface MediaStreamTrackWithCaptureHandle extends MediaStreamTrack {
  getCaptureHandle?: () => CaptureHandle | null;
}

const INTERNAL_LABEL_PREFIX =
  /^(?:window|screen|tab|web-contents-media-stream):/i;

const GENERIC_CAPTURE_LABELS = new Set([
  'audio',
  'browser',
  'entire screen',
  'monitor',
  'screen',
  'share system audio',
  'share tab audio',
  'system audio',
  'tab audio',
  'video',
  'window',
]);

function isUsefulLabel(label: string | undefined): label is string {
  if (!label) {
    return false;
  }

  const trimmed = label.trim();
  if (trimmed.length === 0) {
    return false;
  }

  if (INTERNAL_LABEL_PREFIX.test(trimmed)) {
    return false;
  }

  if (GENERIC_CAPTURE_LABELS.has(trimmed.toLowerCase())) {
    return false;
  }

  return true;
}

function hostnameFromOrigin(origin: string | undefined): string | null {
  if (!origin) {
    return null;
  }

  try {
    return new URL(origin).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

function hintForSurface(surface: CaptureSurface): string | null {
  switch (surface) {
    case 'browser':
      return 'Chrome does not expose the shared tab title or song name';
    case 'window':
      return 'Window title unavailable in this browser';
    case 'monitor':
      return 'Screen capture — source name unavailable';
    default:
      return null;
  }
}

function readFromTrack(track: MediaStreamTrack | undefined): Partial<CaptureSourceMetadata> {
  if (!track) {
    return {};
  }

  const captureTrack = track as MediaStreamTrackWithCaptureHandle;
  const handle = captureTrack.getCaptureHandle?.();
  const settings = track.getSettings();
  const surface =
    settings.displaySurface === 'browser' ||
    settings.displaySurface === 'window' ||
    settings.displaySurface === 'monitor'
      ? settings.displaySurface
      : 'unknown';

  const titleFromHandle = handle?.handle?.trim() || null;
  const titleFromLabel = isUsefulLabel(track.label) ? track.label.trim() : null;
  const subtitle = hostnameFromOrigin(handle?.origin);

  return {
    title: titleFromHandle || titleFromLabel,
    subtitle,
    surface,
  };
}

export function readCaptureMetadata(stream: MediaStream): CaptureSourceMetadata {
  const videoTrack = stream.getVideoTracks()[0];
  const audioTrack = stream.getAudioTracks()[0];
  const fromVideo = readFromTrack(videoTrack);
  const fromAudio = readFromTrack(audioTrack);

  const surface = fromVideo.surface ?? fromAudio.surface ?? 'unknown';
  const title = fromVideo.title ?? fromAudio.title ?? null;
  const subtitle = title ? (fromVideo.subtitle ?? fromAudio.subtitle ?? null) : null;

  return {
    title,
    subtitle,
    hint: title ? null : hintForSurface(surface),
    surface,
  };
}

export function watchCaptureMetadata(
  stream: MediaStream,
  onChange: (metadata: CaptureSourceMetadata) => void,
): () => void {
  const videoTrack = stream.getVideoTracks()[0] as MediaStreamTrackWithCaptureHandle | undefined;
  if (!videoTrack) {
    return () => {};
  }

  const notify = (): void => {
    onChange(readCaptureMetadata(stream));
  };

  const onCaptureHandleChange = (): void => {
    notify();
  };

  videoTrack.addEventListener('capturehandlechange', onCaptureHandleChange);
  notify();

  return () => {
    videoTrack.removeEventListener('capturehandlechange', onCaptureHandleChange);
  };
}
