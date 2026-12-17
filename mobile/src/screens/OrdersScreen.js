import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../api";
import { useAccount } from "../hooks";
import { formatAzn, formatDateTime } from "../pricing";
import { session } from "../session";
import { colors, radius } from "../theme";

export default function OrdersScreen() {
  const { user } = useAccount();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const sess = session.get() || {};
      const rawId = user?.id ?? sess?.userId ?? sess?.user?.id ?? sess?.id;
      const numericId = Number(rawId);

      if (!Number.isInteger(numericId) || numericId <= 0) {
        setOrders([]);
        setError("İstifadəçi ID-si düzgün deyil. Yenidən daxil olun.");
        return;
      }

      const data = await api.orders(numericId);
      setOrders(Array.isArray(data) ? data : data?.items || data?.orders || []);
    } catch (e) {
      setError(e?.message || "Sifarişlər yüklənmədi");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    load();
  }, [load]);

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

      {orders.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.empty}>Sifariş tarixçəsi boşdur.</Text>
        </View>
      ) : (
        orders.map((o, idx) => {
          const id = o?.id ?? idx;
          return (
            <View key={String(id)} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.title}>Sifariş #{id}</Text>
                <Text style={styles.amount}>{formatAzn(o?.total ?? o?.amount ?? 0)}</Text>
              </View>
              <Text style={styles.meta}>Status: {o?.status || "pending"}</Text>
              {o?.created_at || o?.createdAt ? (
                <Text style={styles.meta}>{formatDateTime(o?.created_at || o?.createdAt)}</Text>
              ) : null}
            </View>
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
    gap: 6,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 15, fontWeight: "700", color: colors.ink },
  amount: { fontSize: 14, fontWeight: "700", color: colors.pine },
  meta: { fontSize: 13, color: colors.inkSoft },
  empty: { fontSize: 14, color: colors.inkSoft, textAlign: "center" },
  errorBox: { backgroundColor: colors.signalTint, borderRadius: radius.md, padding: 10 },
  errorText: { color: colors.signal, fontSize: 13, fontWeight: "600" },
});
