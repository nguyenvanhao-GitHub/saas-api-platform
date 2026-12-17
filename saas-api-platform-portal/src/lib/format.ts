const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});
const usdPrecise = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 4,
});
const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const count = new Intl.NumberFormat('vi-VN');

export const formatUsd = (value: number) => usd.format(value);
/** Unit prices such as $0.005 per call need more decimals than totals. */
export const formatUnitUsd = (value: number) => usdPrecise.format(value);
export const formatVnd = (value: number) => vnd.format(value);
export const formatCount = (value: number) => count.format(value);

export function formatDuration(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  if (days > 0) return `${days} ngày ${hours} giờ`;
  if (hours > 0) return `${hours} giờ ${minutes} phút`;
  return `${minutes} phút`;
}
