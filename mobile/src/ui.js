import { useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius } from "./theme";
import { formatAzn } from "./pricing";

const VARIANTS = {
  primary: { bg: colors.cobalt, fg: "#FFFFFF", border: colors.cobalt },
  secondary: { bg: colors.sheet, fg: colors.ink, border: colors.rule },
  danger: { bg: colors.sheet, fg: colors.signal, border: colors.signal },
};

// Appium: testID -> resource-id, accessibilityLabel -> content-desc (accessibility id)
export function Button({ label, onPress, testID, accessibilityLabel, variant = "primary", disabled = false, loading = false, small = false, style }) {
  const v = VARIANTS[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityLabel={accessibilityLabel || label}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: v.bg, borderColor: v.border },
        inactive && styles.btnInactive,
        pressed && !inactive && { opacity: 0.85 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <Text style={[styles.btnText, small && styles.btnTextSmall, { color: v.fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, testID, accessibilityLabel, style, ...inputProps }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        testID={testID}
        accessibilityLabel={accessibilityLabel || label}
        placeholderTextColor={colors.inkSoft}
        style={[styles.input, style]}
        {...inputProps}
      />
    </View>
  );
}

const NOTICE = {
  error: { bg: colors.signalTint, fg: colors.signal, bar: colors.signal },
  success: { bg: colors.pineTint, fg: colors.pine, bar: colors.pine },
  info: { bg: colors.cobaltTint, fg: colors.ink, bar: colors.cobalt },
  warn: { bg: colors.amberTint, fg: colors.amberInk, bar: colors.amberInk },
};

export function Notice({ tone = "info", children, testID }) {
  const n = NOTICE[tone];
  return (
    <View accessibilityRole={tone === "error" ? "alert" : undefined} style={[styles.notice, { backgroundColor: n.bg, borderLeftColor: n.bar }]}>
      <Text testID={testID} style={{ color: n.fg, fontSize: 15 }}>{children}</Text>
    </View>
  );
}

const STATUS = {
  PENDING: { bg: colors.amberTint, fg: colors.amberInk },
  COMPLETED: { bg: colors.pineTint, fg: colors.pine },
  CANCELLED: { bg: "#E3E8EE", fg: colors.inkSoft },
  ACTIVE: { bg: colors.pineTint, fg: colors.pine },
  BLOCKED: { bg: colors.signalTint, fg: colors.signal },
  QUEUED: { bg: "#E3E8EE", fg: colors.inkSoft },
  RUNNING: { bg: colors.cobaltTint, fg: colors.cobalt },
  DONE: { bg: colors.pineTint, fg: colors.pine },
  FAILED: { bg: colors.signalTint, fg: colors.signal },
};

export function StatusBadge({ status, testID }) {
  const s = STATUS[status] || { bg: colors.rule, fg: colors.ink };
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text testID={testID} style={[styles.badgeText, { color: s.fg }]}>{status}</Text>
    </View>
  );
}

export function Loading({ testID, children }) {
  return (
    <View testID={testID} style={styles.loading}>
      <ActivityIndicator color={colors.cobalt} />
      <Text style={{ color: colors.ink, flexShrink: 1 }}>{children}</Text>
    </View>
  );
}

export function Title({ children, sub }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.title}>{children}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

export function ProductImage({ product, testID, style }) {
  const [failed, setFailed] = useState(false);
  if (!product.image_url || failed) {
    return (
      <View testID={testID} style={[styles.imgFallback, style]}>
        <Text style={styles.imgLetter}>{product.name.charAt(0)}</Text>
      </View>
    );
  }
  return (
    <Image
      testID={testID}
      accessibilityLabel={product.name}
      source={{ uri: product.image_url }}
      resizeMode="cover"
      onError={() => setFailed(true)}
      style={style}
    />
  );
}

export function PriceBlock({ product }) {
  const { id, price, final_price: finalPrice, discount_percent: pct } = product;
  if (!pct) {
    return <Text style={styles.price} testID={`product-price-${id}`}>{formatAzn(finalPrice ?? price)}</Text>;
  }
  return (
    <View style={styles.priceRow}>
      <Text style={[styles.price, { color: colors.signal }]} testID={`product-price-${id}`}>
        {formatAzn(finalPrice)}
      </Text>
      <Text style={styles.oldPrice} testID={`product-old-price-${id}`}>{formatAzn(price)}</Text>
      <Text style={styles.discount} testID={`product-discount-badge-${id}`}>{`-${pct}%`}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  btn: { minHeight: 44, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 16, alignItems: "center", justifyContent: "center" },
  btnSmall: { minHeight: 34, paddingHorizontal: 12 },
  btnInactive: { opacity: 0.5 },
  btnText: { fontSize: 16, fontWeight: "700" },
  btnTextSmall: { fontSize: 14 },
  field: { gap: 4 },
  label: { fontSize: 15, fontWeight: "700", color: colors.ink },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.md,
    backgroundColor: colors.sheet,
    paddingHorizontal: 12,
    fontSize: 16,
    color: colors.ink,
  },
  notice: { borderLeftWidth: 4, borderRadius: radius.sm, paddingVertical: 10, paddingHorizontal: 12 },
  badge: { alignSelf: "flex-start", borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 13, fontWeight: "800" },
  loading: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  title: { fontSize: 26, fontWeight: "800", color: colors.ink },
  sub: { marginTop: 4, fontSize: 15, color: colors.inkSoft },
  imgFallback: { backgroundColor: colors.cobaltTint, alignItems: "center", justifyContent: "center" },
  imgLetter: { fontSize: 40, fontWeight: "800", color: colors.cobalt },
  price: { fontSize: 19, fontWeight: "800", color: colors.ink },
  priceRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: 8 },
  oldPrice: { fontSize: 14, color: colors.inkSoft, textDecorationLine: "line-through" },
  discount: { fontSize: 12, fontWeight: "800", color: colors.signal, backgroundColor: colors.signalTint, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
});
