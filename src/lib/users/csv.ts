/** One cell. A spreadsheet runs text that starts like a formula, so an apostrophe goes in front of it. */
function cell(value: string) {
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** Rows as CSV. The mark at the start tells spreadsheets the letters are UTF-8. */
export const toCsv = (rows: string[][]): string => `\uFEFF${rows.map((row) => `${row.map(cell).join(',')}\r\n`).join('')}`
