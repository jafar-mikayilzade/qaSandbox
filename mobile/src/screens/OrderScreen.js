import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api } from "../api";
import { useAccount } from "../hooks";
import { formatAzn, lineTotal } from "../pricing";
import { colors, radius } from "../theme";
import { Button, Loading, Notice, PriceBlock, ProductImage, StatusBadge, Title } from "../ui";

function Row({ label, value, testID, bold }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.rowBold]} testID={testID}>{value}</Text>
    </View>
  );
}

export default function OrderScreen({ productId, onBack, onViewOrders, onContinue }) {
  const { user, refreshUser } = useAccount();
  const [load, setLoad] = useState({ status: "loading", product: null, error: "" });
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null);

  const loadProduct = useCallback(
    async (signal) => {
      try {
        const items = await api.products({ signal });
        const product = items.find((p) => p.id === productId);
        setLoad(product ? { status: "ready", product, error: "" } : { status: "missing", product: null, error: "" });
      } catch (err) {
        if (err.name !== "AbortError") setLoad({ status: "error", product: null, error: err.message });
      }
    },
    [productId],
  );

  useEffect(() => {
    const ctrl = new AbortController();
    setLoad({ status: "loading", product: null, error: "" });
    setCreated(null);
    setError("");
    setQty(1);
    loadProduct(ctrl.signal);
    return () => ctrl.abort();
  }, [loadProduct]);

  if (load.status === "loading") return <Loading testID="order-loading">Məhsul yüklənir…</Loading>;
  if (load.status === "error") return <View style={{ padding: 16 }}><Notice tone="error" testID="order-error">{load.error}</Notice></View>;
  if (load.status === "missing") {
    return (
      <View style={{ padding: 16, gap: 12 }} testID="order-missing">
        <Title>Məhsul tapılmadı</Title>
        <Button label="Məhsullara qayıt" variant="secondary" testID="order-back" accessibilityLabel="Back to products button" onPress={onBack} />
      </View>
    );
  }

  const product = load.product;
  const maxQty = Math.max(1, product.stock_count);
  const clamp = (n) => Math.min(maxQty, Math.max(1, n));
  const unit = product.final_price; // qiyməti API hesablayır, sifarişin total_price-ı da eyni dəyərdən çıxır
  const total = lineTotal(unit, qty);
  const outOfStock = product.stock_count <= 0;

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const order = await api.createOrder({ user_id: user.id, product_id: product.id, quantity: qty });
      setCreated(order);
      await Promise.allSettled([refreshUser(), loadProduct()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView testID="order-screen" contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Button label="Məhsullara qayıt" small variant="secondary" testID="order-back" accessibilityLabel="Back to products button" onPress={onBack} style={{ alignSelf: "flex-start" }} />
      <Title>Sifariş yarat</Title>

      <View style={styles.productCard}>
        <ProductImage product={product} testID="order-product-image" style={styles.image} />
        <View style={{ padding: 14, gap: 6 }}>
          <Text style={styles.category}>{product.category}</Text>
          <Text style={styles.pname} testID="order-product-name">{product.name}</Text>
          <PriceBlock product={product} />
          <View style={styles.inline}>
            <Text style={styles.category}>Stokda: </Text>
            <Text style={styles.category} testID="order-stock">{product.stock_count}</Text>
          </View>
        </View>
      </View>

      {created ? (
        <View testID="order-success" style={styles.success}>
          <Text style={styles.successTitle}>Sifariş qəbul edildi</Text>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Sifariş nömrəsi</Text>
            <View style={styles.inline}>
              <Text style={styles.rowBold}>#</Text>
              <Text style={styles.rowBold} testID="order-id">{created.id}</Text>
            </View>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Status</Text>
            <StatusBadge status={created.status} testID="order-status" />
          </View>
          <Row label="Miqdar" value={String(created.quantity)} testID="order-created-quantity" />
          <Row label="Hesabdan çıxıldı" value={formatAzn(created.total_price)} testID="order-charged" bold />
          <View style={{ gap: 8, marginTop: 8 }}>
            <Button label="Sifarişlərimə bax" testID="order-view-orders" accessibilityLabel="View my orders button" onPress={onViewOrders} />
            <Button label="Alışa davam et" variant="secondary" testID="order-continue" accessibilityLabel="Continue shopping button" onPress={onContinue} />
          </View>
        </View>
      ) : (
        <View style={styles.panel}>
          <Text style={styles.h2}>Miqdar</Text>
          <View style={styles.stepper}>
            <Button label="−" testID="order-quantity-decrease" accessibilityLabel="Decrease quantity button" variant="secondary" disabled={qty <= 1 || busy} onPress={() => setQty(clamp(qty - 1))} style={styles.stepBtn} />
            <TextInput
              testID="order-quantity-input"
              accessibilityLabel="Quantity input"
              style={styles.qtyInput}
              value={String(qty)}
              keyboardType="number-pad"
              maxLength={4}
              // Yalnız rəqəm: UI mənfi və ya 0 miqdar göndərmir (API də 1..1000 qaydasını ayrıca yoxlayır)
              onChangeText={(t) => {
                const n = Number.parseInt(t.replace(/[^0-9]/g, ""), 10);
                setQty(Number.isNaN(n) ? 1 : clamp(n));
              }}
            />
            <Button label="+" testID="order-quantity-increase" accessibilityLabel="Increase quantity button" variant="secondary" disabled={qty >= maxQty || busy} onPress={() => setQty(clamp(qty + 1))} style={styles.stepBtn} />
          </View>

          <View style={styles.summary}>
            <Row label="Vahid qiymət" value={formatAzn(unit)} testID="order-unit-price" />
            <Row label="Miqdar" value={String(qty)} />
            <Row label="Cəmi" value={formatAzn(total)} testID="order-total" bold />
            <Row label="Balansınız" value={formatAzn(user.balance)} testID="order-balance" />
          </View>

          {error ? <Notice tone="error" testID="order-error">{error}</Notice> : null}

          <Button
            label={outOfStock ? "Stokda yoxdur" : "Sifarişi təsdiqlə"}
            testID="order-submit"
            accessibilityLabel="Confirm order button"
            disabled={outOfStock}
            loading={busy}
            onPress={submit}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14 },
  productCard: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, overflow: "hidden" },
  image: { width: "100%", aspectRatio: 1.8 },
  category: { fontSize: 14, color: colors.inkSoft },
  pname: { fontSize: 18, fontWeight: "800", color: colors.ink },
  inline: { flexDirection: "row", alignItems: "center" },
  panel: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, padding: 16, gap: 14 },
  h2: { fontSize: 20, fontWeight: "800", color: colors.ink },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: { width: 48, paddingHorizontal: 0 },
  qtyInput: { width: 84, minHeight: 44, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, textAlign: "center", fontSize: 17, color: colors.ink, backgroundColor: colors.sheet },
  summary: { borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: 12, gap: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  rowLabel: { fontSize: 15, color: colors.inkSoft },
  rowValue: { fontSize: 16, color: colors.ink },
  rowBold: { fontSize: 18, fontWeight: "800", color: colors.ink },
  success: { backgroundColor: colors.pineTint, borderWidth: 1, borderColor: colors.pine, borderRadius: radius.lg, padding: 16, gap: 10 },
  successTitle: { fontSize: 20, fontWeight: "800", color: colors.pine },
});
