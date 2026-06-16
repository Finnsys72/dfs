export function formatCurrency(value: number, decimals: number = 2): string {
  if (!Number.isFinite(value)) {
    return '\u20B9—';
  }
  const prefix = value < 0 ? '-' : '';
  const absValue = Math.abs(value);

  const fmt = (n: number, dp: number) =>
    n.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });

  if (absValue >= 10000000) {
    return `${prefix}\u20B9${fmt(absValue / 10000000, 4)} Cr`;
  } else if (absValue >= 100000) {
    return `${prefix}\u20B9${fmt(absValue / 100000, decimals)} L`;
  } else if (absValue >= 1000) {
    return `${prefix}\u20B9${fmt(absValue / 1000, decimals)} K`;
  }
  return `${prefix}\u20B9${absValue.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}
