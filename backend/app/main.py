"""QA Sandbox API - giriş nöqtəsi.

Lokal:   uvicorn app.main:app --reload --env-file .env
Render:  uvicorn app.main:app --host 0.0.0.0 --port $PORT
"""
from contextlib import asynccontextmanager

import psycopg
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import db
from .config import APP_VERSION, CORS_ORIGINS
from .routes import router

DESCRIPTION = """
**QA Sandbox** - UI, mobil, API və PostgreSQL üzərində bir-biri ilə sinxron işləyən test laboratoriyası.
Bu API həm Web, həm də Android tətbiqinə xidmət edir; buradan etdiyiniz dəyişiklik dərhal UI-da və
bazada (DBeaver / DataGrip ilə qa_guest rolu) görünür.

### Necə başlamalı
1. `POST /api/auth/login` ilə giriş edin (aşağıdakı demo hesablardan biri) və cavabdakı **access_token**-i kopyalayın.
2. Yuxarıdakı **Authorize** düyməsinə basıb tokeni yapışdırın.
3. Endpoint-ləri **Try it out** ilə sınayın. Cavab müddəti hər sorğunun altında göstərilir.

### Demo hesablar (başlanğıc balans: 1000.00 AZN)
| İstifadəçi | Parol | Rol |
|---|---|---|
| `ali` (id=1) | `ali123` | user |
| `leyla` (id=2) | `leyla123` | user |
| `murad` (id=3) | `murad123` | user |
| `nigar` (id=4) | `nigar123` | user |
| `admin` (id=5) | `admin123` | admin |

### Qaydalar
* `GET /api/products` açıqdır. Qalan endpoint-lər tokensiz **401** qaytarır.
* İstifadəçi yalnız **öz** profilinə və sifarişlərinə baxa bilər (başqası üçün **403**); `admin` hamısına baxa bilər.
* Yeni sifariş **PENDING** statusu ilə yaranır. Yalnız PENDING sifariş ləğv edilə bilər.
* Məlumatlar hər 6 saatdan bir avtomatik sıfırlanır (00:00, 06:00, 12:00, 18:00 UTC).
* Qiymət qaydası: 100 AZN-dən baha məhsullara **10% endirim** tətbiq olunur (dəqiq 100.00 endirimsizdir). `final_price` və sifarişin `total_price`-ı eyni qaydadan hesablanır.
* `quantity` 1 ilə 1000 arasında olmalıdır, əks halda **422**. Stok çatmasa **409**, balans çatmasa **400**.
* Sifarişi ləğv etdikdə balans və stok **hər ikisi** geri qaytarılır.
"""

TAGS = [
    {"name": "Auth", "description": "Giriş və token"},
    {"name": "Users", "description": "İstifadəçi profili və balans"},
    {"name": "Products", "description": "Məhsul kataloqu"},
    {"name": "Orders", "description": "Sifarişlərin yaradılması, siyahısı və ləğvi"},
    {"name": "System", "description": "Sağlamlıq yoxlaması"},
]


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.open_pool()
    yield
    db.close_pool()


app = FastAPI(
    title="QA Sandbox API",
    version=APP_VERSION,
    description=DESCRIPTION,
    openapi_tags=TAGS,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    swagger_ui_parameters={
        "persistAuthorization": True,
        "displayRequestDuration": True,
        "tryItOutEnabled": True,
    },
)

# Token Authorization başlığı ilə gəlir (cookie yox), buna görə hər origin-ə icazə verə bilərik
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


# ------------------------------------------------ Baza xətaları -> anlaşıqlı JSON cavab
@app.exception_handler(psycopg.DataError)
async def data_error_handler(_: Request, __: psycopg.DataError):
    # məs. rəqəm sütunun tutumundan böyükdür (numeric / integer out of range)
    return JSONResponse(status_code=422, content={"detail": "Göndərilən dəyər icazə verilən diapazondan kənardır"})


@app.exception_handler(psycopg.IntegrityError)
async def integrity_error_handler(_: Request, exc: psycopg.IntegrityError):
    name = getattr(exc.diag, "constraint_name", None) or "naməlum"
    return JSONResponse(status_code=409, content={"detail": f"Bazanın məhdudiyyəti pozuldu: {name}"})


@app.exception_handler(psycopg.OperationalError)
async def db_unavailable_handler(_: Request, __: psycopg.OperationalError):
    return JSONResponse(status_code=503, content={"detail": "Verilənlər bazası hazırda əlçatan deyil, bir az sonra yenidən cəhd edin"})
