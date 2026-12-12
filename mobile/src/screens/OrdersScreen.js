import { useEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { api } from "../api";
import { useAccount } from "../hooks";
import { formatAzn, formatDateTime } from "../pricing";
import { colors, radius } from "../theme";
import { Button, Loading, Notice, StatusBadge, Title } from "../ui";

export default function OrdersScreen({ onShop }) {
  const { user, refreshUser } = useAccount();
  const userId = user?.id;
  const [state, setState] = useState({ status: "loading", items: [], error: "" });
  const [nonce, setNonce] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    const ctrl = new AbortController();
    api
      .orders(userId, ctrl.signal)
      .then((items) => setState({ status: "ready", items, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", items: [], error: err.message });
      });
    return () => ctrl.abort();
  }, [userId, nonce]);

  async function cancel(order) {
    setBusyId(order.id);
    setMessage(null);
    try {
      await api.cancelOrder(order.id);
      setMessage({ tone: "success", text: `Sifariş #${order.id} ləğv edildi. Balans yeniləndi.` });
      await refreshUser().catch(() => {});
      setNonce((n) => n + 1);
    } catch (err) {
      setMessage({ tone: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  const header = (
    <View style={{ gap: 12 }}>
      <Title sub="Yalnız PENDING statuslu sifarişi ləğv etmək olar. Ləğvdən sonra balansı və stoku yoxlayın.">Sifarişlərim</Title>
      <Button label="Yenilə" small variant="secondary" testID="orders-refresh" accessibilityLabel="Refresh orders button" onPress={() => setNonce((n) => n + 1)} style={{ alignSelf: "flex-start" }} />
      {message ? <Notice tone={message.tone} testID={message.tone === "error" ? "orders-error" : "orders-message"}>{message.text}</Notice> : null}
      {state.status === "loading" ? <Loading testID="orders-loading">Sifarişlər yüklənir…</Loading> : null}
      {state.status === "error" ? <Notice tone="error" testID="orders-error">{state.error}</Notice> : null}
      {state.status === "ready" && state.items.length === 0 ? (
        <View testID="orders-empty" style={styles.empty}>
          <Text style={styles.emptyTitle}>Hələ sifarişiniz yoxdur.</Text>
          <Text style={styles.emptySub}>Məhsullar bölməsindən ilk sifarişi verin.</Text>
          <Button label="Məhsullara bax" testID="orders-shop" accessibilityLabel="Browse products button" onPress={onShop} style={{ marginTop: 8 }} />
        </View>
      ) : null}
    </View>
  );

  return (
    <FlatList
      testID="orders-list"
      data={state.status === "ready" ? state.items : []}
      keyExtractor={(o) => String(o.id)}
      ListHeaderComponent={header}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => setNonce((n) => n + 1)} />}
      renderItem={({ item: o }) => (
        <View testID={`order-row-${o.id}`} style={styles.card}>
          <View style={styles.top}>
            <Text style={styles.oid}>#{o.id}</Text>
            <StatusBadge status={o.status} testID={`order-status-${o.id}`} />
          </View>
          <Text style={styles.pname} testID={`order-product-${o.id}`}>{o.product_name}</Text>
          <View style={styles.inline}>
            <Text style={styles.meta} testID={`order-quantity-${o.id}`}>{o.quantity}</Text>
            <Text style={styles.meta}> ədəd, </Text>
            <Text style={styles.meta} testID={`order-date-${o.id}`}>{formatDateTime(o.created_at)}</Text>
          </View>
          <Text style={styles.total} testID={`order-total-${o.id}`}>{formatAzn(o.total_price)}</Text>
          {o.status === "PENDING" ? (
            <Button
              label={busyId === o.id ? "Ləğv edilir…" : "Ləğv et"}
              variant="danger"
              small
              testID={`cancel-btn-${o.id}`}
              accessibilityLabel={`Cancel order ${o.id} button`}
              disabled={busyId === o.id}
              onPress={() => cancel(o)}
              style={{ alignSelf: "flex-start", marginTop: 4 }}
            />
          ) : null}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12 },
  card: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, padding: 14, gap: 4 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  oid: { fontSize: 18, fontWeight: "800", color: colors.ink },
  pname: { fontSize: 16, fontWeight: "700", color: colors.ink },
  inline: { flexDirection: "row", flexWrap: "wrap" },
  meta: { fontSize: 14, color: colors.inkSoft },
  total: { fontSize: 18, fontWeight: "800", color: colors.ink, marginTop: 2 },
  empty: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.rule, borderRadius: radius.lg, backgroundColor: colors.sheet, padding: 20 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.ink },
  emptySub: { fontSize: 14, color: colors.inkSoft, marginTop: 2 },
});
