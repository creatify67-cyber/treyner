/**
 * The date of the text people agree to. Changing it asks everybody again, so change it only when the
 * meaning of the policy changes, together with private.privacy_version() in a new migration.
 */
export const PRIVACY_VERSION = '2027-01-02'

/** Who answers for the data, and where people write. Both are shown to everybody. */
export const operator = { name: 'Muydinov Soloxiddin', email: 'creatify67@gmail.com' }

/** Set by the owner after reading the text (2027-01-02). While false, the page calls itself a draft. */
export const approved: boolean = true
