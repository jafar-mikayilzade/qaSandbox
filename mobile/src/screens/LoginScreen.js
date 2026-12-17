import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { api } from "../api";
import { session } from "../session";
import { colors, radius } from "../theme";

export default function LoginScreen({ onSuccess }) {
  const [username, setUsername] = useState("demo");
  const [password, setPassword] = useState("demo123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin() {
    setError("");
    setLoading(true);
    try {
      const res = await api.login(username.trim(), password);
      session.set({
        token: res?.token || res?.access_token || "session-token",
        userId: res?.user?.id ?? res?.id ?? res?.userId ?? 1,
        username: res?.user?.username ?? res?.username ?? username.trim(),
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
          placeholder="username"
        />

        <Text style={styles.label}>Şifrə</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="password"
        />

        <TouchableOpacity
          style={[styles.btn, loading && styles.btnDisabled]}
          onPress={handleLogin}
          disabled={loading}
        >
          <Text style={styles.btnText}>{loading ? "Gözləyin..." : "Daxil ol"}</Text>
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
});
