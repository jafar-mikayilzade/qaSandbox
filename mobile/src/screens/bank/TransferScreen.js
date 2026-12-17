import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../../api";
import { useAccount } from "../../hooks";
import { formatAzn } from "../../pricing";
import { colors, radius } from "../../theme";
import { Button, Field, Loading, Notice, Title } from "../../ui";

const digits = (s) => s.replace(/\D/g, "");
const group4 = (s) => digits(s).slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");

function Row({ label, value, testID, bold }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.rowBold]} testID={testID}>{value}</Text>
    </View>
  );
}

export default function TransferScreen({ onViewHistory }) {
  const { user } = useAccount();
  const userId = user?.id;
  const [cards, setCards] = useState({ status: "loading", items: [], error: "" });
  const [fromId, setFromId] = useState("");
  const [toText, setToText] = useState("");
  const [amountText, setAmountText] = useState("");
  const [cvv, setCvv] = useState("");
  const [step, setStep] = useState("form"); // form -> confirm -> done
  const [quote, setQuote] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recipient, setRecipient] = useState({ state: "idle" });
  const toDigits = digits(toText);

  const loadCards = (signal) => {
    if (!userId) return;
    api
      .cards(userId, signal)
      .then((items) => {
        setCards({ status: "ready", items, error: "" });
        setFromId((cur) => cur || (items[0] ? String(items[0].id) : ""));
      })
      .catch((err) => {
        if (err.name !== "AbortError") setCards({ status: "error", items: [], error: err.message });
      });
  };

  useEffect(() => {
    const ctrl = new AbortController();
    loadCards(ctrl.signal);
    return () => ctrl.abort();
  }, [userId]);

  useEffect(() => {
    if (toDigits.length !== 16) {
      setRecipient({ state: "idle" });
      return undefined;
    }
    const ctrl = new AbortController();
    setRecipient({ state: "loading" });
    api
      .lookupCard(toDigits, ctrl.signal)
      .then((r) => setRecipient({ state: "ok", name: r.holder_name_masked, brand: r.brand, status: r.status }))
      .catch((err) => {
        if (err.name !== "AbortError") setRecipient({ state: "error", error: err.message });
      });
    return () => ctrl.abort();
  }, [toDigits]);

  const selected = cards.items.find((c) => String(c.id) === fromId);

  async function onContinue() {
    setError("");
    const amount = Number(amountText.replace(",", "."));
    if (!fromId) return setError("Göndərən kartı seçin");
    if (toDigits.length !== 16) return setError("Kart nömrəsi 16 rəqəm olmalıdır");
    if (!amountText.trim() || Number.isNaN(amount) || amount <= 0) return setError("Məbləği düzgün daxil edin");

    setBusy(true);
    try {
      const q = await api.quote({ from_card_id: Number(fromId), to_card_number: toDigits, amount });
      setQuote(q);
      setCvv("");
      setStep("confirm");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function onConfirm() {
    setError("");
    if (!/^\d{3}$/.test(cvv)) return setError("CVV 3 rəqəm olmalıdır");
    setBusy(true);
    try {
      const r = await api.transfer({ from_card_id: Number(fromId), to_card_number: toDigits, amount: quote.amount, cvv });
      setReceipt(r);
      setStep("done");
      loadCards();
    } catch (err) {
      setError(err.message);
      loadCards();
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep("form");
    setToText("");
    setAmountText("");
    setCvv("");
    setQuote(null);
    setReceipt(null);
    setError("");
  }

  if (cards.status === "loading") return <Loading testID="transfer-loading">Kartlar yüklənir…</Loading>;
  if (cards.status === "error") return <View style={{ padding: 16 }}><Notice tone="error" testID="transfer-load-error">{cards.error}</Notice></View>;
  if (cards.items.length === 0) {
    return (
      <View style={{ padding: 16 }} testID="transfer-no-cards">
        <Notice tone="info">Köçürmə üçün kartınız yoxdur.</Notice>
      </View>
    );
  }

  return (
    <ScrollView testID="transfer-page" contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Title sub="Əvvəl ön hesablamanı görürsünüz, sonra CVV ilə təsdiq edirsiniz.">Kartdan karta köçürmə</Title>

      {step === "form" && (
        <View style={styles.panel} testID="transfer-form">
          <Text style={styles.label}>Göndərən kart</Text>
          <View style={styles.cardPicker}>
            {cards.items.map((c) => {
              const active = String(c.id) === fromId;
              return (
                <Pressable
                  key={c.id}
                  testID={`select-from-card-${c.id}`}
                  onPress={() => setFromId(String(c.id))}
                  style={[styles.cardOption, active && styles.cardOptionActive]}
                >
                  <Text style={[styles.cardOptTitle, active && { color: colors.cobalt }]}>
                    {c.card_number_masked} ({c.brand})
                  </Text>
                  <Text style={styles.cardOptMeta}>
                    {formatAzn(c.balance)}
                    {c.status === "BLOCKED" ? " • bloklanıb" : ""}
                    {c.expired ? " • müddəti bitib" : ""}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Field
            label="Alıcı kartı (16 rəqəm)"
            testID="transfer-to-card"
            keyboardType="number-pad"
            placeholder="0000 0000 0000 0000"
            value={toText}
            onChangeText={(t) => setToText(group4(t))}
          />
          {recipient.state === "loading" ? <Text testID="recipient-loading" style={styles.meta}>Yoxlanılır…</Text> : null}
          {recipient.state === "ok" ? (
            <Text style={styles.meta}>
              Alıcı: <Text style={styles.bold} testID="recipient-name">{recipient.name}</Text> ({recipient.brand}
              {recipient.status === "BLOCKED" ? ", bloklanıb" : ""})
            </Text>
          ) : null}
          {recipient.state === "error" ? <Notice tone="error" testID="recipient-error">{recipient.error}</Notice> : null}

          <Field
            label="Məbləğ (AZN)"
            testID="transfer-amount"
            keyboardType="decimal-pad"
            placeholder="0.00"
            value={amountText}
            onChangeText={setAmountText}
          />

          {error ? <Notice tone="error" testID="transfer-error">{error}</Notice> : null}
          <Button label="Davam et" testID="transfer-continue" loading={busy} onPress={onContinue} />
        </View>
      )}

      {step === "confirm" && quote && (
        <View style={styles.panel} testID="transfer-confirm-form">
          <Text style={styles.h2}>Təsdiq</Text>
          <View style={styles.summary}>
            <Row label="Göndərən kart" value={selected?.card_number_masked} testID="confirm-from" />
            <Row label="Alıcı kart" value={quote.to_card_masked} testID="confirm-to" />
            <Row label="Alıcı" value={quote.recipient_name_masked} testID="confirm-recipient" />
            <Row label="Məbləğ" value={formatAzn(quote.amount)} testID="transfer-amount-summary" />
            <Row label="Komissiya" value={formatAzn(quote.fee)} testID="transfer-fee" />
            <Row label="Cəmi çıxılacaq" value={formatAzn(quote.total_debit)} testID="transfer-total" bold />
            <Row label="Əməliyyatdan sonra" value={formatAzn(quote.balance_after)} testID="transfer-balance-after" />
          </View>

          <Field
            label="Göndərən kartın CVV-si"
            testID="transfer-cvv"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={3}
            value={cvv}
            onChangeText={(t) => setCvv(digits(t))}
          />

          {error ? <Notice tone="error" testID="transfer-error">{error}</Notice> : null}
          <View style={styles.btnRow}>
            <Button label="Geri" variant="secondary" testID="transfer-back" onPress={() => { setStep("form"); setError(""); }} style={{ flex: 1 }} />
            <Button label="Təsdiqlə" testID="transfer-confirm" loading={busy} onPress={onConfirm} style={{ flex: 1 }} />
          </View>
        </View>
      )}

      {step === "done" && receipt && (
        <View style={styles.success} testID="transfer-success">
          <Text style={styles.successTitle}>Köçürmə tamamlandı</Text>
          <Row label="Qəbz nömrəsi" value={receipt.reference} testID="transfer-reference" bold />
          <Row label="Məbləğ" value={formatAzn(receipt.amount)} />
          <Row label="Komissiya" value={formatAzn(receipt.fee)} />
          <View style={{ gap: 8, marginTop: 8 }}>
            <Button label="Əməliyyatlara bax" testID="transfer-view-history" onPress={onViewHistory} />
            <Button label="Yeni köçürmə" variant="secondary" testID="transfer-new" onPress={reset} />
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14 },
  panel: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, padding: 16, gap: 12 },
  h2: { fontSize: 20, fontWeight: "800", color: colors.ink },
  label: { fontSize: 15, fontWeight: "700", color: colors.ink },
  cardPicker: { gap: 8 },
  cardOption: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, padding: 10, backgroundColor: colors.sheet },
  cardOptionActive: { borderColor: colors.cobalt, backgroundColor: colors.cobaltTint },
  cardOptTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  cardOptMeta: { fontSize: 13, color: colors.inkSoft, marginTop: 2 },
  meta: { fontSize: 14, color: colors.inkSoft },
  bold: { fontWeight: "700", color: colors.ink },
  summary: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.rule, paddingVertical: 10, gap: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  rowLabel: { fontSize: 14, color: colors.inkSoft },
  rowValue: { fontSize: 15, color: colors.ink },
  rowBold: { fontSize: 17, fontWeight: "800", color: colors.ink },
  btnRow: { flexDirection: "row", gap: 10 },
  success: { backgroundColor: colors.pineTint, borderWidth: 1, borderColor: colors.pine, borderRadius: radius.lg, padding: 16, gap: 10 },
  successTitle: { fontSize: 20, fontWeight: "800", color: colors.pine },
});
