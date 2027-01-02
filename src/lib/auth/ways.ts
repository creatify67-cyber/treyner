import type { Flags } from '@/lib/settings/types'
import { methods, type Method, type Way } from './methods'

/** A way in the person has, and whether they could do without it. */
export type OwnWay = { way: Way; name: string | null; removable: boolean }

/**
 * Nobody may remove their last way in. One that an admin has switched off does not count as a way in,
 * and email stays, because it also carries the password.
 */
export function ownWays(identities: { way: Way; name: string | null }[], flags: Flags): OwnWay[] {
  const works = (way: Way) => way === 'email' || flags[way]
  return identities.map(({ way, name }) => ({
    way,
    name,
    removable: way !== 'email' && identities.some((other) => other.way !== way && works(other.way)),
  }))
}

/** What could still be added. */
export const waysToAdd = (identities: { way: Way }[], flags: Flags): Method[] =>
  methods.filter((method) => flags[method] && !identities.some(({ way }) => way === method))
