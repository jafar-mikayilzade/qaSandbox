import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useAccount } from "../hooks";
import { formatAzn } from "../pricing";
import { session } from "../session";
import { colors, radius } from "../theme";

export default function ProfileScreen({ onLogout }) {
  const { user, refreshUser } = useAccount();

  function handleLogout() {
    session.expire();
    onLogout?.();
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Profil</Text>
        <Text style={styles.meta}>İstifadəçi: {user?.username || "Qonaq"}</Text>
        <Text style={styles.meta}>Rol: {user?.role || "user"}</Text>
        <Text style={styles.balance}>Balans: {formatAzn(user?.balance ?? 0)}</Text>

        <TouchableOpacity style={styles.secondaryBtn} onPress={() => refreshUser().catch(() => {})}>
          <Text style={styles.secondaryBtnText}>Yenilə</Text>
        </TouchableOpacity>

        {user ? (
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Text style={styles.logoutBtnText}>Çıxış et</Text>
          </TouchableOpacity>
        ) : null}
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
  meta: { fontSize: 14, color: colors.inkSoft },
  balance: { fontSize: 15, fontWeight: "700", color: colors.cobalt, marginTop: 4 },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.md,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 6,
  },
  secondaryBtnText: { color: colors.ink, fontWeight: "600", fontSize: 14 },
  logoutBtn: {
    backgroundColor: colors.signalTint,
    borderRadius: radius.md,
    paddingVertical: 10,
    alignItems: "center",
  },
  logoutBtnText: { color: colors.signal, fontWeight: "700", fontSize: 14 },
});
