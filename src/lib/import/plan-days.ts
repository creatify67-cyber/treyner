/** A starter plan's four weeks and the days that end it, as one list. */
export const planDays = ({ week, end }: { week: (string | null)[]; end: (string | null)[] }) => [...week, ...week, ...week, ...week, ...end]
