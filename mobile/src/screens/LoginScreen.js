import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { api } from "../api";
import { session } from "../session";
import { colors, radius } from "../theme";

const TEST_USERS = [
  { username: "ali", password: "ali123", role: "user" },
  { username: "leyla", password: "leyla123", role: "user" },
  { username: "admin", password: "admin123", role: "admin" },
];

export default function LoginScreen({ onSuccess }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin() {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setError("İstifadəçi adı və şifrəni daxil edin.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      const res = await api.login(cleanUser, password);
      const rawId = res?.user?.id ?? res?.id ?? res?.userId;
      const numericId = Number(rawId);

      session.set({
        token: res?.token || res?.access_token || "session-token",
        userId: Number.isInteger(numericId) && numericId > 0 ? numericId : 1,
        username: res?.user?.username ?? res?.username ?? cleanUser,
        role: res?.user?.role ?? res?.role ?? "user",
        user: res?.user || res,
      });
      onSuccess?.(res);
    } catch (e) {
      setError(e?.message || "Daxil olmaq mümkün olmadı");
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Hesaba giriş</Text>
        <Text style={styles.subtitle}>QA Sandbox v2 mobil hesabı</Text>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Text style={styles.label}>İstifadəçi adı</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          placeholder="İstifadəçi adını daxil edin"
          testID="login-username"
        />

        <Text style={styles.label}>Şifrə</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Şifrəni daxil edin"
          testID="login-password"
        />

        <TouchableOpacity
          style={[styles.btn, loading && styles.btnDisabled]}
          onPress={handleLogin}
          disabled={loading}
          testID="login-submit"
        >
          <Text style={styles.btnText}>{loading ? "Gözləyin..." : "Daxil ol"}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.usersCard}>
        <Text style={styles.usersTitle}>Mövcud test istifadəçiləri</Text>
        <Text style={styles.usersHint}>Doldurmaq üçün istifadəçinin üzərinə toxunun:</Text>

        {TEST_USERS.map((u) => (
          <TouchableOpacity
            key={u.username}
            style={styles.userRow}
            activeOpacity={0.75}
            onPress={() => {
              setUsername(u.username);
              setPassword(u.password);
              setError("");
            }}
          >
            <View>
              <Text style={styles.userCreds}>
                {u.username} / {u.password}
              </Text>
              <Text style={styles.userRole}>Rol: {u.role}</Text>
            </View>
            <Text style={styles.useText}>Seç</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 14 },
  card: {
    backgroundColor: colors.sheet,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 18, fontWeight: "700", color: colors.ink },
  subtitle: { fontSize: 13, color: colors.inkSoft, marginBottom: 4 },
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
  btn: {
    marginTop: 6,
    backgroundColor: colors.cobalt,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  errorBox: {
    backgroundColor: colors.signalTint,
    borderRadius: radius.md,
    padding: 10,
  },
  errorText: { color: colors.signal, fontSize: 13, fontWeight: "600" },
  usersCard: {
    backgroundColor: colors.sheet,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rule,
    padding: 14,
    gap: 8,
  },
  usersTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  usersHint: { fontSize: 12, color: colors.inkSoft, marginBottom: 2 },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.bench,
  },
  userCreds: { fontSize: 14, fontWeight: "700", color: colors.ink },
  userRole: { fontSize: 12, color: colors.inkSoft, marginTop: 2 },
  useText: { fontSize: 13, fontWeight: "700", color: colors.cobalt },
});
