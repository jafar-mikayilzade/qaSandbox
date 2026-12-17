#!/usr/bin/env python3
"""Deploy-dan sonra API-nin düzgün işlədiyini yoxlayır (v2: bütün məlum bug-lar düzəldilib).

İstifadə:
    BASE_URL=https://qa-sandbox-v2-api.onrender.com python smoke_test.py

Yalnız standart kitabxana işlədir. Test bir neçə sifariş yaradıb ləğv edir; data növbəti avtomatik
sıfırlamada (pg_cron) təmizlənir. Yoxlamalar əvvəlki versiyadakı 4 bug-ın geri qayıtmadığını da təsdiqləyir
(regression testi): mənfi miqdar, ləğvdə stok, UI/API qiymət uyğunsuzluğu və süni gecikmə.
Bank modulunun qaydalarını da yoxlayır (komissiya, limitlər, CVV cəhd limiti, bloklama, icazələr).
"""
import json
import os
import sys
import time
import urllib.error
import urllib.request
from urllib.parse import quote
from decimal import Decimal

BASE = os.getenv("BASE_URL", "http://localhost:8000").rstrip("/")
failed = 0
last_headers = {}


def call(method, path, body=None, token=None, timeout=60):
    global last_headers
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
            status, raw, hdrs = r.status, r.read(), dict(r.headers)
    except urllib.error.HTTPError as e:
        status, raw, hdrs = e.code, e.read(), dict(e.headers)
    last_headers = {k.lower(): v for k, v in hdrs.items()}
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

    print("Bank: kartlar, alıcı yoxlaması")
    def login(u, pw):
        return call("POST", "/api/auth/login", {"username": u, "password": pw})[1]["access_token"]
    leyla, murad = login("leyla", "leyla123"), login("murad", "murad123")
    s, cards, _ = call("GET", f"/api/bank/cards?user_id={ali_id}", token=ali)
    check("ali-nin 2 kartı var, nömrələr maskalanır", s == 200 and len(cards) == 2 and all(c["card_number_masked"].startswith("**** ****") for c in cards)
          and "4242424242424242" not in json.dumps(cards), f"{s} {cards}")
    cardA, cardB = cards[0], cards[1]
    _, lcards, _ = call("GET", "/api/bank/cards?user_id=2", token=leyla)
    cardL = next(c for c in lcards if c["last4"] == "1111")
    cardLexp = next(c for c in lcards if c["last4"] == "1881")
    check("müddəti bitmiş kart expired=true", cardLexp["expired"] is True and cardLexp["expiry"] == "01/24", cardLexp)
    _, mcards, _ = call("GET", "/api/bank/cards?user_id=3", token=murad)
    cardM = mcards[0]
    s, _, _ = call("GET", "/api/bank/cards?user_id=2", token=ali)
    check("Başqasının kartları -> 403", s == 403, s)
    s, lk, _ = call("GET", "/api/bank/cards/lookup?card_number=4111111111111111", token=ali)
    check("lookup: alıcı adı maskalanır (LEYLA H***)", s == 200 and lk["holder_name_masked"] == "LEYLA H***", f"{s} {lk}")
    for num, code, label in (("1234567890123456", 400, "Luhn səhv"), ("4000000000000002", 404, "mövcud deyil"), ("abc", 422, "format")):
        s, _, _ = call("GET", f"/api/bank/cards/lookup?card_number={num}", token=ali)
        check(f"lookup: {label} -> {code}", s == code, s)

    print("Bank: köçürmə")
    def bal(card_owner_token, uid, cid):
        return money(next(c for c in call("GET", f"/api/bank/cards?user_id={uid}", token=card_owner_token)[1] if c["id"] == cid)["balance"])
    a0, b0, l0 = bal(ali, ali_id, cardA["id"]), bal(ali, ali_id, cardB["id"]), bal(leyla, 2, cardL["id"])
    body = {"from_card_id": cardA["id"], "to_card_number": "4111111111111111", "amount": 100}
    s, q, _ = call("POST", "/api/bank/transfers/quote", body, token=ali)
    check("quote: komissiya 1.00, cəmi 101.00", s == 200 and money(q["fee"]) == Decimal("1.00") and money(q["total_debit"]) == Decimal("101.00"), f"{s} {q}")
    check("quote pul çıxarmır", bal(ali, ali_id, cardA["id"]) == a0)
    s, q, _ = call("POST", "/api/bank/transfers/quote", {**body, "amount": 1000}, token=ali)
    check("komissiya tavanı: 1000 AZN -> 5.00", s == 200 and money(q["fee"]) == Decimal("5.00"), f"{s} {q}")
    s, q, _ = call("POST", "/api/bank/transfers/quote", {**body, "amount": 1}, token=ali)
    check("komissiya minimumu: 1 AZN -> 0.10", s == 200 and money(q["fee"]) == Decimal("0.10"), f"{s} {q}")
    s, q, _ = call("POST", "/api/bank/transfers/quote", {**body, "to_card_number": cardB and "5555555555554444"}, token=ali)
    check("öz kartları arasında komissiya 0.00", s == 200 and money(q["fee"]) == Decimal("0.00"), f"{s} {q}")

    s, t, _ = call("POST", "/api/bank/transfers", {**body, "cvv": "000"}, token=ali)
    check("səhv CVV -> 400 (qalan cəhd: 2)", s == 400 and "qalan cəhd: 2" in json.dumps(t, ensure_ascii=False), f"{s} {t}")
    s, t, _ = call("POST", "/api/bank/transfers", {**body, "cvv": "123"}, token=ali)
    check("köçürmə -> 201, COMPLETED, OUT, komissiya 1.00", s == 201 and t["status"] == "COMPLETED" and t["direction"] == "OUT" and money(t["fee"]) == Decimal("1.00"), f"{s} {t}")
    tid = t["id"]
    check("göndərən kart 101.00 azalıb", bal(ali, ali_id, cardA["id"]) == a0 - Decimal("101.00"))
    check("alıcı kart 100.00 artıb", bal(leyla, 2, cardL["id"]) == l0 + Decimal("100.00"))
    s, t2, _ = call("POST", "/api/bank/transfers", {"from_card_id": cardB["id"], "to_card_number": "4242424242424242", "amount": 50, "cvv": "456"}, token=ali)
    check("öz kartları arasında: OWN, komissiya 0.00", s == 201 and t2["direction"] == "OWN" and money(t2["fee"]) == Decimal("0.00"), f"{s} {t2}")
    check("B kartı 50 azalıb (səhv CVV sayğacı sıfırlanıb)", bal(ali, ali_id, cardB["id"]) == b0 - Decimal("50.00"))

    print("Bank: validasiya (heç bir hal pul köçürməməlidir)")
    base = {"from_card_id": cardA["id"], "to_card_number": "4111111111111111", "amount": 10, "cvv": "123"}
    cases = [
        ({"amount": 0.99}, 400, "məbləğ < 1.00"), ({"amount": 1000.01}, 400, "məbləğ > 1000.00"),
        ({"amount": 10.555}, 422, "3 onluq"), ({"amount": -5}, 422, "mənfi məbləğ"), ({"to_card_number": "abc"}, 422, "alıcı nömrə formatı"),
        ({"cvv": "12"}, 422, "CVV formatı"), ({"to_card_number": "1234567890123456"}, 400, "Luhn səhv"),
        ({"to_card_number": "4000000000000002"}, 404, "alıcı kart yoxdur"), ({"to_card_number": "4242424242424242"}, 400, "eyni karta"),
        ({"from_card_id": cardL["id"]}, 403, "başqasının kartından"), ({"from_card_id": 9999}, 404, "göndərən kart yoxdur"),
        ({"to_card_number": "4000056655665556"}, 409, "alıcı kart bloklu"), ({"to_card_number": "4012888888881881"}, 409, "alıcı kartın müddəti bitib"),
    ]
    snap = (bal(ali, ali_id, cardA["id"]), bal(leyla, 2, cardL["id"]))
    for patch, code, label in cases:
        s, _, _ = call("POST", "/api/bank/transfers", {**base, **patch}, token=ali)
        check(f"{label} -> {code}", s == code, s)
    check("rədd edilən sorğulardan sonra balanslar dəyişməyib", (bal(ali, ali_id, cardA["id"]), bal(leyla, 2, cardL["id"])) == snap)
    s, _, _ = call("POST", "/api/bank/transfers", {"from_card_id": cardLexp["id"], "to_card_number": "4242424242424242", "amount": 10, "cvv": "111"}, token=leyla)
    check("göndərən kartın müddəti bitib -> 409", s == 409, s)
    s, _, _ = call("POST", "/api/bank/transfers", {"from_card_id": cardM["id"], "to_card_number": "4242424242424242", "amount": 1000, "cvv": "789"}, token=murad)
    check("vəsait çatmır (murad 800 AZN, 1000 + komissiya) -> 400", s == 400, s)

    print("Bank: CVV limiti və bloklama")
    lb = {"from_card_id": cardL["id"], "to_card_number": "4242424242424242", "amount": 10}
    for i, expect in enumerate(("qalan cəhd: 2", "qalan cəhd: 1", "bloklandı"), start=1):
        s, t, _ = call("POST", "/api/bank/transfers", {**lb, "cvv": "999"}, token=leyla)
        check(f"səhv CVV #{i} -> 400 ({expect})", s == 400 and expect in json.dumps(t, ensure_ascii=False), f"{s} {t}")
    status = next(c for c in call("GET", "/api/bank/cards?user_id=2", token=leyla)[1] if c["id"] == cardL["id"])["status"]
    check("3 səhvdən sonra kart BLOCKED", status == "BLOCKED", status)
    s, _, _ = call("POST", "/api/bank/transfers", {**lb, "cvv": "321"}, token=leyla)
    check("bloklu kartdan düzgün CVV ilə də köçürmə olmur -> 409", s == 409, s)
    s, _, _ = call("PUT", f"/api/bank/cards/{cardL['id']}/unblock", token=leyla)
    check("sahibi kartı aktiv edə bilmir -> 403", s == 403, s)
    s, c, _ = call("PUT", f"/api/bank/cards/{cardL['id']}/unblock", token=admin)
    check("admin kartı aktiv edir -> ACTIVE", s == 200 and c["status"] == "ACTIVE", f"{s} {c}")
    s, _, _ = call("PUT", f"/api/bank/cards/{cardL['id']}/unblock", token=admin)
    check("artıq aktiv kartı təkrar aktiv etmək -> 409", s == 409, s)
    s, t, _ = call("POST", "/api/bank/transfers", {**lb, "cvv": "321"}, token=leyla)
    check("aktiv edildikdən sonra köçürmə işləyir", s == 201, f"{s} {t}")
    s, c, _ = call("PUT", f"/api/bank/cards/{cardL['id']}/block", token=leyla)
    check("sahibi kartı bloklaya bilir", s == 200 and c["status"] == "BLOCKED", f"{s} {c}")
    call("PUT", f"/api/bank/cards/{cardL['id']}/unblock", token=admin)

    print("Bank: tarixçə və qəbz")
    s, hist, _ = call("GET", f"/api/bank/transfers?user_id={ali_id}", token=ali)
    check("ali-nin tarixçəsində OUT və OWN var", s == 200 and any(x["id"] == tid and x["direction"] == "OUT" for x in hist) and any(x["direction"] == "OWN" for x in hist), f"{s}")
    s, hist, _ = call("GET", "/api/bank/transfers?user_id=2", token=leyla)
    check("leyla-nın tarixçəsində həmin köçürmə IN kimi görünür", any(x["id"] == tid and x["direction"] == "IN" for x in hist))
    s, r, _ = call("GET", f"/api/bank/transfers/{tid}", token=leyla)
    check("alıcı qəbzi görür -> 200", s == 200 and r["id"] == tid and "4111111111111111" not in json.dumps(r), f"{s}")
    s, _, _ = call("GET", f"/api/bank/transfers/{tid}", token=murad)
    check("iştirakçı olmayan -> 403", s == 403, s)
    s, _, _ = call("GET", "/api/bank/transfers/999999", token=ali)
    check("mövcud olmayan qəbz -> 404", s == 404, s)
    s, _, _ = call("GET", f"/api/bank/cards?user_id={ali_id}")
    check("tokensiz kartlar -> 401", s == 401, s)

    print("Arena: cədvəl (səhifələmə, sıralama, axtarış)")
    s, pg, _ = call("GET", "/api/arena/employees")
    check("default: page=1, size=10, total=60, pages=6", s == 200 and (pg["page"], pg["size"], pg["total"], pg["pages"], len(pg["items"])) == (1, 10, 60, 6, 10), f"{s} {pg}")
    s, pg, _ = call("GET", "/api/arena/employees?page=6&size=10")
    check("son səhifə 10 sətir", s == 200 and len(pg["items"]) == 10 and pg["items"][-1]["id"] == 60, f"{s}")
    s, pg, _ = call("GET", "/api/arena/employees?page=7&size=10")
    check("səhifədən kənar: 200 və boş siyahı (total dəyişmir)", s == 200 and pg["items"] == [] and pg["total"] == 60, f"{s}")
    for bad in ("page=0", "size=0", "size=51", "sort=password", "dir=up", "min_salary=-1", "q=" + "x" * 51):
        s, _, _ = call("GET", f"/api/arena/employees?{bad}")
        check(f"yanlış parametr {bad[:20]} -> 422", s == 422, s)
    s, _, _ = call("GET", "/api/arena/employees?min_salary=5000&max_salary=1000")
    check("min_salary > max_salary -> 400", s == 400, s)
    s, pg, _ = call("GET", "/api/arena/employees?sort=salary&dir=desc&size=50")
    it = pg["items"]
    check("maaşa görə azalan, bərabər maaşda id artan (sabit sıralama)",
          all((a["salary"], -a["id"]) >= (b["salary"], -b["id"]) for a, b in zip(it, it[1:])), [(x["id"], x["salary"]) for x in it[:6]])
    s, pg, _ = call("GET", f"/api/arena/employees?q={quote('Əli')}&size=50")
    check("axtarış 'Əli' (böyük/kiçik hərf fərq etmir)", s == 200 and pg["total"] > 0 and all("əli" in (x["full_name"] + " " + x["job_title"]).lower() for x in pg["items"]), f"{s} {pg['total']}")
    for wild in ("%25", "_", "%5C"):
        s, pg, _ = call("GET", f"/api/arena/employees?q={wild}")
        check(f"q={wild} adi simvoldur (heç nə tapılmır)", s == 200 and pg["total"] == 0, f"{s} {pg['total']}")
    s, pg, _ = call("GET", "/api/arena/employees?department=QA&size=50")
    check("department=QA: 10 nəticə", s == 200 and pg["total"] == 10 and all(x["department"] == "QA" for x in pg["items"]), pg["total"])
    s, pg, _ = call("GET", "/api/arena/employees?active=false")
    check("active=false: 6 nəticə", pg["total"] == 6, pg["total"])
    s, e1, _ = call("GET", "/api/arena/employees/1")
    check("GET /employees/1 -> 200", s == 200 and e1["id"] == 1, s)
    s, _, _ = call("GET", "/api/arena/employees/9999")
    check("GET /employees/9999 -> 404", s == 404, s)

    print("Arena: asinxron iş")
    def wait_job(jid, tok, limit=12):
        seen, end = set(), time.time() + limit
        while time.time() < end:
            _, j, _ = call("GET", f"/api/arena/jobs/{jid}", token=tok)
            seen.add(j["status"])
            if j["status"] in ("DONE", "FAILED", "CANCELLED"):
                return j, seen
            time.sleep(0.4)
        return j, seen
    s, job, _ = call("POST", "/api/arena/jobs", {"name": "smoke", "duration_seconds": 3}, token=ali)
    check("iş yaradıldı: 201, QUEUED, 0%", s == 201 and job["status"] == "QUEUED" and job["progress"] == 0, f"{s} {job}")
    j, seen = wait_job(job["id"], ali)
    check("QUEUED -> RUNNING -> DONE, 100%, nəticə var", "RUNNING" in seen and j["status"] == "DONE" and j["progress"] == 100 and j["result"], f"{seen} {j}")
    s, job2, _ = call("POST", "/api/arena/jobs", {"name": "xətalı", "duration_seconds": 4, "fail_at_percent": 50}, token=ali)
    j2, seen2 = wait_job(job2["id"], ali)
    check("fail_at_percent=50: FAILED, progress 50, nəticə yoxdur", j2["status"] == "FAILED" and j2["progress"] == 50 and j2["result"] is None, f"{seen2} {j2}")
    s, jc, _ = call("POST", "/api/arena/jobs", {"name": "ləğv", "duration_seconds": 30}, token=ali)
    s, cj, _ = call("POST", f"/api/arena/jobs/{jc['id']}/cancel", token=ali)
    check("ləğv: 200, CANCELLED", s == 200 and cj["status"] == "CANCELLED", f"{s} {cj}")
    s, _, _ = call("POST", f"/api/arena/jobs/{jc['id']}/cancel", token=ali)
    check("təkrar ləğv -> 409", s == 409, s)
    s, _, _ = call("POST", f"/api/arena/jobs/{job['id']}/cancel", token=ali)
    check("DONE işi ləğv etmək -> 409", s == 409, s)
    s, _, _ = call("GET", f"/api/arena/jobs/{job['id']}", token=leyla)
    check("başqasının işi -> 403", s == 403, s)
    s, _, _ = call("GET", "/api/arena/jobs/999999", token=ali)
    check("mövcud olmayan iş -> 404", s == 404, s)
    for bad in ({"name": "x", "duration_seconds": 2}, {"name": "x", "duration_seconds": 61}, {"name": "   "}, {"name": "x", "fail_at_percent": 100}, {"name": "x", "fail_at_percent": 0}):
        s, _, _ = call("POST", "/api/arena/jobs", bad, token=ali)
        check(f"yanlış iş sorğusu {json.dumps(bad)[:40]} -> 422", s == 422, s)
    ids = []
    for i in range(3):
        s, jx, _ = call("POST", "/api/arena/jobs", {"name": f"aktiv{i}", "duration_seconds": 60}, token=murad)
        ids.append(jx["id"])
    s, _, _ = call("POST", "/api/arena/jobs", {"name": "dördüncü", "duration_seconds": 60}, token=murad)
    check("4-cü aktiv iş -> 409", s == 409, s)
    for jid in ids:
        call("POST", f"/api/arena/jobs/{jid}/cancel", token=murad)
    s, lst, _ = call("GET", f"/api/arena/jobs?user_id={ali_id}", token=ali)
    check("iş siyahısı (yenidən köhnəyə)", s == 200 and len(lst) >= 3 and lst[0]["id"] > lst[1]["id"], s)

    print("Arena: OTP və sürət limiti (kodu API vermir, ona görə yoxlamalar vəziyyətə əsaslanır)")
    nigar = login("nigar", "nigar123")
    s, st, _ = call("GET", "/api/arena/otp/status", token=nigar)
    check("otp/status 200", s == 200 and {"has_active_code", "expires_in", "resend_after", "locked_for", "attempts_left"} <= set(st), f"{s} {st}")
    s1, b1, _ = call("POST", "/api/arena/otp/send", token=nigar)
    check("göndərmə: 201 (və ya əvvəlki işləmədən qalan 429/423 limiti)", s1 in (201, 429, 423), s1)
    if s1 == 201:
        check("201 cavabı: expires_in=60, resend_after=30, kod cavabda YOXDUR", b1["expires_in"] == 60 and b1["resend_after"] == 30 and "code" not in json.dumps(b1), b1)
    s2, b2, _ = call("POST", "/api/arena/otp/send", token=nigar)
    check("dərhal təkrar göndərmə -> 429 (və ya 423), Retry-After başlığı və retry_after gövdədə", s2 in (429, 423) and int(last_headers.get("retry-after", 0)) == b2["retry_after"] > 0, f"{s2} {b2} {last_headers.get('retry-after')}")
    s, _, _ = call("POST", "/api/arena/otp/verify", {"code": "12345"}, token=nigar)
    check("kod formatı (5 rəqəm) -> 422", s == 422, s)
    s, _, _ = call("POST", "/api/arena/otp/verify", {"code": "000000"}, token=nigar)
    check("səhv kod -> 400 (və ya artıq bloklu 423)", s in (400, 423), s)
    s, _, _ = call("POST", "/api/arena/otp/send")
    check("tokensiz otp/send -> 401", s == 401, s)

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
