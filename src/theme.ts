// Light palette mirrors the website's actual Tailwind utility colors 1:1
const lightColors = {
  emerald50: '#ecfdf5',
  emerald100: '#d1fae5',
  emerald600: '#059669',
  emerald700: '#047857',
  emerald800: '#065f46',
  emerald900: '#064e3b',
  orange50: '#fff7ed',
  orange400: '#fb923c',
  orange500: '#f97316',
  orange600: '#ea580c',
  orange800: '#9a3412',
  lime50: '#f7fee7',
  lime700: '#4d7c0e',
  rose50: '#fef2f2',
  rose500: '#f43f5e',
  rose600: '#e11d48',
  amber50: '#fffbeb',
  amber200: '#fde68a',
  amber800: '#92400e',
  // The 700/800-weight emerald accent is dual-purpose
  accentText: '#047857',
  slate950: '#020617',
  slate900: '#0f172a',
  slate800: '#1e293b',
  slate700: '#334155',
  slate600: '#475569',
  slate400: '#94a3b8',
  slate200: '#e2e8f0',
  slate100: '#f1f5f9',
  slate50: '#f8fafc',
  white: '#ffffff',
  // Semantic roles
  background: '#f8fafc', // slate-50
  surface: '#ffffff', // card/input background
  surfaceAlt: '#f8fafc', // slightly recessed surface
  border: '#f1f5f9', // slate-100
  borderStrong: '#e2e8f0', // slate-200
  textPrimary: '#0f172a', // slate-900
  textSecondary: '#475569', // slate-600
  textMuted: '#94a3b8', // slate-400
  overlay: 'rgba(15,23,42,0.5)',
};

// Every existing StyleSheet in the app was audited before writing
const darkColors: typeof lightColors = {
  ...lightColors,
  slate900: '#f1f5f9', // was bg-safe dark text -> now the light text color on dark surfaces
  slate800: '#1e293b', // unchanged - only ever used for the "OUT OF STOCK" badge, dark in both themes
  slate700: '#e2e8f0', // secondary text
  slate600: '#cbd5e1', // muted secondary text
  slate400: '#94a3b8', // unchanged - already a mid-gray that reads on both light and dark
  slate200: '#334155', // borders/input outlines
  slate100: '#1e293b', // recessed surfaces + hairline borders
  slate50: '#020617', // screen background
  white: '#0f172a', // card/input surface
  // These four are audited as background-only
  emerald50: '#022c22',
  emerald100: '#064e3b',
  orange50: '#431407',
  amber50: '#451a03',
  rose50: '#3f0d0d',
  lime50: '#1a2e05',
  // Audited as text-only
  amber800: '#fcd34d',
  orange800: '#fdba74',
  lime700: '#bef264',
  accentText: '#34d399', // emerald-400 - the lightened counterpart of accentText's light-mode emerald-700
  background: '#020617',
  surface: '#0f172a',
  surfaceAlt: '#020617',
  border: '#1e293b',
  borderStrong: '#334155',
  textPrimary: '#f1f5f9',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  overlay: 'rgba(0,0,0,0.65)',
};

export type AppColors = typeof lightColors;
export { lightColors, darkColors };

// Kept as a static export too
export const colors = lightColors;

