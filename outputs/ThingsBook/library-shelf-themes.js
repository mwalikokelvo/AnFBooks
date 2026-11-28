/**
 * Shelf theme styles and read-aloud presentation helpers.
 * Positive style features for a book library: colored shelves, voice reading modes.
 */
export const SHELF_THEMES = {
  calm: { bg: '#f4f1ea', accent: '#5a7a6a', text: '#2c3e35' },
  night: { bg: '#1a1d23', accent: '#7aa2d4', text: '#e8e6e3' },
  classic: { bg: '#faf8f5', accent: '#8b5a2b', text: '#3d2b1f' },
  forest: { bg: '#e8f0e8', accent: '#2e5a3a', text: '#1a2e1a' },
};

export function applyShelfTheme(shelfId, themeName) {
  const theme = SHELF_THEMES[themeName] || SHELF_THEMES.calm;
  return { shelfId, theme, cssVars: `--shelf-bg:${theme.bg};--shelf-accent:${theme.accent};--shelf-text:${theme.text};` };
}

export const READ_ALOUD_STYLES = {
  normal: { rate: 1.0, pitch: 1.0, label: 'Normal pace' },
  slow: { rate: 0.85, pitch: 0.95, label: 'Slow and clear' },
  expressive: { rate: 1.05, pitch: 1.1, label: 'More expressive' },
  bedtime: { rate: 0.8, pitch: 0.9, label: 'Soft bedtime' },
};

export function getReadAloudStyle(name = 'normal') {
  return READ_ALOUD_STYLES[name] || READ_ALOUD_STYLES.normal;
}
