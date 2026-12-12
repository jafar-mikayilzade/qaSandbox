"""Endpoint-lər."""
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import RedirectResponse

from .config import APP_VERSION
from .db import get_conn
from .pricing import discount_percent, final_price
from .schemas import LoginRequest, LoginResponse, OrderCreate, OrderOut, ProductOut, UserOut
from .security import Principal, create_token, current_user, ensure_self_or_admin

router = APIRouter()

_USER_COLS = "id, username, email, balance, role, created_at"

_ORDER_SELECT = """
    SELECT o.id, o.user_id, o.product_id, p.name AS product_name, o.quantity,
           o.total_price, o.status, o.created_at
    FROM orders o
    JOIN products p ON p.id = o.product_id
"""


# --------------------------------------------------------------------------- System
@router.get("/", include_in_schema=False)
def root():
    return RedirectResponse("/docs")


@router.get("/health", tags=["System"], summary="Server və baza vəziyyəti")
def health():
    """Render-in health check-i və 'server oyanıb?' yoxlaması üçün. Auth tələb etmir."""
    try:
        with get_conn(timeout=5) as conn:
            conn.execute("SELECT 1")
        db_ok = True
    except Exception:
        db_ok = False
    return {"status": "ok", "db": db_ok, "version": APP_VERSION}


# --------------------------------------------------------------------------- Auth
@router.post(
    "/api/auth/login",
    response_model=LoginResponse,
    tags=["Auth"],
    summary="Demo istifadəçi ilə giriş (token qaytarır)",
)
def login(body: LoginRequest):
    with get_conn() as conn:
        # Parollar bcrypt hash kimi saxlanılır, yoxlama bazada (pgcrypto) aparılır.
        # Hash formatında olmayan dəyər (məs. SQL ilə açıq mətn yazılıb) həmişə rədd edilir.
        user = conn.execute(
            rf"""SELECT {_USER_COLS},
                        CASE WHEN password ~ '^\$2[abxy]\$[0-9][0-9]\$'
                             THEN password = extensions.crypt(%s, password)
                             ELSE false END AS password_ok
                 FROM users WHERE username = %s""",
            (body.password, body.username),
        ).fetchone()

    if user is None or not user["password_ok"]:
        raise HTTPException(401, "İstifadəçi adı və ya parol yanlışdır", headers={"WWW-Authenticate": "Bearer"})

    token, ttl = create_token(user)
    public_user = {k: user[k] for k in ("id", "username", "email", "balance", "role", "created_at")}
    return {"access_token": token, "token_type": "bearer", "expires_in": ttl, "user": public_user}


# --------------------------------------------------------------------------- Users
@router.get(
    "/api/users/{id}/profile",
    response_model=UserOut,
    tags=["Users"],
    summary="İstifadəçi məlumatları və cari balans",
)
def get_profile(id: int, me: Principal = Depends(current_user)):
    ensure_self_or_admin(me, id)
    with get_conn() as conn:
        user = conn.execute(f"SELECT {_USER_COLS} FROM users WHERE id = %s", (id,)).fetchone()
    if user is None:
        raise HTTPException(404, "İstifadəçi tapılmadı")
    return user


# --------------------------------------------------------------------------- Products
@router.get(
    "/api/products",
    response_model=list[ProductOut],
    tags=["Products"],
    summary="Məhsulların siyahısı (auth tələb etmir)",
)
def list_products():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, name, category, price, stock_count, image_url FROM products ORDER BY id"
        ).fetchall()
    # Endirimi yalnız backend hesablayır; UI və mobil bu dəyərləri olduğu kimi göstərir
    return [
        {**r, "discount_percent": discount_percent(r["price"]), "final_price": final_price(r["price"])}
        for r in rows
    ]


# --------------------------------------------------------------------------- Orders
@router.post(
    "/api/orders",
    response_model=OrderOut,
    status_code=201,
    tags=["Orders"],
    summary="Yeni sifariş yarat (balansdan pul çıxır, stok azalır, audit_logs-a yazılır)",
)
def create_order(body: OrderCreate, me: Principal = Depends(current_user)):
    ensure_self_or_admin(me, body.user_id)

    with get_conn() as conn:
        # Eyni anda gələn sifarişlər bir-birini pozmasın deyə sətirlər həmişə eyni ardıcıllıqla kilidlənir:
        # istifadəçi -> məhsul
        user = conn.execute("SELECT id, balance FROM users WHERE id = %s FOR UPDATE", (body.user_id,)).fetchone()
        if user is None:
            raise HTTPException(404, "İstifadəçi tapılmadı")
        product = conn.execute(
            "SELECT id, name, price, stock_count FROM products WHERE id = %s FOR UPDATE", (body.product_id,)
        ).fetchone()
        if product is None:
            raise HTTPException(404, "Məhsul tapılmadı")

        qty = body.quantity  # 1..1000: sxem səviyyəsində yoxlanılıb (422)
        if qty > product["stock_count"]:
            raise HTTPException(409, f"Stokda kifayət qədər məhsul yoxdur (mövcud: {product['stock_count']})")

        total = final_price(product["price"]) * qty  # UI-da göstərilən məbləğlə eyni qayda
        if total > user["balance"]:
            raise HTTPException(400, "Balans kifayət deyil")

        conn.execute("UPDATE users SET balance = balance - %s WHERE id = %s", (total, user["id"]))
        conn.execute("UPDATE products SET stock_count = stock_count - %s WHERE id = %s", (qty, product["id"]))
        new_id = conn.execute(
            """INSERT INTO orders (user_id, product_id, quantity, total_price, status)
               VALUES (%s, %s, %s, %s, 'PENDING') RETURNING id""",
            (user["id"], product["id"], qty, total),
        ).fetchone()["id"]
        # audit_logs-a yazılışı DB trigger-i (trg_orders_audit) edir - burada kod yoxdur
        order = conn.execute(f"{_ORDER_SELECT} WHERE o.id = %s", (new_id,)).fetchone()
    return order


@router.get(
    "/api/orders",
    response_model=list[OrderOut],
    tags=["Orders"],
    summary="İstifadəçinin sifariş tarixçəsi",
)
def list_orders(
    user_id: int = Query(..., description="Sifarişləri siyahılanan istifadəçinin ID-si"),
    me: Principal = Depends(current_user),
):
    ensure_self_or_admin(me, user_id)
    with get_conn() as conn:
        if conn.execute("SELECT 1 FROM users WHERE id = %s", (user_id,)).fetchone() is None:
            raise HTTPException(404, "İstifadəçi tapılmadı")
        return conn.execute(
            f"{_ORDER_SELECT} WHERE o.user_id = %s ORDER BY o.created_at DESC, o.id DESC", (user_id,)
        ).fetchall()


@router.put(
    "/api/orders/{id}/cancel",
    response_model=OrderOut,
    tags=["Orders"],
    summary="Sifarişi ləğv et (yalnız PENDING): pul və stok geri qayıdır",
)
def cancel_order(id: int, me: Principal = Depends(current_user)):
    with get_conn() as conn:
        order = conn.execute(
            "SELECT id, user_id, product_id, quantity, total_price, status FROM orders WHERE id = %s FOR UPDATE",
            (id,),
        ).fetchone()
        if order is None:
            raise HTTPException(404, "Sifariş tapılmadı")
        ensure_self_or_admin(me, order["user_id"])

        if order["status"] == "CANCELLED":
            raise HTTPException(409, "Sifariş artıq ləğv edilib")
        if order["status"] != "PENDING":
            raise HTTPException(409, f"Yalnız PENDING sifariş ləğv edilə bilər (cari status: {order['status']})")

        # Kilid ardıcıllığı sifariş yaradanla eynidir (istifadəçi -> məhsul): deadlock olmur
        conn.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (order["user_id"],))
        conn.execute("SELECT id FROM products WHERE id = %s FOR UPDATE", (order["product_id"],))

        conn.execute("UPDATE orders SET status = 'CANCELLED' WHERE id = %s", (id,))
        conn.execute("UPDATE users SET balance = balance + %s WHERE id = %s", (order["total_price"], order["user_id"]))
        # Stok da geri qaytarılır: balans, stok və sifariş statusu eyni transaksiyada dəyişir
        conn.execute(
            "UPDATE products SET stock_count = stock_count + %s WHERE id = %s", (order["quantity"], order["product_id"])
        )
        result = conn.execute(f"{_ORDER_SELECT} WHERE o.id = %s", (id,)).fetchone()
    return result
