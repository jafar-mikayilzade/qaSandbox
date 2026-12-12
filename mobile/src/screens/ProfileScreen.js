import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../api";
import { useAccount } from "../hooks";
import { formatAzn, formatDateTime } from "../pricing";
import { session } from "../session";
import { colors, radius } from "../theme";
import { Button, Loading, Notice, Title } from "../ui";

function Row({ label, value, testID }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} testID={testID}>{value}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const { user } = useAccount();
  const userId = user?.id;
  const [state, setState] = useState({ status: "loading", profile: null, error: "" });
  const [nonce, setNonce] = useState(0);

  // Profil sessiyadan deyil, API-dən oxunur: DBeaver-dən balansı dəyişib yenilədikdə fərq dərhal görünür
  useEffect(() => {
    if (!userId) return undefined;
    const ctrl = new AbortController();
    api
      .profile(userId, ctrl.signal)
      .then((profile) => setState({ status: "ready", profile, error: "" }))
      .catch((err) => {
        if (err.name !== "AbortError") setState({ status: "error", profile: null, error: err.message });
      });
    return () => ctrl.abort();
  }, [userId, nonce]);

  const p = state.profile;

  return (
    <ScrollView testID="profile-screen" contentContainerStyle={styles.container}>
      <Title sub="Bu məlumat GET /api/users/{id}/profile cavabından gəlir.">Profil və balans</Title>

      {state.status === "loading" ? <Loading testID="profile-loading">Yüklənir…</Loading> : null}
      {state.status === "error" ? <Notice tone="error" testID="profile-error">{state.error}</Notice> : null}

      {p ? (
        <View style={styles.panel}>
          <Text style={styles.small}>Cari balans</Text>
          <Text style={styles.balance} testID="profile-balance">{formatAzn(p.balance)}</Text>
          <View style={styles.rows}>
            <Row label="ID" value={String(p.id)} testID="profile-id" />
            <Row label="İstifadəçi adı" value={p.username} testID="profile-username" />
            <Row label="E-poçt" value={p.email} testID="profile-email" />
            <Row label="Rol" value={p.role} testID="profile-role" />
            <Row label="Yaradılıb" value={formatDateTime(p.created_at)} testID="profile-created" />
          </View>
          <Button label="Yenilə" small variant="secondary" testID="profile-refresh" accessibilityLabel="Refresh profile button" onPress={() => setNonce((n) => n + 1)} style={{ alignSelf: "flex-start" }} />
        </View>
      ) : null}

      <Button label="Çıxış" variant="danger" testID="logout-btn" accessibilityLabel="Logout button" onPress={() => session.set(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  panel: { backgroundColor: colors.sheet, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.lg, padding: 16, gap: 10 },
  small: { fontSize: 14, color: colors.inkSoft },
  balance: { fontSize: 34, fontWeight: "800", color: colors.ink },
  rows: { borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: 10, gap: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  label: { fontSize: 15, color: colors.inkSoft },
  value: { fontSize: 15, fontWeight: "700", color: colors.ink, flexShrink: 1, textAlign: "right" },
});
