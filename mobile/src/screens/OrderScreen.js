import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { api } from "../api";
import { useAccount } from "../hooks";
import { formatAzn } from "../pricing";
import { session } from "../session";
import { colors, radius } from "../theme";

export default function OrderScreen({ productId, product: initialProduct, onBack, onViewOrders, onContinue }) {
  const { user, refreshUser } = useAccount();
  const [product, setProduct] = useState(initialProduct || null);
  const [loading, setLoading] = useState(!initialProduct && Boolean(productId));
  const [quantity, setQuantity] = useState("1");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (initialProduct) {
      setProduct(initialProduct);
      setLoading(false);
      return;
    }
    if (!productId) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError("");

    api.products()
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : data?.items || data?.products || [];
        const found = list.find((p) => String(p?.id) === String(productId)) || null;
        setProduct(found);
        if (!found) setError("Məhsul tapılmadı.");
      })
      .catch((e) => {
        if (active) setError(e?.message || "Məhsul yüklənmədi");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [productId, initialProduct]);

  const qty = Math.max(1, parseInt(quantity, 10) || 1);
  const unitPrice = Number(product?.price ?? product?.amount ?? 0);
  const total = qty * unitPrice;

  async function handleSubmit() {
    setError("");
    setSuccess("");

    const sess = session.get() || {};
    const rawUserId = user?.id ?? sess?.userId ?? sess?.user?.id ?? sess?.id;
    const numericUserId = Number(rawUserId);
    const numericProductId = Number(product?.id ?? productId);

    if (!Number.isInteger(numericProductId) || numericProductId <= 0) {
      setError("Məhsul ID-si düzgün deyil.");
      return;
    }

    setSubmitting(true);
    try {
      await api.createOrder({
        user_id: Number.isInteger(numericUserId) && numericUserId > 0 ? numericUserId : undefined,
        product_id: numericProductId,
        quantity: qty,
      });
      setSuccess("Sifariş yaradıldı.");
      refreshUser?.().catch(() => {});
    } catch (e) {
      setError(e?.message || "Sifariş yaradıla bilmədi");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.cobalt} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Sifariş rəsmiləşdirmə</Text>
        <Text style={styles.itemName}>
          {product ? product?.name || product?.title || `Məhsul #${product?.id}` : "Məhsul seçilməyib"}
        </Text>
        <Text style={styles.meta}>Vahid qiymət: {formatAzn(unitPrice)}</Text>

        <Text style={styles.label}>Miqdar</Text>
        <TextInput
          style={styles.input}
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="number-pad"
        />

        <Text style={styles.total}>Yekun: {formatAzn(total)}</Text>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {success ? (
          <View style={styles.okBox}>
            <Text style={styles.okText}>{success}</Text>
          </View>
        ) : null}

        {!success ? (
          <TouchableOpacity
            style={[styles.btn, (submitting || !product) && styles.btnDisabled]}
            onPress={handleSubmit}
            disabled={submitting || !product}
          >
            <Text style={styles.btnText}>{submitting ? "Göndərilir..." : "Sifarişi təsdiqlə"}</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.actionRow}>
            {onViewOrders ? (
              <TouchableOpacity style={styles.btn} onPress={onViewOrders}>
                <Text style={styles.btnText}>Sifarişlərə bax</Text>
              </TouchableOpacity>
            ) : null}
            {onContinue ? (
              <TouchableOpacity style={styles.secondaryBtn} onPress={onContinue}>
                <Text style={styles.secondaryBtnText}>Alış-verişə davam et</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        {onBack ? (
          <TouchableOpacity style={styles.secondaryBtn} onPress={onBack}>
            <Text style={styles.secondaryBtnText}>Geri</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
  center: { padding: 24, alignItems: "center" },
  card: {
    backgroundColor: colors.sheet,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 18, fontWeight: "700", color: colors.ink },
  itemName: { fontSize: 15, fontWeight: "600", color: colors.ink },
  meta: { fontSize: 13, color: colors.inkSoft },
  label: { fontSize: 13, fontWeight: "600", color: colors.ink },
  input: {
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.ink,
    backgroundColor: colors.bench,
  },
  total: { fontSize: 15, fontWeight: "700", color: colors.cobalt, marginTop: 4 },
  btn: {
    backgroundColor: colors.cobalt,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 4,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.md,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 4,
  },
  secondaryBtnText: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  actionRow: { gap: 8 },
  errorBox: { backgroundColor: colors.signalTint, borderRadius: radius.md, padding: 10 },
  errorText: { color: colors.signal, fontSize: 13, fontWeight: "600" },
  okBox: { backgroundColor: colors.pineTint, borderRadius: radius.md, padding: 10 },
  okText: { color: colors.pine, fontSize: 13, fontWeight: "600" },
});
