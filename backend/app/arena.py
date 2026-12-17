"""Çağırışlar (Arena): cədvəl, asinxron iş, OTP və sürət limiti.

Cədvəl : GET /employees          səhifələmə, sıralama (sabit), axtarış (%, _ hərfi kimi), filtrlər
Asinxron: /jobs                   vəziyyət bazada vaxtdan hesablanır (arena_jobs_v), ayrıca worker yoxdur
OTP    : /otp/send, /otp/verify   cooldown 30 san., saatda 5 kod, kod 60 san., 3 səhvdən sonra 120 san. blok
          Kod yalnız bazadadır (arena_otps): DBeaver ilə oxuyub UI/API-də istifadə edin.
"""
import math
import secrets
from datetime import date
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from .db import get_conn
from .schemas import Money, UtcDatetime
from .security import Principal, current_user, ensure_self_or_admin

router = APIRouter(prefix="/api/arena", tags=["Arena"])

NOW_UTC = "(NOW() AT TIME ZONE 'UTC')"


# ============================================================ 1. İşçilər cədvəli
class EmployeeOut(BaseModel):
    id: int
    full_name: str
    department: str
    job_title: str
    salary: Money
    hire_date: date
    active: bool


class EmployeePage(BaseModel):
    items: list[EmployeeOut]
    page: int
    size: int
    total: int
    pages: int = Field(description="Ümumi səhifə sayı (nəticə yoxdursa 0)")
    sort: str
    dir: str


@router.get("/employees", response_model=EmployeePage, summary="İşçilər: səhifələmə, sıralama, axtarış, filtr (auth tələb etmir)")
def list_employees(
    page: int = Query(1, ge=1, le=100000),
    size: int = Query(10, ge=1, le=50),
    sort: Literal["id", "full_name", "department", "salary", "hire_date"] = "id",
    dir: Literal["asc", "desc"] = "asc",
    q: str | None = Query(None, max_length=50, description="Ad və vəzifədə axtarış (böyük/kiçik hərf fərq etmir, % və _ adi simvoldur)"),
    department: str | None = Query(None, max_length=30),
    active: bool | None = None,
    min_salary: Decimal | None = Query(None, ge=0),
    max_salary: Decimal | None = Query(None, ge=0),
):
    if min_salary is not None and max_salary is not None and min_salary > max_salary:
        raise HTTPException(400, "min_salary max_salary-dən böyük ola bilməz")

    where, params = [], []
    if q and q.strip():
        like = "%" + q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        where.append("(full_name ILIKE %s ESCAPE '\\' OR job_title ILIKE %s ESCAPE '\\')")
        params += [like, like]
    if department:
        where.append("department = %s")
        params.append(department)
    if active is not None:
        where.append("active = %s")
        params.append(active)
    if min_salary is not None:
        where.append("salary >= %s")
        params.append(min_salary)
    if max_salary is not None:
        where.append("salary <= %s")
        params.append(max_salary)
    clause = ("WHERE " + " AND ".join(where)) if where else ""

    with get_conn() as conn:
        total = conn.execute(f"SELECT count(*) AS n FROM arena_employees {clause}", params).fetchone()["n"]
        rows = conn.execute(
            f"SELECT id, full_name, department, job_title, salary, hire_date, active FROM arena_employees {clause} "
            f"ORDER BY {sort} {dir}, id ASC LIMIT %s OFFSET %s",  # ikinci açar (id) bərabər dəyərlərdə sıranı sabit saxlayır
            params + [size, (page - 1) * size],
        ).fetchall()
    return {"items": rows, "page": page, "size": size, "total": total, "pages": math.ceil(total / size), "sort": sort, "dir": dir}


@router.get("/employees/{id}", response_model=EmployeeOut, summary="Tək işçi")
def get_employee(id: int):
    with get_conn() as conn:
        r = conn.execute("SELECT id, full_name, department, job_title, salary, hire_date, active FROM arena_employees WHERE id = %s", (id,)).fetchone()
    if r is None:
        raise HTTPException(404, "İşçi tapılmadı")
    return r


# ============================================================ 2. Asinxron iş
class JobIn(BaseModel):
    name: str = Field(min_length=1, max_length=60, description="İşin adı")
    duration_seconds: int = Field(10, ge=3, le=60, description="İşin müddəti (saniyə)")
    fail_at_percent: int | None = Field(None, ge=1, le=99, description="Verilərsə iş bu faizdə FAILED olur")

    model_config = {"json_schema_extra": {"examples": [{"name": "Aylıq hesabat", "duration_seconds": 10}]}}

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Ad boş ola bilməz")
        return v


class JobOut(BaseModel):
    id: int
    user_id: int
    name: str
    duration_seconds: int
    fail_at_percent: int | None
    progress: int = Field(description="0..100")
    status: str = Field(description="QUEUED | RUNNING | DONE | FAILED | CANCELLED")
    started_at: UtcDatetime
    cancelled_at: UtcDatetime | None = None
    result: str | None = Field(None, description="Yalnız DONE olduqda")


_JOB_COLS = "id, user_id, name, duration_seconds, fail_at_percent, started_at, cancelled_at, progress, status"
_ACTIVE = ("QUEUED", "RUNNING")


def job_out(r: dict) -> dict:
    return {**r, "result": f"Hesabat «{r['name']}» hazırdır ({r['duration_seconds']} san.)" if r["status"] == "DONE" else None}


@router.post("/jobs", response_model=JobOut, status_code=201, summary="Uzun işi başlat (QUEUED -> RUNNING -> DONE | FAILED)")
def create_job(body: JobIn, me: Principal = Depends(current_user)):
    with get_conn() as conn:
        conn.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (me.id,))  # eyni istifadəçinin paralel sorğuları sıralanır
        active = conn.execute("SELECT count(*) AS n FROM arena_jobs_v WHERE user_id = %s AND status IN ('QUEUED', 'RUNNING')", (me.id,)).fetchone()["n"]
        if active >= 3:
            raise HTTPException(409, "Eyni anda ən çox 3 aktiv iş ola bilər")
        new_id = conn.execute(
            "INSERT INTO arena_jobs (user_id, name, duration_seconds, fail_at_percent) VALUES (%s, %s, %s, %s) RETURNING id",
            (me.id, body.name, body.duration_seconds, body.fail_at_percent),
        ).fetchone()["id"]
        row = conn.execute(f"SELECT {_JOB_COLS} FROM arena_jobs_v WHERE id = %s", (new_id,)).fetchone()
    return job_out(row)


@router.get("/jobs", response_model=list[JobOut], summary="İstifadəçinin son 20 işi")
def list_jobs(user_id: int = Query(...), me: Principal = Depends(current_user)):
    ensure_self_or_admin(me, user_id)
    with get_conn() as conn:
        rows = conn.execute(f"SELECT {_JOB_COLS} FROM arena_jobs_v WHERE user_id = %s ORDER BY id DESC LIMIT 20", (user_id,)).fetchall()
    return [job_out(r) for r in rows]


@router.get("/jobs/{id}", response_model=JobOut, summary="İşin cari vəziyyəti (polling üçün)")
def get_job(id: int, me: Principal = Depends(current_user)):
    with get_conn() as conn:
        row = conn.execute(f"SELECT {_JOB_COLS} FROM arena_jobs_v WHERE id = %s", (id,)).fetchone()
    if row is None:
        raise HTTPException(404, "İş tapılmadı")
    ensure_self_or_admin(me, row["user_id"])
    return job_out(row)


@router.post("/jobs/{id}/cancel", response_model=JobOut, summary="İşi ləğv et (yalnız QUEUED və ya RUNNING)")
def cancel_job(id: int, me: Principal = Depends(current_user)):
    with get_conn() as conn:
        base = conn.execute("SELECT id, user_id FROM arena_jobs WHERE id = %s FOR UPDATE", (id,)).fetchone()
        if base is None:
            raise HTTPException(404, "İş tapılmadı")
        ensure_self_or_admin(me, base["user_id"])
        status = conn.execute("SELECT status FROM arena_jobs_v WHERE id = %s", (id,)).fetchone()["status"]
        if status not in _ACTIVE:
            raise HTTPException(409, f"{status} statusunda olan iş ləğv edilə bilməz")
        conn.execute(f"UPDATE arena_jobs SET cancelled_at = {NOW_UTC} WHERE id = %s", (id,))
        row = conn.execute(f"SELECT {_JOB_COLS} FROM arena_jobs_v WHERE id = %s", (id,)).fetchone()
    return job_out(row)


# ============================================================ 3. OTP və sürət limiti
OTP_TTL, RESEND_COOLDOWN, MAX_SENDS_PER_HOUR, MAX_ATTEMPTS, LOCK_SECONDS = 60, 30, 5, 3, 120


class OtpSendOut(BaseModel):
    message: str
    expires_in: int = Field(description="Kodun qalan ömrü (saniyə)")
    resend_after: int = Field(description="Yenidən göndərməyə qədər (saniyə)")


class OtpStatusOut(BaseModel):
    has_active_code: bool
    expires_in: int
    resend_after: int
    locked_for: int
    attempts_left: int
    used: bool


class OtpVerifyIn(BaseModel):
    code: str = Field(pattern=r"^\d{6}$", description="6 rəqəmli kod")


class OtpVerifyOut(BaseModel):
    verified: bool
    message: str


def _limited(status: int, detail: str, wait: int, **extra) -> JSONResponse:
    """429 / 423 cavabı: gövdədə retry_after, başlıqda Retry-After."""
    return JSONResponse(status_code=status, content={"detail": detail, "retry_after": wait, **extra}, headers={"Retry-After": str(wait)})


_LATEST = f"""
    SELECT id, code, attempts, used_at,
           GREATEST(0, CEIL(EXTRACT(EPOCH FROM (expires_at - {NOW_UTC}))))::int AS expires_in,
           GREATEST(0, CEIL(EXTRACT(EPOCH FROM (locked_until - {NOW_UTC}))))::int AS locked_for,
           GREATEST(0, CEIL({RESEND_COOLDOWN} - EXTRACT(EPOCH FROM ({NOW_UTC} - created_at))))::int AS resend_after
    FROM arena_otps WHERE user_id = %s ORDER BY id DESC LIMIT 1
"""


def _attempts(last: dict) -> int:
    # Blokun müddəti bitibsə səhv cəhd sayğacı sıfırdan başlayır
    return 0 if last["attempts"] >= MAX_ATTEMPTS and last["locked_for"] == 0 else last["attempts"]


@router.post("/otp/send", response_model=OtpSendOut, status_code=201, summary="OTP kodu göndər (kod yalnız bazaya yazılır)",
             responses={423: {"description": "Hesab bloklanıb"}, 429: {"description": "Cooldown və ya saatlıq limit; Retry-After başlığı var"}})
def otp_send(me: Principal = Depends(current_user)):
    with get_conn() as conn:
        conn.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (me.id,))
        last = conn.execute(_LATEST, (me.id,)).fetchone()
        if last and last["locked_for"] > 0:
            return _limited(423, "Hesab müvəqqəti bloklanıb", last["locked_for"])
        if last and last["resend_after"] > 0:
            return _limited(429, f"Yeni kod {RESEND_COOLDOWN} saniyədən tez göndərilə bilməz", last["resend_after"])
        hour = conn.execute(
            f"""SELECT count(*) AS n, CEIL(3600 - EXTRACT(EPOCH FROM ({NOW_UTC} - MIN(created_at))))::int AS wait
                FROM arena_otps WHERE user_id = %s AND created_at > {NOW_UTC} - interval '1 hour'""",
            (me.id,),
        ).fetchone()
        if hour["n"] >= MAX_SENDS_PER_HOUR:
            return _limited(429, f"Saatlıq limit aşıldı (ən çox {MAX_SENDS_PER_HOUR} kod)", max(1, hour["wait"]))
        # Əvvəlki istifadə olunmamış kodlar etibarsız olur
        conn.execute(f"UPDATE arena_otps SET expires_at = LEAST(expires_at, {NOW_UTC}) WHERE user_id = %s AND used_at IS NULL AND expires_at > {NOW_UTC}", (me.id,))
        conn.execute(
            f"INSERT INTO arena_otps (user_id, code, expires_at) VALUES (%s, %s, {NOW_UTC} + make_interval(secs => %s))",
            (me.id, f"{secrets.randbelow(10**6):06d}", OTP_TTL),
        )
    return {"message": "Kod göndərildi. Test mühitində kodu arena_otps cədvəlindən oxuyun.", "expires_in": OTP_TTL, "resend_after": RESEND_COOLDOWN}


@router.get("/otp/status", response_model=OtpStatusOut, summary="OTP vəziyyəti (taymerlər üçün)")
def otp_status(me: Principal = Depends(current_user)):
    with get_conn() as conn:
        last = conn.execute(_LATEST, (me.id,)).fetchone()
    if last is None:
        return {"has_active_code": False, "expires_in": 0, "resend_after": 0, "locked_for": 0, "attempts_left": MAX_ATTEMPTS, "used": False}
    active = last["used_at"] is None and last["expires_in"] > 0
    return {"has_active_code": active, "expires_in": last["expires_in"] if active else 0, "resend_after": last["resend_after"],
            "locked_for": last["locked_for"], "attempts_left": max(0, MAX_ATTEMPTS - _attempts(last)), "used": last["used_at"] is not None}


@router.post("/otp/verify", response_model=OtpVerifyOut, summary="OTP kodunu təsdiqlə",
             responses={400: {"description": "Kod yanlışdır"}, 404: {"description": "Aktiv kod yoxdur"}, 409: {"description": "Kod artıq istifadə olunub"},
                        410: {"description": "Kodun müddəti bitib"}, 423: {"description": "3 səhv cəhddən sonra bloklanıb"}})
def otp_verify(body: OtpVerifyIn, me: Principal = Depends(current_user)):
    with get_conn() as conn:
        conn.execute("SELECT id FROM users WHERE id = %s FOR UPDATE", (me.id,))
        last = conn.execute(_LATEST, (me.id,)).fetchone()
        if last is None:
            raise HTTPException(404, "Aktiv kod yoxdur. Əvvəl kod göndərin")
        if last["locked_for"] > 0:
            return _limited(423, "Hesab müvəqqəti bloklanıb", last["locked_for"], attempts_left=0)
        if last["used_at"] is not None:
            raise HTTPException(409, "Kod artıq istifadə olunub")
        if last["expires_in"] <= 0:
            raise HTTPException(410, "Kodun müddəti bitib")
        if body.code != last["code"]:
            attempts = _attempts(last) + 1
            if attempts >= MAX_ATTEMPTS:
                conn.execute(f"UPDATE arena_otps SET attempts = %s, locked_until = {NOW_UTC} + make_interval(secs => %s) WHERE id = %s",
                             (attempts, LOCK_SECONDS, last["id"]))
                return _limited(423, f"Kod yanlışdır. {MAX_ATTEMPTS} səhv cəhddən sonra hesab {LOCK_SECONDS} saniyəlik bloklandı", LOCK_SECONDS, attempts_left=0)
            conn.execute("UPDATE arena_otps SET attempts = %s WHERE id = %s", (attempts, last["id"]))
            # Cavab qaytarılır (istisna atılmır): sayğac commit olunur
            return JSONResponse(status_code=400, content={"detail": f"Kod yanlışdır (qalan cəhd: {MAX_ATTEMPTS - attempts})", "attempts_left": MAX_ATTEMPTS - attempts})
        conn.execute(f"UPDATE arena_otps SET used_at = {NOW_UTC} WHERE id = %s", (last["id"],))
    return {"verified": True, "message": "Kod təsdiqləndi"}
