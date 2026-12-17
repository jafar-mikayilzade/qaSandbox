import { Link } from "react-router-dom";
import { useDocumentTitle } from "../../hooks";
import { LevelBadge } from "./ArenaLayout";

const CHALLENGES = [
  { to: "/arena/dynamic", id: "dynamic", level: "easy", title: "Dinamik elementlər", layers: "UI", login: false,
    goal: "Gecikən, yox olan və dəyişən elementlərlə sabit test yazın.",
    skills: "explicit wait, locator seçimi, iframe, dialoqlar, drag-and-drop, yeni tab, fayl seçimi" },
  { to: "/arena/grid", id: "grid", level: "medium", title: "Cədvəl", layers: "UI, API, DB", login: false,
    goal: "Səhifələmə, sıralama və axtarışı sərhəd hallarda yoxlayın.",
    skills: "pagination, sorting, filter, search, URL parametrləri, bərabər dəyərlərdə sabit sıra" },
  { to: "/arena/jobs", id: "jobs", level: "medium", title: "Asinxron iş", layers: "UI, API, DB", login: true,
    goal: "Uzun işi gözləmədən sleep olmadan avtomatlaşdırın, ləğv və xəta hallarını yoxlayın.",
    skills: "polling, gözləmə strategiyası, status maşını, ləğv, limit, DB view" },
  { to: "/arena/otp", id: "otp", level: "hard", title: "OTP və sürət limiti", layers: "UI, API, DB", login: true,
    goal: "Vaxtla bağlı qaydaları yoxlayın: cooldown, müddət, bloklama, saatlıq limit.",
    skills: "429 / 423 / 410, Retry-After, taymerlər, kodu DB-dən oxumaq, vaxtı DB-də dəyişmək" },
];

export default function ArenaHome() {
  useDocumentTitle("Çağırışlar");
  return (
    <div data-testid="arena-home">
      <h1 className="text-[clamp(1.8rem,5vw,2.6rem)]">Çağırışlar</h1>
      <p className="mt-3 max-w-[64ch] text-lg text-ink-soft">
        Hər çağırış bir QA bacarığını məşq etdirir. Asandan çətinə doğru gedin: hər səhifədə məqsəd, texnikalar və ipucu var.
      </p>
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {CHALLENGES.map((c) => (
          <Link key={c.id} to={c.to} data-testid={`arena-card-${c.id}`}
            className="flex flex-col rounded-lg border border-l-4 border-rule border-l-cobalt bg-sheet p-5 transition-colors hover:border-ink hover:border-l-cobalt">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl">{c.title}</h2>
              <LevelBadge level={c.level} />
              <span className="text-sm text-ink-soft">{c.layers}</span>
            </div>
            <p className="mt-2">{c.goal}</p>
            <p className="mt-2 text-sm text-ink-soft">{c.skills}</p>
            {c.login && <p className="mt-2 text-sm font-semibold">Giriş tələb olunur (demo hesab).</p>}
          </Link>
        ))}
      </div>
    </div>
  );
}
