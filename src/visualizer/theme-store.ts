import { BUILTIN_THEMES, BUILTIN_THEME_MAP } from './builtin-themes';
import { cloneTheme, DEFAULT_THEME_ID, type VisualTheme } from './theme-types';

const CUSTOM_THEMES_KEY = 'webspectrum.customThemes';
const DEFAULT_PEAK_HOLD_FALLOFF = 60;
const DEFAULT_BAND_BLEND = 'smooth' as const;

function withThemeDefaults(theme: VisualTheme): VisualTheme {
  return {
    ...theme,
    peakHoldFalloff: theme.peakHoldFalloff ?? DEFAULT_PEAK_HOLD_FALLOFF,
    bandBlend: theme.bandBlend ?? DEFAULT_BAND_BLEND,
  };
}

export function createThemeId(): string {
  return `custom-${crypto.randomUUID().slice(0, 8)}`;
}

export function loadCustomThemes(): VisualTheme[] {
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw) as VisualTheme[];
    return Array.isArray(parsed)
      ? parsed.filter((theme) => !theme.builtin).map(withThemeDefaults)
      : [];
  } catch {
    return [];
  }
}

export function saveCustomThemes(themes: VisualTheme[]): void {
  localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(themes));
}

export function getAllThemes(): VisualTheme[] {
  return [...BUILTIN_THEMES, ...loadCustomThemes()];
}

export function getThemeById(id: string): VisualTheme {
  const custom = loadCustomThemes().find((theme) => theme.id === id);
  if (custom) {
    return cloneTheme(withThemeDefaults(custom));
  }

  const builtin = BUILTIN_THEME_MAP[id];
  if (builtin) {
    return cloneTheme(builtin);
  }

  return cloneTheme(BUILTIN_THEME_MAP[DEFAULT_THEME_ID]!);
}

export function saveCustomTheme(theme: VisualTheme): VisualTheme {
  const customThemes = loadCustomThemes();
  const saved: VisualTheme = {
    ...cloneTheme(theme),
    id: theme.builtin ? createThemeId() : theme.id,
    builtin: false,
  };

  const index = customThemes.findIndex((item) => item.id === saved.id);
  if (index >= 0) {
    customThemes[index] = saved;
  } else {
    customThemes.push(saved);
  }

  saveCustomThemes(customThemes);
  return saved;
}

export function deleteCustomTheme(id: string): boolean {
  if (BUILTIN_THEME_MAP[id]) {
    return false;
  }

  const customThemes = loadCustomThemes().filter((theme) => theme.id !== id);
  saveCustomThemes(customThemes);
  return true;
}

export function duplicateTheme(source: VisualTheme): VisualTheme {
  return cloneTheme({
    ...source,
    id: createThemeId(),
    name: source.builtin ? `${source.name} copy` : source.name,
    builtin: false,
  });
}

export function populateThemeSelect(select: HTMLSelectElement, selectedId: string): void {
  select.replaceChildren();

  for (const theme of getAllThemes()) {
    const option = document.createElement('option');
    option.value = theme.id;
    option.textContent = theme.name;
    select.append(option);
  }

  if (getAllThemes().some((theme) => theme.id === selectedId)) {
    select.value = selectedId;
  } else {
    select.value = DEFAULT_THEME_ID;
  }
}
