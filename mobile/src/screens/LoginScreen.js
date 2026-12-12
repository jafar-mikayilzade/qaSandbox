import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { api } from "../api";
import { DEMO_ACCOUNTS } from "../config";
import { useSlowHint } from "../hooks";
import { session } from "../session";
import { colors, radius } from "../theme";
import { Button, Field, Notice } from "../ui";

export default function LoginScreen() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const slowHint = useSlowHint(busy);

  async function submit() {
    setError("");
    setBusy(true);
    try {
      const res = await api.login(username, password);
      session.set({ token: res.access_token, user: res.user });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <ScrollView testID="login-screen" contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.brand}>QA Sandbox</Text>
      <Text style={styles.h1}>Daxil olun</Text>
      <Text style={styles.sub}>Qeydiyyat yoxdur: aşağıdakı demo hesablardan birini istifadə edin.</Text>

      {session.wasExpired() ? <Notice tone="warn" testID="login-expired">Sessiyanın vaxtı bitib, yenidən daxil olun.</Notice> : null}

      <Field
        label="İstifadəçi adı"
        testID="login-username"
        accessibilityLabel="Username input"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Field
        label="Parol"
        testID="login-password"
        accessibilityLabel="Password input"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
      />

      {error ? <Notice tone="error" testID="login-error">{error}</Notice> : null}

      <Button label="Daxil ol" testID="login-submit" accessibilityLabel="Login button" onPress={submit} loading={busy} />
      {busy && slowHint ? (
        <Notice tone="info" testID="login-slow-hint">Server yuxudan oyanır. Pulsuz planda ilk sorğu 30–60 saniyə çəkə bilər.</Notice>
      ) : null}

      <Text style={styles.h2}>Demo hesablar</Text>
      <Text style={styles.sub}>Toxunun, məlumatlar formaya yazılsın. Hamısının balansı 1000.00 AZN-dir.</Text>
      <View style={styles.chips}>
        {DEMO_ACCOUNTS.map((a) => (
          <Pressable
            key={a.username}
            testID={`demo-login-${a.username}`}
            accessibilityLabel={`Use demo account ${a.username}`}
            accessibilityRole="button"
            onPress={() => {
              setUsername(a.username);
              setPassword(a.password);
              setError("");
            }}
            style={({ pressed }) => [styles.chip, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.chipName}>{a.username}</Text>
            <Text style={styles.chipPass}>{a.password}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 14 },
  brand: { fontSize: 15, fontWeight: "800", color: colors.cobalt },
  h1: { fontSize: 30, fontWeight: "800", color: colors.ink },
  h2: { fontSize: 20, fontWeight: "800", color: colors.ink, marginTop: 10 },
  sub: { fontSize: 15, color: colors.inkSoft },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, backgroundColor: colors.sheet, paddingVertical: 8, paddingHorizontal: 12 },
  chipName: { fontSize: 16, fontWeight: "700", color: colors.ink },
  chipPass: { fontSize: 13, color: colors.inkSoft },
});
