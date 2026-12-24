export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number.isFinite(n) ? n : 0);

export const compact = (n: number) => {
  const value = Math.abs(n);
  if (value >= 10_000_000) return `${(n / 10_000_000).toFixed(1)}Cr`;
  if (value >= 100_000) return `${(n / 100_000).toFixed(1)}L`;
  if (value >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString("en-IN");
};
