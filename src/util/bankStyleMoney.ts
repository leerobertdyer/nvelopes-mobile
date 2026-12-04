/**
 * Bank-style money input: values stored as dollars (number), edited as integer cents.
 * Used by MoneyInput for consistent conversion and testability.
 */

/** Convert dollars to integer cents (rounds to avoid float drift). */
export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

/** Convert integer cents to dollars. */
export function centsToDollars(cents: number): number {
  return cents / 100;
}

/** Format cents for display (e.g. 1234 -> "12.34", -1234 -> "-12.34"). */
export function formatCentsForDisplay(cents: number): string {
  if (cents === 0) return "0.00";
  const absCents = Math.abs(cents);
  const dollars = (absCents / 100).toFixed(2);
  return cents < 0 ? `-${dollars}` : dollars;
}

/**
 * Round a dollar amount to the nearest cent and normalize `-0` to `0`.
 * Repeated float addition/subtraction on dollar amounts (e.g. budget math) can leave
 * tiny residue like -0.00000000003, which is `< 0` (triggers "red") and formats via
 * `.toFixed(2)` as the sign-confusing "-0.00". Use this anywhere a running dollar total
 * is computed or displayed to keep it exactly zero instead.
 */
export function roundDollars(dollars: number): number {
  const rounded = Math.round(dollars * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}
