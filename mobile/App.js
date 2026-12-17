import { useEffect, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAccount, useRefreshOnForeground } from "./src/hooks";
import { formatAzn } from "./src/pricing";
import { session, useSession } from "./src/session";
import { colors, radius } from "./src/theme";
import { Button } from "./src/ui";

// Store
import LoginScreen from "./src/screens/LoginScreen";
import ProductsScreen from "./src/screens/ProductsScreen";
import OrderScreen from "./src/screens/OrderScreen";
import OrdersScreen from "./src/screens/OrdersScreen";
import ProfileScreen from "./src/screens/ProfileScreen";

// Bank
import CardsScreen from "./src/screens/bank/CardsScreen";
import TransferScreen from "./src/screens/bank/TransferScreen";
import HistoryScreen from "./src/screens/bank/HistoryScreen";

// Arena
import GridScreen from "./src/screens/arena/GridScreen";
import JobsScreen from "./src/screens/arena/JobsScreen";
import OtpScreen from "./src/screens/arena/OtpScreen";

const STORE_TABS = [
  { name: "products", label: "Məhsullar", icon: "🛍️", testID: "nav-products" },
  { name: "orders", label: "Sifarişlər", icon: "📦", testID: "nav-orders" },
  { name: "profile", label: "Profil", icon: "👤", testID: "nav-profile" },
];

const BANK_TABS = [
  { name: "cards", label: "Kartlar", icon: "💳", testID: "nav-bank-cards" },
  { name: "transfer", label: "Köçürmə", icon: "↔️", testID: "nav-bank-transfer" },
  { name: "history", label: "Tarixçə", icon: "🧾", testID: "nav-bank-history" },
];

const ARENA_TABS = [
  { name: "grid", label: "Cədvəl", icon: "📊", testID: "nav-arena-grid" },
  { name: "jobs", label: "Asinxron", icon: "⏳", testID: "nav-arena-jobs" },
  { name: "otp", label: "OTP", icon: "🔐", testID: "nav-arena-otp" },
];

function TopBar({ user, onRefresh, onSwitchModule, showSwitch }) {
  return (
    <View style={styles.topBar}>
      <View style={{ flexShrink: 1 }}>
        <Text style={styles.brand}>QA Sandbox</Text>
        <View style={styles.inline}>
          <Text style={styles.muted}>Daxil olub: </Text>
          <Text style={styles.userName} testID="user-name">{user.username}</Text>
        </View>
      </View>
      <View style={styles.topRight}>
        {showSwitch ? (
          <Button label="Modullar" small variant="secondary" testID="switch-module-link" onPress={onSwitchModule} />
        ) : (
          <View style={styles.balanceBox}>
            <Text style={styles.muted}>Balans</Text>
            <Text style={styles.balance} testID="user-balance">{formatAzn(user.balance)}</Text>
          </View>
        )}
        <Button label="Yenilə" small variant="secondary" testID="refresh-balance-btn" onPress={onRefresh} />
      </View>
    </View>
  );
}

function ModuleHub({ onSelect }) {
  return (
    <ScrollView contentContainerStyle={styles.hub} testID="app-home">
      <Text style={styles.hubTitle}>Nəyi test edirsiniz?</Text>
      <Text style={styles.hubSub}>Üç ayrı modul var. Hamısı eyni demo hesab və tokenlə işləyir.</Text>

      <Pressable testID="choose-shop" style={styles.hubCard} onPress={() => onSelect("store")}>
        <Text style={styles.hubCardTitle}>🛍️ Mağaza</Text>
        <Text style={styles.hubCardDesc}>Məhsul kataloqu, endirimli qiymət, sifariş yaratma və ləğv, balans və profil.</Text>
      </Pressable>

      <Pressable testID="choose-bank" style={styles.hubCard} onPress={() => onSelect("bank")}>
        <Text style={styles.hubCardTitle}>💳 Bank</Text>
        <Text style={styles.hubCardDesc}>Kartlar, bloklama/aktiv etmə, alıcı yoxlaması, komissiya, CVV ilə köçürmə və tarixçə.</Text>
      </Pressable>

      <Pressable testID="choose-arena" style={styles.hubCard} onPress={() => onSelect("arena")}>
        <Text style={styles.hubCardTitle}>🧪 Çağırışlar (Arena)</Text>
        <Text style={styles.hubCardDesc}>İşçilər cədvəli (axtarış, filtr, sıralama), asinxron iş (polling, ləğv) və OTP taymerləri.</Text>
      </Pressable>

      <Button label="Çıxış" variant="danger" testID="logout-btn" onPress={() => session.set(null)} style={{ marginTop: 8 }} />
    </ScrollView>
  );
}

function Main() {
  const { user, refreshUser } = useAccount();
  const insets = useSafeAreaInsets();
  const [mod, setMod] = useState("hub"); // hub | store | bank | arena
  const [route, setRoute] = useState({ name: "products" });

  useEffect(() => {
    refreshUser().catch(() => {});
  }, [refreshUser]);
  useRefreshOnForeground(refreshUser);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (mod === "hub") return false;
      if (mod === "store" && route.name === "order") {
        setRoute({ name: "products" });
        return true;
      }
      setMod("hub");
      return true;
    });
    return () => sub.remove();
  }, [mod, route.name]);

  if (!user) return null;

  function selectModule(m) {
    setMod(m);
    if (m === "store") setRoute({ name: "products" });
    if (m === "bank") setRoute({ name: "cards" });
    if (m === "arena") setRoute({ name: "grid" });
  }

  const tabs = mod === "store" ? STORE_TABS : mod === "bank" ? BANK_TABS : mod === "arena" ? ARENA_TABS : [];
  const activeTab = mod === "store" && route.name === "order" ? "products" : route.name;

  return (
    <View style={{ flex: 1 }}>
      <TopBar
        user={user}
        showSwitch={mod !== "hub"}
        onSwitchModule={() => setMod("hub")}
        onRefresh={() => refreshUser().catch(() => {})}
      />
      <View style={{ flex: 1 }}>
        {mod === "hub" && <ModuleHub onSelect={selectModule} />}

        {mod === "store" && route.name === "products" && <ProductsScreen onOrder={(id) => setRoute({ name: "order", productId: id })} />}
        {mod === "store" && route.name === "order" && (
          <OrderScreen
            productId={route.productId}
            onBack={() => setRoute({ name: "products" })}
            onViewOrders={() => setRoute({ name: "orders" })}
            onContinue={() => setRoute({ name: "products" })}
          />
        )}
        {mod === "store" && route.name === "orders" && <OrdersScreen onShop={() => setRoute({ name: "products" })} />}
        {mod === "store" && route.name === "profile" && <ProfileScreen />}

        {mod === "bank" && route.name === "cards" && <CardsScreen onTransfer={() => setRoute({ name: "transfer" })} />}
        {mod === "bank" && route.name === "transfer" && <TransferScreen onViewHistory={() => setRoute({ name: "history" })} />}
        {mod === "bank" && route.name === "history" && <HistoryScreen onTransfer={() => setRoute({ name: "transfer" })} />}

        {mod === "arena" && route.name === "grid" && <GridScreen />}
        {mod === "arena" && route.name === "jobs" && <JobsScreen />}
        {mod === "arena" && route.name === "otp" && <OtpScreen />}
      </View>

      {tabs.length > 0 ? (
        <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
          {tabs.map((t) => {
            const selected = activeTab === t.name;
            return (
              <Pressable
                key={t.name}
                testID={t.testID}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setRoute({ name: t.name })}
                style={styles.tab}
              >
                <Text style={styles.tabIcon}>{t.icon}</Text>
                <Text style={[styles.tabLabel, selected && styles.tabLabelActive]}>{t.label}</Text>
                <View style={[styles.tabBar2, selected && styles.tabBar2Active]} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function Root() {
  const sessionState = useSession();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bench, paddingTop: insets.top }}>
      {sessionState ? <Main /> : <LoginScreen />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Root />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.sheet,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  },
  topRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  inline: { flexDirection: "row", alignItems: "center" },
  brand: { fontSize: 16, fontWeight: "800", color: colors.ink },
  muted: { fontSize: 12, color: colors.inkSoft },
  userName: { fontSize: 12, fontWeight: "700", color: colors.ink },
  balanceBox: { alignItems: "flex-end", marginRight: 4 },
  balance: { fontSize: 15, fontWeight: "800", color: colors.ink },
  hub: { padding: 18, gap: 14 },
  hubTitle: { fontSize: 28, fontWeight: "800", color: colors.ink },
  hubSub: { fontSize: 15, color: colors.inkSoft, marginBottom: 4 },
  hubCard: {
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: colors.rule,
    borderLeftColor: colors.cobalt,
    borderRadius: radius.lg,
    padding: 18,
    gap: 6,
  },
  hubCardTitle: { fontSize: 20, fontWeight: "800", color: colors.ink },
  hubCardDesc: { fontSize: 14, color: colors.inkSoft, lineHeight: 20 },
  tabBar: { flexDirection: "row", backgroundColor: colors.sheet, borderTopWidth: 1, borderTopColor: colors.rule },
  tab: { flex: 1, alignItems: "center", paddingTop: 6, minHeight: 56 },
  tabIcon: { fontSize: 20 },
  tabLabel: { fontSize: 12, color: colors.inkSoft, fontWeight: "600" },
  tabLabelActive: { color: colors.cobalt, fontWeight: "800" },
  tabBar2: { height: 3, alignSelf: "stretch", marginTop: 4, backgroundColor: "transparent" },
  tabBar2Active: { backgroundColor: colors.cobalt },
});
