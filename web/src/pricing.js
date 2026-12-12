// Qiymət qaydasını YALNIZ backend bilir: UI endirimi özü hesablamır, GET /api/products cavabındakı
// price, discount_percent və final_price dəyərlərini göstərir. Beləliklə UI, API və baza həmişə uyğun gəlir.
export const toCents = (v) => Math.round(Number(v) * 100);
export const fromCents = (c) => c / 100;

// Vahid qiymət x miqdar (sentlə hesablanır: 0.1 + 0.2 tipli yuvarlaqlaşdırma xətası olmasın)
export const lineTotal = (unit, qty) => fromCents(toCents(unit) * qty);

export const formatAzn = (v) => `${Number(v).toFixed(2)} AZN`;

// Həmişə UTC və eyni format: bazadakı created_at ilə birbaşa müqayisə olunur,
// brauzerin dilindən və saat qurşağından asılı olmadığı üçün avtomatlaşdırılmış testlər də sabit qalır.
export function formatDateTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}
