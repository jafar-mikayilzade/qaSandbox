#!/usr/bin/env python3
"""Deploy-dan sonra API-nin düzgün işlədiyini yoxlayır (v2: bütün məlum bug-lar düzəldilib).

İstifadə:
    BASE_URL=https://qa-sandbox-v2-api.onrender.com python smoke_test.py

Yalnız standart kitabxana işlədir. Test bir neçə sifariş yaradıb ləğv edir; data növbəti avtomatik
sıfırlamada (pg_cron) təmizlənir. Yoxlamalar əvvəlki versiyadakı 4 bug-ın geri qayıtmadığını da təsdiqləyir
(regression testi): mənfi miqdar, ləğvdə stok, UI/API qiymət uyğunsuzluğu və süni gecikmə.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from decimal import Decimal

BASE = os.getenv("BASE_URL", "http://localhost:8000").rstrip("/")
failed = 0


def call(method, path, body=None, token=None, timeout=60):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Accept", "application/json")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            status, raw = r.status, r.read()
    except urllib.error.HTTPError as e:
        status, raw = e.code, e.read()
    elapsed = time.perf_counter() - t0
    try:
        payload = json.loads(raw) if raw else None
    except ValueError:
        payload = raw.decode(errors="replace")
    return status, payload, elapsed


def check(name, cond, detail=""):
    global failed
    print(f"  [{'OK ' if cond else 'XƏTA'}] {name}" + (f"  ->  {detail}" if detail and not cond else ""))
    if not cond:
        failed += 1


def money(v):
    return Decimal(str(v)).quantize(Decimal("0.01"))


def product(pid):
    _, items, _ = call("GET", "/api/products")
    return next(p for p in items if p["id"] == pid)


def balance(user_id, token):
    _, prof, _ = call("GET", f"/api/users/{user_id}/profile", token=token)
    return money(prof["balance"])


def main():
    print(f"QA Sandbox v2 smoke test -> {BASE}\n")

    print("Sistem")
    s, body, _ = call("GET", "/health", timeout=90)  # Render ilk sorğuda oyanmaq üçün 30-60 san. çəkə bilər
    check("GET /health 200 və db=true", s == 200 and body.get("db") is True, f"{s} {body}")

    print("Auth")
    s, _, _ = call("POST", "/api/auth/login", {"username": "ali", "password": "yanlis"})
    check("Yanlış parol -> 401", s == 401, s)
    s, _, _ = call("POST", "/api/auth/login", {"username": "yoxdur", "password": "ali123"})
    check("Mövcud olmayan istifadəçi -> 401", s == 401, s)
    s, body, _ = call("POST", "/api/auth/login", {"username": "ali", "password": "ali123"})
    check("ali girişi -> 200 + token (parol bazada hash-dir)", s == 200 and body.get("access_token"), f"{s} {body}")
    check("Cavabda parol / hash yoxdur", "password" not in json.dumps(body))
    ali, ali_id = body["access_token"], body["user"]["id"]
    s, body, _ = call("POST", "/api/auth/login", {"username": "admin", "password": "admin123"})
    admin = body["access_token"]

    print("Profil və icazələr")
    s, _, _ = call("GET", f"/api/users/{ali_id}/profile")
    check("Tokensiz profil -> 401", s == 401, s)
    s, prof, _ = call("GET", f"/api/users/{ali_id}/profile", token=ali)
    check("Öz profili -> 200", s == 200 and "password" not in prof, f"{s} {prof}")
    s, _, _ = call("GET", "/api/users/2/profile", token=ali)
    check("Başqasının profili -> 403", s == 403, s)
    s, _, _ = call("GET", "/api/users/2/profile", token=admin)
    check("Admin başqasının profilini görür -> 200", s == 200, s)

    print("Məhsullar və qiymət qaydası")
    s, items, _ = call("GET", "/api/products")
    check("GET /api/products -> 10 məhsul", s == 200 and len(items) == 10, f"{s}")
    p7, p6, p1 = product(7), product(6), product(1)
    check("id=7 (120 AZN): discount_percent=10, final_price=108.00",
          p7["discount_percent"] == 10 and money(p7["final_price"]) == Decimal("108.00") and money(p7["price"]) == Decimal("120.00"), p7)
    check("id=6 (dəqiq 100.00): endirim yoxdur, final_price=100.00",
          p6["discount_percent"] == 0 and money(p6["final_price"]) == Decimal("100.00"), p6)
    check("id=1 (25 AZN): endirim yoxdur", p1["discount_percent"] == 0 and money(p1["final_price"]) == money(p1["price"]), p1)

    print("Sifariş -> balans / stok (Bluetooth Speaker, id=7)")
    bal0, stock0 = balance(ali_id, ali), p7["stock_count"]
    s, order, _ = call("POST", "/api/orders", {"user_id": ali_id, "product_id": 7, "quantity": 2}, token=ali)
    check("POST /api/orders -> 201, PENDING", s == 201 and order["status"] == "PENDING", f"{s} {order}")
    oid = order["id"]
    check("total_price = 216.00 (UI-nın göstərdiyi məbləğlə eyni, 2 x 108.00)", money(order["total_price"]) == Decimal("216.00"), order)
    check("Balans 216 azalıb", balance(ali_id, ali) == bal0 - Decimal("216.00"))
    check("Stok 2 azalıb", product(7)["stock_count"] == stock0 - 2)
    s, orders, _ = call("GET", f"/api/orders?user_id={ali_id}", token=ali)
    check("GET /api/orders siyahıda yeni sifariş var", s == 200 and any(o["id"] == oid for o in orders), f"{s}")
    s, _, _ = call("GET", "/api/orders?user_id=2", token=ali)
    check("Başqasının sifarişləri -> 403", s == 403, s)

    print("Ləğv: pul VƏ stok qayıdır")
    s, cancelled, _ = call("PUT", f"/api/orders/{oid}/cancel", token=ali)
    check("PUT cancel -> 200, CANCELLED", s == 200 and cancelled["status"] == "CANCELLED", f"{s} {cancelled}")
    check("Pul balansa qayıdıb", balance(ali_id, ali) == bal0)
    check("Stok da ilkin dəyərə qayıdıb", product(7)["stock_count"] == stock0, f"stok={product(7)['stock_count']}, ilkin={stock0}")
    s, _, _ = call("PUT", f"/api/orders/{oid}/cancel", token=ali)
    check("Təkrar ləğv -> 409 (balans/stok ikinci dəfə dəyişmir)", s == 409 and balance(ali_id, ali) == bal0 and product(7)["stock_count"] == stock0, s)

    print("Validasiya (balans və stok dəyişməməlidir)")
    for qty, label in [(0, "0"), (-3, "-3"), (-9999999999999, "nəhəng mənfi"), (1001, "1001 (limitdən böyük)"), ("abc", "'abc'")]:
        s, _, _ = call("POST", "/api/orders", {"user_id": ali_id, "product_id": 1, "quantity": qty}, token=ali)
        check(f"quantity={label} -> 422", s == 422, s)
    check("Rədd edilən sorğulardan sonra balans dəyişməyib", balance(ali_id, ali) == bal0)
    check("Rədd edilən sorğulardan sonra stok dəyişməyib", product(1)["stock_count"] == p1["stock_count"])
    s, _, _ = call("POST", "/api/orders", {"user_id": ali_id, "product_id": 10, "quantity": 3}, token=ali)
    check("Balans çatmır (3 x 359.10) -> 400", s == 400, s)
    s, _, _ = call("POST", "/api/orders", {"user_id": ali_id, "product_id": 8, "quantity": 99}, token=ali)
    check("Stok çatmır -> 409", s == 409, s)
    s, _, _ = call("POST", "/api/orders", {"user_id": 2, "product_id": 1, "quantity": 1}, token=ali)
    check("Başqası adına sifariş -> 403", s == 403, s)
    s, _, _ = call("POST", "/api/orders", {"user_id": ali_id, "product_id": 999, "quantity": 1}, token=ali)
    check("Mövcud olmayan məhsul -> 404", s == 404, s)

    print("Performans")
    s, _, dt = call("GET", "/api/products?slow=true")
    check(f"?slow=true artıq gecikmə yaratmır ({dt:.2f} s)", s == 200 and dt < 3, f"{s} {dt:.2f}s")

    print()
    if failed:
        print(f"{failed} yoxlama uğursuz oldu.")
        sys.exit(1)
    print("Hamısı keçdi.")


if __name__ == "__main__":
    main()
