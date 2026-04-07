export function formatCurrency(value: number): string {
  const prefix = value < 0 ? '-' : '';
  const absValue = Math.abs(value);

  if (absValue >= 10000000) {
    return `${prefix}\u20B9${(absValue / 10000000).toFixed(2)} Cr`;
  } else if (absValue >= 100000) {
    return `${prefix}\u20B9${(absValue / 100000).toFixed(2)} L`;
  }
  return `${prefix}\u20B9${absValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}
