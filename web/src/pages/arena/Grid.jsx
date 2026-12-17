import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api";
import { API_BASE_URL } from "../../config";
import { useDocumentTitle } from "../../hooks";
import { formatAzn } from "../../pricing";
import { Button, CopyButton, Notice, PageTitle, Spinner, SqlHint, cx } from "../../components/ui";
import { ChallengeInfo } from "./ArenaLayout";

const DEPARTMENTS = ["Engineering", "QA", "Product", "Design", "Support", "Finance"];
const COLUMNS = [["id", "ID"], ["full_name", "Ad Soyad"], ["department", "Departament"], ["salary", "Maaş"], ["hire_date", "İşə qəbul"]];
const fieldClass = "mt-1 rounded-md border border-rule bg-sheet px-3 py-2 text-base outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/30";

export default function Grid() {
  useDocumentTitle("Cədvəl");
  const [sp, setSp] = useSearchParams();
  const intParam = (k, d) => {
    const n = Number(sp.get(k));
    return Number.isInteger(n) && n > 0 ? n : d;
  };
  const page = intParam("page", 1);
  const size = [5, 10, 20, 50].includes(Number(sp.get("size"))) ? Number(sp.get("size")) : 10;
  const sort = COLUMNS.some(([k]) => k === sp.get("sort")) ? sp.get("sort") : "id";
  const dir = sp.get("dir") === "desc" ? "desc" : "asc";
  const q = sp.get("q") || "";
  const department = sp.get("department") || "";
  const [qInput, setQInput] = useState(q);
  const [state, setState] = useState({ status: "loading", data: null, error: "" });

  // Vəziyyət URL-dədir: ?page=2&sort=salary&dir=desc&q=əli  ünvanını birbaşa açıb paylaşmaq olar
  const update = (patch) =>
    setSp(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v === "" || v == null) next.delete(k);
          else next.set(k, String(v));
        }
        return next;
      },
      { replace: true },
    );

  // Axtarış 400 ms gecikmə (debounce) ilə işləyir: yazıb dərhal nəticəni yoxlayan test gözləməlidir
  useEffect(() => {
    if (qInput === q) return undefined;
    const t = setTimeout(() => update({ q: qInput, page: 1 }), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qInput]);
  useEffect(() => setQInput(q), [q]);

  const params = useMemo(() => {
    const p = { page, size, sort, dir };
    if (q) p.q = q;
    if (department) p.department = department;
    return p;
  }, [page, size, sort, dir, q, department]);

  useEffect(() => {
    const ctrl = new AbortController();
    setState((s) => ({ ...s, status: "loading", error: "" }));
    api
      .employees(params, ctrl.signal)
      .then((data) => setState({ status: "ready", data, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", data: null, error: err.message });
      });
    return () => ctrl.abort();
  }, [params]);

  const data = state.data;
  const pages = data?.pages ?? 0;
  const onSort = (col) => update(sort === col ? { dir: dir === "asc" ? "desc" : "asc", page: 1 } : { sort: col, dir: "asc", page: 1 });
  const requestUrl = `${API_BASE_URL}/api/arena/employees?${new URLSearchParams(params)}`;

  return (
    <div data-testid="grid-page">
      <PageTitle>Cədvəl</PageTitle>
      <ChallengeInfo
        level="medium"
        goal="Səhifələmə, sıralama və axtarışı sərhəd hallarda yoxlayın. UI, API və bazanın nəticəsi üst-üstə düşməlidir."
        skills={["pagination", "sorting", "filter", "search", "URL parametrləri", "bərabər dəyərlərdə sabit sıra", "debounce"]}
        hint={<>Yoxlayın: son səhifə, səhifədən kənar (<code className="code-inline">?page=99</code>), maaşı eyni olan sətirlərin sırası, axtarışda <code className="code-inline">%</code> və <code className="code-inline">_</code>, böyük/kiçik hərf, <code className="code-inline">Əli</code> kimi hərflər. UI-ın göndərdiyi sorğu aşağıda göstərilir: eyni sorğunu Postman-da göndərib cavabı müqayisə edin.</>}
      />

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="grid-q" className="block font-semibold">Axtarış (ad, vəzifə)</label>
          <input id="grid-q" data-testid="grid-search" className={cx(fieldClass, "w-64")} value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="məs. Əli" />
        </div>
        <div>
          <label htmlFor="grid-dep" className="block font-semibold">Departament</label>
          <select id="grid-dep" data-testid="grid-department" className={fieldClass} value={department} onChange={(e) => update({ department: e.target.value, page: 1 })}>
            <option value="">Hamısı</option>
            {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="grid-size" className="block font-semibold">Səhifədə</label>
          <select id="grid-size" data-testid="grid-size" className={fieldClass} value={size} onChange={(e) => update({ size: e.target.value, page: 1 })}>
            {[5, 10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
      </div>

      {state.status === "loading" && <p data-testid="grid-loading" role="status" className="mb-3 flex items-center gap-2"><Spinner /> Yüklənir…</p>}
      {state.status === "error" && <Notice tone="error" testId="grid-error">{state.error}</Notice>}

      {data && (
        <div className="overflow-x-auto rounded-lg border border-rule bg-sheet" aria-busy={state.status === "loading"}>
          <table data-testid="grid-table" className="w-full min-w-[40rem] text-left">
            <thead>
              <tr className="border-b border-rule">
                {COLUMNS.map(([key, label]) => (
                  <th key={key} scope="col" aria-sort={sort === key ? (dir === "asc" ? "ascending" : "descending") : "none"} className="px-4 py-2">
                    <button type="button" data-testid={`sort-${key}`} onClick={() => onSort(key)} className="font-semibold hover:text-cobalt">
                      {label}{sort === key ? (dir === "asc" ? " ▲" : " ▼") : ""}
                    </button>
                  </th>
                ))}
                <th className="px-4 py-2 font-semibold">Vəziyyət</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((e) => (
                <tr key={e.id} data-testid={`grid-row-${e.id}`} className="border-b border-rule last:border-b-0">
                  <td className="px-4 py-2" data-testid={`cell-id-${e.id}`}>{e.id}</td>
                  <td className="px-4 py-2" data-testid={`cell-name-${e.id}`}>{e.full_name}</td>
                  <td className="px-4 py-2" data-testid={`cell-department-${e.id}`}>{e.department}</td>
                  <td className="px-4 py-2" data-testid={`cell-salary-${e.id}`}>{formatAzn(e.salary)}</td>
                  <td className="px-4 py-2" data-testid={`cell-hire-${e.id}`}>{e.hire_date}</td>
                  <td className="px-4 py-2" data-testid={`cell-active-${e.id}`}>{e.active ? "Aktiv" : "Qeyri-aktiv"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.items.length === 0 && (
            <div data-testid="grid-empty" className="p-6">
              <p className="font-semibold">Nəticə tapılmadı.</p>
              {data.total > 0 && <Button variant="secondary" size="sm" className="mt-3" data-testid="grid-go-first" onClick={() => update({ page: 1 })}>Birinci səhifəyə qayıt</Button>}
            </div>
          )}
        </div>
      )}

      {data && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" data-testid="page-first" disabled={page <= 1} onClick={() => update({ page: 1 })}>İlk</Button>
          <Button variant="secondary" size="sm" data-testid="page-prev" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>Əvvəlki</Button>
          <span data-testid="grid-page-info" className="font-semibold">
            {data.total === 0 ? "Nəticə yoxdur" : `Səhifə ${data.page} / ${data.pages}, cəmi ${data.total} nəticə`}
          </span>
          <Button variant="secondary" size="sm" data-testid="page-next" disabled={page >= pages} onClick={() => update({ page: page + 1 })}>Növbəti</Button>
          <Button variant="secondary" size="sm" data-testid="page-last" disabled={page >= pages} onClick={() => update({ page: pages })}>Son</Button>
        </div>
      )}

      <div className="mt-6 rounded-lg border border-rule bg-sheet p-4">
        <p className="font-semibold">UI-ın göndərdiyi API sorğusu</p>
        <p className="mt-1 break-all font-mono text-sm" data-testid="grid-request-url">{requestUrl}</p>
        <CopyButton value={requestUrl} label="Sorğunu kopyala" testId="grid-copy-url" className="mt-2" />
      </div>
      <div className="mt-4">
        <SqlHint testId="grid-sql-hint" sql={`SELECT id, full_name, department, salary, hire_date FROM arena_employees ORDER BY salary DESC, id ASC LIMIT 10 OFFSET 0;\nSELECT count(*) FROM arena_employees WHERE full_name ILIKE '%əli%' OR job_title ILIKE '%əli%';`} />
      </div>
    </div>
  );
}
