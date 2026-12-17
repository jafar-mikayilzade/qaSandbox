import { useCallback, useEffect, useState } from "react";
import { api } from "../../api";
import { useAccount, useDocumentTitle } from "../../hooks";
import { Button, Notice, PageTitle, SqlHint, StatusBadge, cx } from "../../components/ui";
import { ChallengeInfo } from "./ArenaLayout";

const ACTIVE = ["QUEUED", "RUNNING"];
const fieldClass = "mt-1 rounded-md border border-rule bg-sheet px-3 py-2 text-base outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/30";

export default function Jobs() {
  useDocumentTitle("Asinxron iş");
  const { user } = useAccount();
  const userId = user?.id;
  const [name, setName] = useState("Aylıq hesabat");
  const [duration, setDuration] = useState(10);
  const [failEnabled, setFailEnabled] = useState(false);
  const [failAt, setFailAt] = useState(50);
  const [current, setCurrent] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = current && ACTIVE.includes(current.status);

  const loadHistory = useCallback(() => api.jobs(userId).then(setHistory).catch(() => {}), [userId]);
  useEffect(() => { if (userId) loadHistory(); }, [userId, loadHistory]);

  // Polling: iş bitənə qədər hər saniyə vəziyyət soruşulur
  useEffect(() => {
    if (!current || !active) return undefined;
    const t = setInterval(async () => {
      try {
        const j = await api.job(current.id);
        setCurrent(j);
        if (!ACTIVE.includes(j.status)) loadHistory();
      } catch (e) {
        setError(e.message);
      }
    }, 1000);
    return () => clearInterval(t);
  }, [current?.id, active, loadHistory]); // eslint-disable-line react-hooks/exhaustive-deps

  async function start(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const j = await api.createJob({ name, duration_seconds: Number(duration), fail_at_percent: failEnabled ? Number(failAt) : null });
      setCurrent(j);
      loadHistory();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setError("");
    try {
      setCurrent(await api.cancelJob(current.id));
      loadHistory();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div data-testid="jobs-page">
      <PageTitle>Asinxron iş</PageTitle>
      <ChallengeInfo
        level="medium"
        goal="Uzun işin bitməsini sleep olmadan gözləyin və ləğv, xəta, limit hallarını yoxlayın."
        skills={["polling", "gözləmə strategiyası", "status maşını", "ləğv", "limit (3 aktiv iş)", "DB view"]}
        hint={<>Statuslar: QUEUED (ilk saniyə), RUNNING, DONE, FAILED, CANCELLED. İşin vəziyyəti bazada saxlanmır, <code className="code-inline">arena_jobs_v</code> görünüşü vaxtdan hesablayır: eyni anda API, UI və SQL eyni nəticəni göstərməlidir. Xəta halı üçün "xəta ilə bitsin" seçin. Dörd işi eyni anda başladın və limiti görün.</>}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <form onSubmit={start} noValidate data-testid="job-form" className="space-y-4 rounded-lg border border-rule bg-sheet p-5">
          <div>
            <label htmlFor="job-name" className="block font-semibold">İşin adı</label>
            <input id="job-name" data-testid="job-name" className={cx(fieldClass, "w-full")} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="job-duration" className="block font-semibold">Müddət</label>
            <select id="job-duration" data-testid="job-duration" className={fieldClass} value={duration} onChange={(e) => setDuration(e.target.value)}>
              {[3, 5, 10, 20, 30, 60].map((n) => <option key={n} value={n}>{n} saniyə</option>)}
            </select>
          </div>
          <div>
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" data-testid="job-fail-toggle" checked={failEnabled} onChange={(e) => setFailEnabled(e.target.checked)} className="h-4 w-4 accent-cobalt" />
              Xəta ilə bitsin
            </label>
            {failEnabled && (
              <div className="mt-2">
                <label htmlFor="job-fail-at" className="text-sm">Hansı faizdə (1–99)</label>
                <input id="job-fail-at" data-testid="job-fail-at" type="number" min={1} max={99} className={cx(fieldClass, "ml-2 w-24")} value={failAt} onChange={(e) => setFailAt(e.target.value)} />
              </div>
            )}
          </div>
          {error && <Notice tone="error" testId="job-error">{error}</Notice>}
          <Button type="submit" disabled={busy} data-testid="job-start">Başlat</Button>
        </form>

        <div className="space-y-4">
          {current ? (
            <section data-testid="job-panel" className="rounded-lg border border-rule bg-sheet p-5">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg" style={{ fontStretch: "100%" }}>#{current.id}: <span data-testid="job-title">{current.name}</span></h2>
                <StatusBadge status={current.status} testId="job-status" />
                <span className="font-display text-lg font-bold" data-testid="job-percent">{current.progress}%</span>
              </div>
              <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={current.progress} aria-label="İş irəliləyişi" data-testid="job-progress-bar" className="mt-3 h-3 w-full overflow-hidden rounded-full bg-rule">
                <div className={cx("h-full transition-[width] duration-500", current.status === "FAILED" ? "bg-signal" : current.status === "DONE" ? "bg-pine" : "bg-cobalt")} style={{ width: `${current.progress}%` }} />
              </div>
              {current.status === "DONE" && <p data-testid="job-result" className="mt-3 font-semibold text-pine">{current.result}</p>}
              {current.status === "FAILED" && <p data-testid="job-failed-message" role="alert" className="mt-3 font-semibold text-signal">İş {current.progress}% mərhələsində xəta ilə dayandı.</p>}
              {current.status === "CANCELLED" && <p data-testid="job-cancelled-message" className="mt-3 text-ink-soft">İş ləğv edildi ({current.progress}% tamamlanmışdı).</p>}
              <Button variant="danger" size="sm" className="mt-4" data-testid="job-cancel" disabled={!active} onClick={cancel}>Ləğv et</Button>
            </section>
          ) : (
            <div data-testid="job-empty" className="rounded-lg border border-dashed border-rule bg-sheet p-6 text-ink-soft">Hələ iş başlatmamısınız.</div>
          )}

          {history.length > 0 && (
            <ul data-testid="jobs-list" className="space-y-2">
              {history.map((j) => (
                <li key={j.id} data-testid={`job-row-${j.id}`} className="flex flex-wrap items-center gap-3 rounded-md border border-rule bg-sheet px-4 py-2">
                  <span className="font-semibold">#{j.id}</span>
                  <span className="flex-1">{j.name}</span>
                  <span data-testid={`job-row-percent-${j.id}`}>{j.progress}%</span>
                  <StatusBadge status={j.status} testId={`job-row-status-${j.id}`} />
                  <Button variant="secondary" size="sm" data-testid={`job-watch-${j.id}`} onClick={() => setCurrent(j)}>İzlə</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {userId && (
        <div className="mt-6">
          <SqlHint testId="jobs-sql-hint" sql={`SELECT id, name, status, progress, started_at FROM arena_jobs_v WHERE user_id = ${userId} ORDER BY id DESC;\n-- Cədvəldə yalnız başlama vaxtı və parametrlər var:\nSELECT * FROM arena_jobs WHERE user_id = ${userId} ORDER BY id DESC;`} />
        </div>
      )}
    </div>
  );
}
