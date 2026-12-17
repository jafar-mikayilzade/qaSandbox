export function formatAzn(val) {
  const num = Number(val ?? 0);
  if (Number.isNaN(num)) return "0.00 AZN";
  return `${num.toFixed(2)} AZN`;
}

export function formatDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("az-AZ");
}
