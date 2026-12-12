"""Qiymət qaydası.

Yeganə həqiqət mənbəyi backend-dir: veb və mobil tətbiq endirimi özləri hesablamır,
GET /api/products cavabındakı `final_price` və `discount_percent` dəyərlərini göstərir.
Sifarişin total_price-ı da eyni funksiyadan hesablanır, ona görə UI, API və baza həmişə uyğun gəlir.
"""
from decimal import ROUND_HALF_UP, Decimal

DISCOUNT_THRESHOLD = Decimal("100.00")  # bundan BAHA qiymətlərə endirim; dəqiq 100.00 endirimsizdir
DISCOUNT_PERCENT = 10


def discount_percent(price: Decimal) -> int:
    return DISCOUNT_PERCENT if price > DISCOUNT_THRESHOLD else 0


def final_price(price: Decimal) -> Decimal:
    pct = discount_percent(price)
    if pct == 0:
        return price
    return (price * (100 - pct) / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
