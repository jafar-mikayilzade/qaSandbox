import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { api } from "../api";
import { formatAzn } from "../pricing";
import { colors, radius } from "../theme";

export default function ProductsScreen({ onOrder, onSelectProduct }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const data = await api.products();
      setItems(Array.isArray(data) ? data : data?.items || data?.products || []);
    } catch (e) {
      setError(e?.message || "Məhsullar yüklənmədi");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function handleSelect(product, fallbackId) {
    const id = product?.id ?? fallbackId;
    if (onOrder) onOrder(id);
    else if (onSelectProduct) onSelectProduct(product);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.cobalt} />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }
    >
      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {items.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.empty}>Hal-hazırda məhsul yoxdur.</Text>
        </View>
      ) : (
        items.map((p, idx) => {
          const id = p?.id ?? idx;
          const price = p?.price ?? p?.amount ?? 0;
          return (
            <TouchableOpacity
              key={String(id)}
              style={styles.card}
              activeOpacity={0.8}
              onPress={() => handleSelect(p, id)}
            >
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{p?.name || p?.title || `Məhsul #${id}`}</Text>
                  {p?.description ? <Text style={styles.desc}>{p.description}</Text> : null}
                </View>
                <Text style={styles.price}>{formatAzn(price)}</Text>
              </View>
              <TouchableOpacity style={styles.btn} onPress={() => handleSelect(p, id)}>
                <Text style={styles.btnText}>Sifariş et</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  center: { padding: 24, alignItems: "center" },
  card: {
    backgroundColor: colors.sheet,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 14,
    gap: 8,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  name: { fontSize: 15, fontWeight: "700", color: colors.ink },
  desc: { fontSize: 13, color: colors.inkSoft, marginTop: 2 },
  price: { fontSize: 14, fontWeight: "700", color: colors.cobalt },
  btn: {
    backgroundColor: colors.cobalt,
    borderRadius: radius.md,
    paddingVertical: 9,
    alignItems: "center",
    marginTop: 4,
  },
  btnText: { color: "#FFFFFF", fontWeight: "600", fontSize: 14 },
  empty: { fontSize: 14, color: colors.inkSoft, textAlign: "center" },
  errorBox: { backgroundColor: colors.signalTint, borderRadius: radius.md, padding: 10 },
  errorText: { color: colors.signal, fontSize: 13, fontWeight: "600" },
});
