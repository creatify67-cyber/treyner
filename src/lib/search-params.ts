type Params = Record<string, string | string[] | undefined>

/** The single text values from an address; repeated and empty ones are ignored. */
export const textParams = (params: Params): Record<string, string> =>
  Object.fromEntries(
    Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== ''),
  )

/** A page number from an address: 1 for anything that is not one. */
export const pageParam = (value: string | undefined): number =>
  value && /^[1-9]\d{0,4}$/.test(value) ? Number(value) : 1

export const oneOf = <T extends string>(allowed: readonly T[], value: string | undefined): T | undefined =>
  allowed.find((item) => item === value)
