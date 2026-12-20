/**
 * Makes typed text and stored names comparable: case, apostrophes (oʻ, o', o’), ё and punctuation
 * do not matter. Same as private.search_key in the database.
 */
export const searchKey = (text: string) =>
  text
    .toLowerCase()
    .replace(/['‘’ʻʼ`´]/g, '')
    .replace(/ё/g, 'е')
    .replace(/[-_/.,()%\\*"]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
