export function formatCurrency(value: number): string {
  if (!Number.isFinite(value)) {
    return '\u20B9—';
  }
  const prefix = value < 0 ? '-' : '';
  const absValue = Math.abs(value);

  const fmt2 = (n: number) =>
    n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (absValue >= 10000000) {
    return `${prefix}\u20B9${fmt2(absValue / 10000000)} Cr`;
  } else if (absValue >= 100000) {
    return `${prefix}\u20B9${fmt2(absValue / 100000)} L`;
  }
  return `${prefix}\u20B9${absValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}
