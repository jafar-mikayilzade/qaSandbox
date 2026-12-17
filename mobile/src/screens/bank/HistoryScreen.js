import { useEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { api } from "../../api";
import { useAccount } from "../../hooks";
import { formatAzn, formatDateTime } from "../../pricing";
import { colors, radius } from "../../theme";
import { Button, Loading, Notice, StatusBadge, Title } from "../../ui";

const DIRECTION = {
  OUT: { label: "Göndərilib", bg: colors.signalTint, fg: colors.signal },
  IN: { label: "Alınıb", bg: colors.pineTint, fg: colors.pine },
  OWN: { label: "Öz kartlarım", bg: colors.cobaltTint, fg: colors.cobalt },
};

export default function HistoryScreen({ onTransfer }) {
  const { user } = useAccount();
  const userId = user?.id;
  const [state, setState] = useState({ status: "loading", items: [], error: "" });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!userId) return undefined;
    const ctrl = new AbortController();
    api
      .transfers(userId, ctrl.signal)
      .then((items) => setState({ status: "ready", items, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", items: [], error: err.message });
      });
    return () => ctrl.abort();
  }, [userId, nonce]);

  const header = (
    <View style={{ gap: 12 }}>
      <Title sub="Göndərdiyiniz və aldığınız köçürmələr.">Əməliyyatlar</Title>
      <Button label="Yenilə" small variant="secondary" testID="transfers-refresh" onPress={() => setNonce((n) => n + 1)} style={{ alignSelf: "flex-start" }} />
      {state.status === "loading" ? <Loading testID="transfers-loading">Yüklənir…</Loading> : null}
      {state.status === "error" ? <Notice tone="error" testID="transfers-error">{state.error}</Notice> : null}
      {state.status === "ready" && state.items.length === 0 ? (
        <View testID="transfers-empty" style={styles.empty}>
          <Text style={styles.emptyTitle}>Hələ köçürmə yoxdur.</Text>
          <Button label="Köçürmə et" onPress={onTransfer} style={{ marginTop: 10 }} />
        </View>
      ) : null}
    </View>
  );

  return (
    <FlatList
      testID="transfers-list"
      data={state.status === "ready" ? state.items : []}
      keyExtractor={(t) => String(t.id)}
      ListHeaderComponent={header}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => setNonce((n) => n + 1)} />}
      renderItem={({ item: t }) => {
        const d = DIRECTION[t.direction] || DIRECTION.OUT;
        return (
          <View testID={`transfer-row-${t.id}`} style={styles.card}>
            <View style={styles.top}>
              <View style={[styles.dirBadge, { backgroundColor: d.bg }]}>
                <Text style={[styles.dirText, { color: d.fg }]} testID={`transfer-direction-${t.id}`}>{d.label}</Text>
              </View>
              <StatusBadge status={t.status} testID={`transfer-status-${t.id}`} />
            </View>
            <Text style={styles.cards}>{t.from_card_masked} → {t.to_card_masked}</Text>
            <View style={styles.top}>
              <Text style={styles.meta} testID={`transfer-date-${t.id}`}>{formatDateTime(t.created_at)}</Text>
              <Text style={styles.meta}>Qəbz: <Text style={styles.bold} testID={`transfer-ref-${t.id}`}>{t.reference}</Text></Text>
            </View>
            <View style={styles.top}>
              <Text style={styles.amount} testID={`transfer-amount-${t.id}`}>{formatAzn(t.amount)}</Text>
              <Text style={styles.meta}>Komissiya: <Text testID={`transfer-fee-${t.id}`}>{formatAzn(t.fee)}</Text></Text>
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  card: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, padding: 14, gap: 6 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  dirBadge: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 2 },
  dirText: { fontSize: 12, fontWeight: "800" },
  cards: { fontSize: 14, fontWeight: "600", color: colors.ink },
  meta: { fontSize: 13, color: colors.inkSoft },
  bold: { fontWeight: "700", color: colors.ink },
  amount: { fontSize: 18, fontWeight: "800", color: colors.ink },
  empty: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.rule, borderRadius: radius.lg, padding: 20, backgroundColor: colors.sheet },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.ink },
});
