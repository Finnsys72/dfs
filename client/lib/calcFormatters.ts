export const fmtINR = (num: number): string => {
  const n = Math.round(num);
  return `₹${n.toLocaleString("en-IN")}`;
};

export const fmtINRShort = (num: number): string => {
  const abs = Math.abs(num);
  if (abs >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  if (abs >= 1000) return `₹${(num / 1000).toFixed(1)}K`;
  return `₹${Math.round(num).toLocaleString("en-IN")}`;
};

export const fmtRs = (num: number): string =>
  `₹${new Intl.NumberFormat("en-IN").format(Math.round(num))}`;
