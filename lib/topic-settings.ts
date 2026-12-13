// Client-safe (no server imports): topic menu settings stored in a topic's detail.attributes.
export type DisplayMode = 'list' | 'single';
export type TopicSettings = { showInNav: boolean; displayMode: DisplayMode; navLabel: string | null };

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** Reads /admin's topic keys from detail.attributes; unknown or invalid values fall back to defaults. */
export function topicSettings(attributes: unknown): TopicSettings {
  const a = isObject(attributes) ? attributes : {};
  const navLabel = typeof a.navLabel === 'string' ? a.navLabel.trim().slice(0, 20) : '';
  return { showInNav: a.showInNav === true, displayMode: a.displayMode === 'single' ? 'single' : 'list', navLabel: navLabel || null };
}
