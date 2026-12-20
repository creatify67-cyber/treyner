/** Where to go after signing in. Anything that could leave our site becomes the home page. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value?.startsWith('/') || /[\\\s]/.test(value)) return '/'
  const base = 'https://treyner.invalid'
  const url = new URL(value, base)
  // Checked after tidying, because '/.//other.site' turns into '//other.site'.
  if (url.origin !== base || url.pathname.startsWith('//')) return '/'
  return url.pathname + url.search + url.hash
}
