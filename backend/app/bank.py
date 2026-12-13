"""Bank modulu: kartdan karta köçürmə.

Qaydalar (hamısı yalnız burada, UI heç nə hesablamır):
  * məbləğ 1.00 .. 1000.00 AZN; bir kartdan gündə ən çox 3000.00 AZN
  * komissiya: öz kartlarınız arasında 0, başqasının kartına 1% (min 0.10, max 5.00); göndərən ödəyir
  * 3 ardıcıl səhv CVV kartı bloklayır
Yoxlama ardıcıllığı (ilk uyğun gələn xəta qaytarılır):
  schema 422 -> məbləğ aralığı 400 -> alıcı nömrəsi Luhn 400 -> göndərən kart 404/403 -> göndərən bloklu/müddəti bitib 409
  -> CVV 400 (yalnız köçürmə) -> alıcı kart 404 -> eyni kart 400 -> alıcı bloklu/müddəti bitib 409 -> vəsait 400 -> gündəlik limit 409
"""
import secrets
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from .db import get_conn
from .schemas import Money, UtcDatetime
from .security import Principal, current_user, ensure_self_or_admin

router = APIRouter(prefix="/api/bank", tags=["Bank"])

MIN_AMOUNT = Decimal("1.00")
MAX_AMOUNT = Decimal("1000.00")
DAILY_LIMIT = Decimal("3000.00")
FEE_RATE, FEE_MIN, FEE_MAX = Decimal("0.01"), Decimal("0.10"), Decimal("5.00")
MAX_CVV_ATTEMPTS = 3
CENT = Decimal("0.01")

_CARD_COLS = "id, user_id, card_number, holder_name, expiry_month, expiry_year, balance, status"


# ------------------------------------------------------------------ sxemlər
class CardOut(BaseModel):
    id: int
    user_id: int
    card_number_masked: str
    last4: str
    brand: str
    holder_name: str
    expiry: str = Field(description="MM/YY")
    expired: bool
    balance: Money
    status: str = Field(description="ACTIVE | BLOCKED")


class LookupOut(BaseModel):
    card_number_masked: str
    holder_name_masked: str
    brand: str
    status: str


class QuoteIn(BaseModel):
    from_card_id: int = Field(description="Göndərən kartın ID-si (öz kartınız)")
    to_card_number: str = Field(pattern=r"^\d{16}$", description="Alıcı kartı: 16 rəqəm, boşluqsuz")
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2, description="Məbləğ (AZN), maksimum 2 onluq")

    model_config = {"json_schema_extra": {"examples": [{"from_card_id": 1, "to_card_number": "4111111111111111", "amount": 100}]}}


class TransferIn(QuoteIn):
    cvv: str = Field(pattern=r"^\d{3}$", description="Göndərən kartın 3 rəqəmli CVV-si")

    model_config = {"json_schema_extra": {"examples": [{"from_card_id": 1, "to_card_number": "4111111111111111", "amount": 100, "cvv": "123"}]}}


class QuoteOut(BaseModel):
    from_card_id: int
    to_card_masked: str
    recipient_name_masked: str
    amount: Money
    fee: Money
    total_debit: Money
    balance_after: Money


class TransferOut(BaseModel):
    id: int
    reference: str
    direction: str = Field(description="OUT (göndərilib) | IN (alınıb) | OWN (öz kartlarınız arasında)")
    from_card_masked: str
    to_card_masked: str
    amount: Money
    fee: Money
    status: str
    created_at: UtcDatetime


# ------------------------------------------------------------------ köməkçilər
def luhn_ok(number: str) -> bool:
    total = 0
    for i, ch in enumerate(reversed(number)):
        d = int(ch)
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


def mask(number: str) -> str:
    return f"**** **** **** {number[-4:]}"


def mask_name(name: str) -> str:
    first, *rest = name.split()
    return " ".join([first] + [p[0] + "***" for p in rest])


def brand(number: str) -> str:
    return "VISA" if number.startswith("4") else "MASTERCARD" if number.startswith("5") else "CARD"


def is_expired(month: int, year: int) -> bool:
    now = datetime.now(timezone.utc)
    return (year, month) < (now.year, now.month)  # kart bitmə ayının sonuna qədər keçərlidir


def fee_for(amount: Decimal, same_owner: bool) -> Decimal:
    if same_owner:
        return Decimal("0.00")
    return min(FEE_MAX, max(FEE_MIN, (amount * FEE_RATE).quantize(CENT, ROUND_HALF_UP)))


def card_out(r: dict) -> dict:
    return {
        "id": r["id"], "user_id": r["user_id"], "card_number_masked": mask(r["card_number"]), "last4": r["card_number"][-4:],
        "brand": brand(r["card_number"]), "holder_name": r["holder_name"],
        "expiry": f"{r['expiry_month']:02d}/{r['expiry_year'] % 100:02d}",
        "expired": is_expired(r["expiry_month"], r["expiry_year"]), "balance": r["balance"], "status": r["status"],
    }


_TRANSFER_SELECT = """
    SELECT t.id, t.reference, t.amount, t.fee, t.status, t.created_at,
           fc.card_number AS from_number, fc.user_id AS from_user_id,
           tc.card_number AS to_number,   tc.user_id AS to_user_id
    FROM bank_transfers t
    JOIN cards fc ON fc.id = t.from_card_id
    JOIN cards tc ON tc.id = t.to_card_id
"""


def transfer_out(r: dict, viewer_id: int) -> dict:
    if r["from_user_id"] == viewer_id and r["to_user_id"] == viewer_id:
        direction = "OWN"
    else:
        direction = "OUT" if r["from_user_id"] == viewer_id else "IN"
    return {
        "id": r["id"], "reference": r["reference"], "direction": direction, "from_card_masked": mask(r["from_number"]),
        "to_card_masked": mask(r["to_number"]), "amount": r["amount"], "fee": r["fee"], "status": r["status"],
        "created_at": r["created_at"],
    }


def _prepare(conn, me: Principal, from_card_id: int, to_number: str, amount: Decimal, *, lock: bool, cvv: str | None = None):
    """Quote və köçürmə üçün ortaq yoxlamalar. lock=True olduqda hər iki kart id sırası ilə kilidlənir (deadlock olmasın)."""
    if amount < MIN_AMOUNT:
        raise HTTPException(400, f"Minimum köçürmə məbləği {MIN_AMOUNT} AZN-dir")
    if amount > MAX_AMOUNT:
        raise HTTPException(400, f"Bir əməliyyatda maksimum {MAX_AMOUNT} AZN köçürmək olar")
    if not luhn_ok(to_number):
        raise HTTPException(400, "Alıcı kartının nömrəsi yanlışdır")

    rcv = conn.execute("SELECT id FROM cards WHERE card_number = %s", (to_number,)).fetchone()
    ids = sorted({from_card_id} | ({rcv["id"]} if rcv else set()))
    rows = conn.execute(
        f"SELECT {_CARD_COLS}, failed_cvv_attempts FROM cards WHERE id = ANY(%s) ORDER BY id" + (" FOR UPDATE" if lock else ""),
        (ids,),
    ).fetchall()
    by_id = {r["id"]: r for r in rows}

    sender = by_id.get(from_card_id)
    if sender is None:
        raise HTTPException(404, "Göndərən kart tapılmadı")
    ensure_self_or_admin(me, sender["user_id"])
    if sender["status"] == "BLOCKED":
        raise HTTPException(409, "Göndərən kart bloklanıb")
    if is_expired(sender["expiry_month"], sender["expiry_year"]):
        raise HTTPException(409, "Göndərən kartın müddəti bitib")

    if cvv is not None:
        ok = conn.execute("SELECT cvv_hash = extensions.crypt(%s, cvv_hash) AS ok FROM cards WHERE id = %s", (cvv, sender["id"])).fetchone()["ok"]
        if not ok:
            attempts = sender["failed_cvv_attempts"] + 1
            blocked = attempts >= MAX_CVV_ATTEMPTS
            conn.execute(
                "UPDATE cards SET failed_cvv_attempts = %s, status = CASE WHEN %s THEN 'BLOCKED' ELSE status END WHERE id = %s",
                (attempts, blocked, sender["id"]),
            )
            conn.commit()  # sorğu xəta ilə bitsə də səhv cəhd sayğacı saxlanmalıdır
            raise HTTPException(400, f"CVV yanlışdır. Kart {MAX_CVV_ATTEMPTS} ardıcıl uğursuz cəhddən sonra bloklandı" if blocked
                                else f"CVV yanlışdır (qalan cəhd: {MAX_CVV_ATTEMPTS - attempts})")

    receiver = by_id.get(rcv["id"]) if rcv else None
    if receiver is None:
        raise HTTPException(404, "Alıcı kartı tapılmadı")
    if receiver["id"] == sender["id"]:
        raise HTTPException(400, "Eyni karta köçürmək olmaz")
    if receiver["status"] == "BLOCKED":
        raise HTTPException(409, "Alıcı kartı bloklanıb")
    if is_expired(receiver["expiry_month"], receiver["expiry_year"]):
        raise HTTPException(409, "Alıcı kartının müddəti bitib")

    fee = fee_for(amount, sender["user_id"] == receiver["user_id"])
    total = amount + fee
    if total > sender["balance"]:
        raise HTTPException(400, "Kartda kifayət qədər vəsait yoxdur")

    used = conn.execute(
        """SELECT COALESCE(SUM(amount), 0) AS s FROM bank_transfers
           WHERE from_card_id = %s AND status = 'COMPLETED' AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC')""",
        (sender["id"],),
    ).fetchone()["s"]
    if used + amount > DAILY_LIMIT:
        raise HTTPException(409, f"Gündəlik limit aşılır (limit {DAILY_LIMIT} AZN, bu gün istifadə edilib {used} AZN)")

    return {"sender": sender, "receiver": receiver, "fee": fee, "total": total}


# ------------------------------------------------------------------ kartlar
@router.get("/cards", response_model=list[CardOut], summary="İstifadəçinin kartları")
def list_cards(user_id: int = Query(..., description="Kart sahibinin ID-si"), me: Principal = Depends(current_user)):
    ensure_self_or_admin(me, user_id)
    with get_conn() as conn:
        if conn.execute("SELECT 1 FROM users WHERE id = %s", (user_id,)).fetchone() is None:
            raise HTTPException(404, "İstifadəçi tapılmadı")
        rows = conn.execute(f"SELECT {_CARD_COLS} FROM cards WHERE user_id = %s ORDER BY id", (user_id,)).fetchall()
    return [card_out(r) for r in rows]


@router.get("/cards/lookup", response_model=LookupOut, summary="Alıcı kartını nömrə ilə yoxla (ad maskalanır)")
def lookup_card(card_number: str = Query(..., pattern=r"^\d{16}$", description="16 rəqəm"), me: Principal = Depends(current_user)):
    if not luhn_ok(card_number):
        raise HTTPException(400, "Kart nömrəsi yanlışdır")
    with get_conn() as conn:
        r = conn.execute("SELECT card_number, holder_name, status FROM cards WHERE card_number = %s", (card_number,)).fetchone()
    if r is None:
        raise HTTPException(404, "Kart tapılmadı")
    return {"card_number_masked": mask(card_number), "holder_name_masked": mask_name(r["holder_name"]),
            "brand": brand(card_number), "status": r["status"]}


def _set_status(card_id: int, status: str, me: Principal, admin_only: bool) -> dict:
    with get_conn() as conn:
        card = conn.execute(f"SELECT {_CARD_COLS} FROM cards WHERE id = %s FOR UPDATE", (card_id,)).fetchone()
        if card is None:
            raise HTTPException(404, "Kart tapılmadı")
        if admin_only:
            if me.role != "admin":
                raise HTTPException(403, "Kartı yalnız admin aktiv edə bilər")
        else:
            ensure_self_or_admin(me, card["user_id"])
        if card["status"] == status:
            raise HTTPException(409, f"Kart artıq {status} statusundadır")
        conn.execute("UPDATE cards SET status = %s, failed_cvv_attempts = 0 WHERE id = %s", (status, card_id))
        card = conn.execute(f"SELECT {_CARD_COLS} FROM cards WHERE id = %s", (card_id,)).fetchone()
    return card_out(card)


@router.put("/cards/{id}/block", response_model=CardOut, summary="Kartı blokla (sahibi və ya admin)")
def block_card(id: int, me: Principal = Depends(current_user)):
    return _set_status(id, "BLOCKED", me, admin_only=False)


@router.put("/cards/{id}/unblock", response_model=CardOut, summary="Kartı aktiv et (yalnız admin)")
def unblock_card(id: int, me: Principal = Depends(current_user)):
    return _set_status(id, "ACTIVE", me, admin_only=True)


# ------------------------------------------------------------------ köçürmələr
@router.post("/transfers/quote", response_model=QuoteOut, summary="Köçürmənin ön hesablaması (pul çıxmır, CVV tələb olunmur)")
def quote(body: QuoteIn, me: Principal = Depends(current_user)):
    with get_conn() as conn:
        p = _prepare(conn, me, body.from_card_id, body.to_card_number, body.amount, lock=False)
    s, r = p["sender"], p["receiver"]
    return {"from_card_id": s["id"], "to_card_masked": mask(r["card_number"]), "recipient_name_masked": mask_name(r["holder_name"]),
            "amount": body.amount, "fee": p["fee"], "total_debit": p["total"], "balance_after": s["balance"] - p["total"]}


@router.post("/transfers", response_model=TransferOut, status_code=201, summary="Kartdan karta köçürmə")
def create_transfer(body: TransferIn, me: Principal = Depends(current_user)):
    with get_conn() as conn:
        p = _prepare(conn, me, body.from_card_id, body.to_card_number, body.amount, lock=True, cvv=body.cvv)
        s, r = p["sender"], p["receiver"]
        conn.execute("UPDATE cards SET balance = balance - %s, failed_cvv_attempts = 0 WHERE id = %s", (p["total"], s["id"]))
        conn.execute("UPDATE cards SET balance = balance + %s WHERE id = %s", (body.amount, r["id"]))
        new_id = conn.execute(
            """INSERT INTO bank_transfers (reference, from_card_id, to_card_id, amount, fee, status)
               VALUES (%s, %s, %s, %s, %s, 'COMPLETED') RETURNING id""",
            (secrets.token_hex(6).upper(), s["id"], r["id"], body.amount, p["fee"]),
        ).fetchone()["id"]
        row = conn.execute(f"{_TRANSFER_SELECT} WHERE t.id = %s", (new_id,)).fetchone()
    return transfer_out(row, s["user_id"])


@router.get("/transfers", response_model=list[TransferOut], summary="İstifadəçinin göndərdiyi və aldığı köçürmələr")
def list_transfers(user_id: int = Query(..., description="İstifadəçinin ID-si"), me: Principal = Depends(current_user)):
    ensure_self_or_admin(me, user_id)
    with get_conn() as conn:
        if conn.execute("SELECT 1 FROM users WHERE id = %s", (user_id,)).fetchone() is None:
            raise HTTPException(404, "İstifadəçi tapılmadı")
        rows = conn.execute(
            f"{_TRANSFER_SELECT} WHERE fc.user_id = %s OR tc.user_id = %s ORDER BY t.created_at DESC, t.id DESC", (user_id, user_id)
        ).fetchall()
    return [transfer_out(r, user_id) for r in rows]


@router.get("/transfers/{id}", response_model=TransferOut, summary="Köçürmənin qəbzi (iştirakçı və ya admin)")
def get_transfer(id: int, me: Principal = Depends(current_user)):
    with get_conn() as conn:
        r = conn.execute(f"{_TRANSFER_SELECT} WHERE t.id = %s", (id,)).fetchone()
    if r is None:
        raise HTTPException(404, "Köçürmə tapılmadı")
    if me.role != "admin" and me.id not in (r["from_user_id"], r["to_user_id"]):
        raise HTTPException(403, "Bu əməliyyat üçün icazəniz yoxdur")
    viewer = me.id if me.id in (r["from_user_id"], r["to_user_id"]) else r["from_user_id"]
    return transfer_out(r, viewer)
