import { Link, Outlet } from "react-router-dom";
import { session, useSession } from "../../session";
import { Button, cx } from "../../components/ui";

const LEVEL = {
  easy: { label: "Asan", style: "bg-pine-tint text-pine" },
  medium: { label: "Orta", style: "bg-amber-tint text-amber-ink" },
  hard: { label: "Çətin", style: "bg-signal-tint text-signal" },
};

export function LevelBadge({ level, testId }) {
  return <span data-testid={testId} className={cx("inline-block rounded-md px-2 py-0.5 text-sm font-bold", LEVEL[level].style)}>{LEVEL[level].label}</span>;
}

// Hər çağırış səhifəsinin yuxarısındakı məlumat paneli
export function ChallengeInfo({ level, goal, skills, hint, children }) {
  return (
    <div className="mb-6 rounded-lg border border-rule bg-sheet p-5" data-testid="challenge-info">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <LevelBadge level={level} testId="challenge-level" />
        <p><strong>Məqsəd:</strong> {goal}</p>
      </div>
      <p className="mt-2 text-sm text-ink-soft">Texnikalar: {skills.join(", ")}</p>
      <details className="mt-3" data-testid="challenge-hint">
        <summary className="cursor-pointer font-semibold">İpucu</summary>
        <div className="mt-2 max-w-[70ch] text-ink-soft">{hint}</div>
      </details>
      {children}
    </div>
  );
}

export default function ArenaLayout() {
  const s = useSession();
  return (
    <div>
      <div className="border-b border-rule bg-sheet">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <Link to="/arena" data-testid="arena-back" className="font-semibold text-cobalt underline underline-offset-2">Bütün çağırışlar</Link>
          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link to="/app" data-testid="switch-module-link" className="text-sm font-semibold text-cobalt underline underline-offset-2">Modul seç</Link>
            {s && (
              <>
                <span className="text-sm text-ink-soft">Daxil olub: <strong data-testid="user-name" className="text-ink">{s.user.username}</strong></span>
                <Button variant="secondary" size="sm" data-testid="logout-btn" onClick={() => session.set(null)}>Çıxış</Button>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </div>
    </div>
  );
}
