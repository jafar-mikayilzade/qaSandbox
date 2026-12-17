import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { api } from "../api";
import { formatAzn } from "../pricing";
import { colors, radius } from "../theme";

export default function OrderScreen({ product, onOrderCreated }) {
  const [quantity, setQuantity] = useState("1");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const qty = Math.max(1, parseInt(quantity, 10) || 1);
  const unitPrice = Number(product?.price ?? product?.amount ?? 0);
  const total = qty * unitPrice;

  async function handleSubmit() {
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const res = await api.createOrder?.({
        productId: product?.id,
        quantity: qty,
      });
      setSuccess("Sifariş yaradıldı.");
      onOrderCreated?.(res);
    } catch (e) {
      setError(e?.message || "Sifariş yaradıla bilmədi");
    } finally {
      setSubmitting(false);
    }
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

        <TouchableOpacity
          style={[styles.btn, submitting && styles.btnDisabled]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          <Text style={styles.btnText}>{submitting ? "Göndərilir..." : "Sifarişi təsdiqlə"}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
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
  errorBox: { backgroundColor: colors.signalTint, borderRadius: radius.md, padding: 10 },
  errorText: { color: colors.signal, fontSize: 13, fontWeight: "600" },
  okBox: { backgroundColor: colors.pineTint, borderRadius: radius.md, padding: 10 },
  okText: { color: colors.pine, fontSize: 13, fontWeight: "600" },
});
