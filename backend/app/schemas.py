"""Sorğu / cavab modelləri (Swagger-də göründüyü kimi)."""
from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field, PlainSerializer

# DECIMAL sütunları JSON-da rəqəm kimi qayıdır (Postman / RestAssured üçün rahatdır)
Money = Annotated[Decimal, PlainSerializer(lambda v: float(v), return_type=float, when_used="json")]


def _as_utc(v: datetime) -> datetime:
    # Bazada TIMESTAMP (UTC) saxlanılır; cavabda "Z" ilə qaytarırıq ki, UI düzgün çevirsin
    return v.replace(tzinfo=timezone.utc) if v.tzinfo is None else v


UtcDatetime = Annotated[datetime, AfterValidator(_as_utc)]


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, description="Demo istifadəçi adı")
    password: str = Field(min_length=1, description="Demo parol")

    model_config = {"json_schema_extra": {"examples": [{"username": "ali", "password": "ali123"}]}}


class UserOut(BaseModel):
    id: int
    username: str
    email: str
    balance: Money
    role: str
    created_at: UtcDatetime


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = Field(description="Token ömrü (saniyə)")
    user: UserOut


class ProductOut(BaseModel):
    id: int
    name: str
    category: str
    price: Money = Field(description="Siyahı qiyməti (endirimsiz)")
    discount_percent: int = Field(description="Tətbiq olunan endirim faizi: 100 AZN-dən baha məhsullara 10, qalanlara 0")
    final_price: Money = Field(description="Ödəniləcək vahid qiymət. Sifarişin total_price-ı bundan hesablanır")
    stock_count: int
    image_url: str | None = None


class OrderCreate(BaseModel):
    user_id: int = Field(description="Sifarişi verən istifadəçinin ID-si (tokenin sahibi ilə eyni olmalıdır)")
    product_id: int = Field(description="Məhsulun ID-si")
    quantity: int = Field(ge=1, le=1000, description="Məhsul sayı (1 ilə 1000 arası)")

    model_config = {"json_schema_extra": {"examples": [{"user_id": 1, "product_id": 1, "quantity": 2}]}}


class OrderOut(BaseModel):
    id: int
    user_id: int
    product_id: int
    product_name: str
    quantity: int
    total_price: Money
    status: str = Field(description="PENDING | COMPLETED | CANCELLED")
    created_at: UtcDatetime
