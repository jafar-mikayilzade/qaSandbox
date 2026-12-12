"""PostgreSQL bağlantı hovuzu (psycopg 3)."""
from contextlib import contextmanager

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .config import DATABASE_URL

_pool: ConnectionPool | None = None


def open_pool() -> None:
    global _pool
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL mühit dəyişəni təyin edilməyib.")
    _pool = ConnectionPool(
        conninfo=DATABASE_URL,
        min_size=1,
        max_size=5,
        timeout=15,
        max_idle=120,
        max_lifetime=1800,
        # prepare_threshold=None: Supabase transaction pooler (6543) ilə də işləsin
        kwargs={"row_factory": dict_row, "prepare_threshold": None},
        # Pooler boş bağlantını kəsibsə, istifadədən əvvəl yoxlanılıb yenisi açılır
        check=ConnectionPool.check_connection,
        open=False,
        name="qa-sandbox",
    )
    # wait=False: baza o anda əlçatmaz olsa belə API qalxsın (/health vəziyyəti göstərəcək)
    _pool.open(wait=False)


def close_pool() -> None:
    if _pool is not None:
        _pool.close()


@contextmanager
def get_conn(timeout: float | None = None):
    """Transaksiya daxilində bağlantı verir: blok xətasız bitərsə COMMIT, əks halda ROLLBACK."""
    if _pool is None:
        raise RuntimeError("Bağlantı hovuzu açılmayıb.")
    with _pool.connection(timeout=timeout) as conn:
        yield conn
