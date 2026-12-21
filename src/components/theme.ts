export const themes = ['system', 'light', 'dark'] as const
export type Theme = (typeof themes)[number]

export const THEME_KEY = 'theme'

/** `--background` of globals.css, for the phone's own bars. */
export const THEME_COLORS = { light: '#f8fbfd', dark: '#0e1620' }

/** Runs before first paint, so the page never flashes the wrong theme. */
export const themeScript = `try{var t=localStorage.getItem('${THEME_KEY}')}catch(e){}document.documentElement.classList.toggle('dark',t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))`
