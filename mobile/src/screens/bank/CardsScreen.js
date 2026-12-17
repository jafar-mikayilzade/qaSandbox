import { useEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { api } from "../../api";
import { useAccount } from "../../hooks";
import { formatAzn } from "../../pricing";
import { colors, radius } from "../../theme";
import { Button, Loading, Notice, StatusBadge, Title } from "../../ui";

export default function CardsScreen({ onTransfer }) {
  const { user } = useAccount();
  const userId = user?.id;
  const isAdmin = user?.role === "admin";
  const [state, setState] = useState({ status: "loading", items: [], error: "" });
  const [nonce, setNonce] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    const ctrl = new AbortController();
    api
      .cards(userId, ctrl.signal)
      .then((items) => setState({ status: "ready", items, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", items: [], error: err.message });
      });
    return () => ctrl.abort();
  }, [userId, nonce]);

  async function toggleStatus(card, action) {
    setBusyId(card.id);
    setMessage(null);
    try {
      await (action === "block" ? api.blockCard(card.id) : api.unblockCard(card.id));
      setMessage({
        tone: "success",
        text: `${card.card_number_masked} kartı ${action === "block" ? "bloklandı" : "aktiv edildi"}.`,
      });
      setNonce((n) => n + 1);
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  const header = (
    <View style={{ gap: 12 }}>
      <Title sub="Kart nömrələri maskalanır. Kartı özünüz bloklaya bilərsiniz, aktiv etmək yalnız admin üçündür.">Kartlarım</Title>
      <View style={styles.actions}>
        <Button label="Köçürmə et" testID="cards-go-transfer" onPress={onTransfer} />
        <Button label="Yenilə" variant="secondary" testID="cards-refresh" onPress={() => setNonce((n) => n + 1)} />
      </View>
      {message ? <Notice tone={message.tone} testID={message.tone === "error" ? "cards-error" : "cards-message"}>{message.text}</Notice> : null}
      {state.status === "loading" ? <Loading testID="cards-loading">Kartlar yüklənir…</Loading> : null}
      {state.status === "error" ? <Notice tone="error" testID="cards-error">{state.error}</Notice> : null}
      {state.status === "ready" && state.items.length === 0 ? (
        <View testID="cards-empty" style={styles.empty}>
          <Text style={styles.emptyText}>Bu istifadəçinin kartı yoxdur.</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <FlatList
      testID="cards-list"
      data={state.status === "ready" ? state.items : []}
      keyExtractor={(c) => String(c.id)}
      ListHeaderComponent={header}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => setNonce((n) => n + 1)} />}
      renderItem={({ item: c }) => {
        const blocked = c.status === "BLOCKED";
        return (
          <View testID={`card-${c.id}`} style={[styles.card, blocked && styles.cardBlocked]}>
            <View style={styles.rowBetween}>
              <Text style={styles.brand} testID={`card-brand-${c.id}`}>{c.brand}</Text>
              <View style={styles.badges}>
                {c.expired ? (
                  <View style={styles.expiredBadge}>
                    <Text style={styles.expiredText} testID={`card-expired-${c.id}`}>Müddəti bitib</Text>
                  </View>
                ) : null}
                <StatusBadge status={c.status} testID={`card-status-${c.id}`} />
              </View>
            </View>
            <Text style={styles.number} testID={`card-number-${c.id}`}>{c.card_number_masked}</Text>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.metaLabel}>Sahibi</Text>
                <Text style={styles.metaValue} testID={`card-holder-${c.id}`}>{c.holder_name}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.metaLabel}>Bitmə tarixi</Text>
                <Text style={styles.metaValue} testID={`card-expiry-${c.id}`}>{c.expiry}</Text>
              </View>
            </View>
            <Text style={styles.balance} testID={`card-balance-${c.id}`}>{formatAzn(c.balance)}</Text>
            {blocked ? (
              isAdmin ? (
                <Button
                  label="Aktiv et"
                  small
                  variant="secondary"
                  testID={`unblock-btn-${c.id}`}
                  disabled={busyId === c.id}
                  onPress={() => toggleStatus(c, "unblock")}
                  style={{ alignSelf: "flex-start" }}
                />
              ) : (
                <Text style={styles.hint} testID={`card-blocked-hint-${c.id}`}>Aktiv etmək üçün admin lazımdır.</Text>
              )
            ) : (
              <Button
                label="Blokla"
                small
                variant="secondary"
                testID={`block-btn-${c.id}`}
                disabled={busyId === c.id}
                onPress={() => toggleStatus(c, "block")}
                style={{ alignSelf: "flex-start" }}
              />
            )}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 14 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  card: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: 18, gap: 12 },
  cardBlocked: { backgroundColor: colors.inkSoft, borderWidth: 1, borderStyle: "dashed", borderColor: colors.rule },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  badges: { flexDirection: "row", alignItems: "center", gap: 6 },
  brand: { color: colors.bench, fontSize: 18, fontWeight: "800" },
  number: { color: "#FFFFFF", fontSize: 20, fontWeight: "700", letterSpacing: 1.5 },
  metaLabel: { color: "#CBD5DF", fontSize: 12 },
  metaValue: { color: colors.bench, fontSize: 14, fontWeight: "600" },
  balance: { color: "#FFFFFF", fontSize: 24, fontWeight: "800" },
  hint: { color: "#E2E8F0", fontSize: 13 },
  expiredBadge: { backgroundColor: colors.amberTint, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 2 },
  expiredText: { color: colors.amberInk, fontSize: 12, fontWeight: "800" },
  empty: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.rule, borderRadius: radius.lg, padding: 20, backgroundColor: colors.sheet },
  emptyText: { color: colors.inkSoft, fontSize: 15 },
});
