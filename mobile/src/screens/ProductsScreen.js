import { useEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { api } from "../api";
import { useElapsed, useSlowHint } from "../hooks";
import { colors, radius } from "../theme";
import { Button, Loading, Notice, PriceBlock, ProductImage, Title } from "../ui";

function ProductCard({ p, onOrder }) {
  const out = p.stock_count <= 0;
  return (
    <View testID={`product-card-${p.id}`} style={styles.card}>
      <ProductImage product={p} testID={`product-image-${p.id}`} style={styles.image} />
      <View style={styles.cardBody}>
        <Text style={styles.category} testID={`product-category-${p.id}`}>{p.category}</Text>
        <Text style={styles.name} testID={`product-name-${p.id}`}>{p.name}</Text>
        <PriceBlock product={p} />
        <View style={styles.inline}>
          <Text style={[styles.stock, out && styles.stockOut]}>Stokda: </Text>
          <Text style={[styles.stock, out && styles.stockOut]} testID={`product-stock-${p.id}`}>{p.stock_count}</Text>
        </View>
        <Button
          label={out ? "Stokda yoxdur" : "Sifariş et"}
          testID={`buy-btn-${p.id}`}
          accessibilityLabel={`Buy product ${p.id} button`}
          disabled={out}
          onPress={() => onOrder(p.id)}
          style={{ marginTop: 6 }}
        />
      </View>
    </View>
  );
}

export default function ProductsScreen({ onOrder }) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState({ status: "loading", items: [], error: "" });
  const loading = state.status === "loading";
  const slowHint = useSlowHint(loading);
  const elapsed = useElapsed(loading);

  useEffect(() => {
    const ctrl = new AbortController();
    setState((s) => ({ ...s, status: "loading", error: "" }));
    api
      .products({ signal: ctrl.signal })
      .then((items) => setState({ status: "ready", items, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", items: [], error: err.message });
      });
    return () => ctrl.abort();
  }, [nonce]);

  const header = (
    <View style={{ gap: 12 }}>
      <Title sub="Stok və qiymətlər birbaşa bazadan gəlir, 100 AZN-dən baha məhsullara 10% endirim tətbiq olunur.">Məhsullar</Title>
      <Button label="Yenilə" small variant="secondary" testID="products-refresh" accessibilityLabel="Refresh products button" onPress={() => setNonce((n) => n + 1)} style={{ alignSelf: "flex-start" }} />
      {loading ? (
        <View style={styles.loadBox}>
          <Loading testID="products-loading">
            Məhsullar yüklənir… {elapsed > 0 ? `${elapsed} san.` : ""}
            {slowHint ? " Server yuxudan oyanır, bir az çəkə bilər." : ""}
          </Loading>
        </View>
      ) : null}
      {state.status === "error" ? <Notice tone="error" testID="products-error">{state.error}</Notice> : null}
    </View>
  );

  return (
    <FlatList
      testID="products-list"
      data={state.status === "ready" ? state.items : []}
      keyExtractor={(p) => String(p.id)}
      renderItem={({ item }) => <ProductCard p={item} onOrder={onOrder} />}
      ListHeaderComponent={header}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => setNonce((n) => n + 1)} />}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 14 },
  loadBox: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, backgroundColor: colors.sheet },
  card: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, overflow: "hidden" },
  image: { width: "100%", aspectRatio: 1.6 },
  cardBody: { padding: 14, gap: 6 },
  category: { fontSize: 13, color: colors.inkSoft },
  name: { fontSize: 18, fontWeight: "800", color: colors.ink },
  stock: { fontSize: 14, color: colors.inkSoft },
  stockOut: { color: colors.signal, fontWeight: "700" },
  inline: { flexDirection: "row", alignItems: "center" },
});
