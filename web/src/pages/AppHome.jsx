import { Link } from "react-router-dom";
import { useDocumentTitle } from "../hooks";

const CHOICES = [
  {
    to: "/arena",
    testId: "choose-arena",
    title: "Çağırışlar",
    sub: "Müxtəlif çətinlikdə praktika tapşırıqları",
    points: [
      "Dinamik UI: gecikmə, yox olan elementlər, iframe, dialoq, drag-and-drop",
      "Cədvəl: səhifələmə, sıralama, axtarış",
      "Asinxron iş: gözləmə və polling, ləğv",
      "OTP: sürət limiti, müddət, bloklama, kodu bazadan oxumaq",
    ],
    cta: "Çağırışlara keç",
  },
  {
    to: "/bank",
    testId: "choose-bank",
    title: "Bank",
    sub: "Kartdan karta köçürmə",
    points: [
      "Kartlar, alıcı yoxlaması, ön hesablama və CVV ilə təsdiq",
      "Komissiya, məbləğ və gündəlik limitlər",
      "Bloklanmış və müddəti bitmiş kartlar, 3 səhv CVV-dən sonra bloklama",
      "API: /api/bank/*, DB: cards, bank_transfers",
    ],
    cta: "Banka keç",
  },
  {
    to: "/store",
    testId: "choose-shop",
    title: "Mağaza",
    sub: "Məhsul sifarişi",
    points: [
      "Məhsul kataloqu, endirimli qiymət, stok",
      "Sifariş yaratma və ləğv, balans dəyişməsi",
      "Sifariş statusları (PENDING, COMPLETED, CANCELLED)",
      "API: /api/products və /api/orders, DB: products, orders",
    ],
    cta: "Mağazaya keç",
  },
];

export default function AppHome() {
  useDocumentTitle("Test App");
  return (
    <div className="mx-auto max-w-6xl px-4 py-12" data-testid="app-home">
      <h1 className="text-[clamp(1.8rem,5vw,3rem)]">Nəyi test edirsiniz?</h1>
      <p className="mt-3 max-w-[62ch] text-lg text-ink-soft">
        Üç ayrı modul var. Hamısı eyni demo hesablarla işləyir, hər birinin öz API-si və öz cədvəlləri var.
      </p>
      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {CHOICES.map((c) => (
          <Link
            key={c.to}
            to={c.to}
            data-testid={c.testId}
            className="group flex flex-col rounded-lg border border-l-4 border-rule border-l-cobalt bg-sheet p-6 transition-colors hover:border-ink hover:border-l-cobalt"
          >
            <h2 className="text-2xl">{c.title}</h2>
            <p className="mt-1 text-ink-soft">{c.sub}</p>
            <ul className="mt-4 list-disc space-y-1.5 pl-5">
              {c.points.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <span className="mt-6 inline-flex w-fit rounded-md bg-cobalt px-4 py-2 font-semibold text-white group-hover:bg-cobalt-deep">{c.cta}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
