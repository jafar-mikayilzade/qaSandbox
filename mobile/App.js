import { useEffect, useState } from "react";
import { BackHandler, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAccount, useRefreshOnForeground } from "./src/hooks";
import { formatAzn } from "./src/pricing";
import { useSession } from "./src/session";
import { colors } from "./src/theme";
import { Button } from "./src/ui";
import LoginScreen from "./src/screens/LoginScreen";
import ProductsScreen from "./src/screens/ProductsScreen";
import OrderScreen from "./src/screens/OrderScreen";
import OrdersScreen from "./src/screens/OrdersScreen";
import ProfileScreen from "./src/screens/ProfileScreen";

// Alt naviqasiya. testID-lər veb tətbiqdəki data-testid ilə eynidir.
const TABS = [
  { name: "products", label: "Məhsullar", icon: "🛍️", testID: "nav-products", a11y: "Products tab" },
  { name: "orders", label: "Sifarişlərim", icon: "📦", testID: "nav-orders", a11y: "Orders tab" },
  { name: "profile", label: "Profil", icon: "👤", testID: "nav-profile", a11y: "Profile tab" },
];

function TopBar({ user, onRefresh }) {
  return (
    <View style={styles.topBar}>
      <View style={{ flexShrink: 1 }}>
        <Text style={styles.brand}>QA Sandbox</Text>
        <View style={styles.inline}>
          <Text style={styles.muted}>Daxil olub: </Text>
          <Text style={styles.userName} testID="user-name">{user.username}</Text>
        </View>
      </View>
      <View style={styles.balanceBox}>
        <Text style={styles.muted}>Balans</Text>
        <Text style={styles.balance} testID="user-balance">{formatAzn(user.balance)}</Text>
      </View>
      <Button label="Yenilə" small variant="secondary" testID="refresh-balance-btn" accessibilityLabel="Refresh balance button" onPress={onRefresh} />
    </View>
  );
}

function Main() {
  const { user, refreshUser } = useAccount();
  const insets = useSafeAreaInsets();
  const [route, setRoute] = useState({ name: "products" });

  useEffect(() => {
    refreshUser().catch(() => {});
  }, [refreshUser]);
  useRefreshOnForeground(refreshUser);

  // Android "geri" düyməsi: alt ekranlardan Məhsullara qayıdır, orada isə tətbiqdən çıxır
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (route.name === "products") return false;
      setRoute({ name: "products" });
      return true;
    });
    return () => sub.remove();
  }, [route.name]);

  if (!user) return null;

  const go = (name) => setRoute({ name });
  const activeTab = route.name === "order" ? "products" : route.name;

  return (
    <View style={{ flex: 1 }}>
      <TopBar user={user} onRefresh={() => refreshUser().catch(() => {})} />
      <View style={{ flex: 1 }}>
        {route.name === "products" && <ProductsScreen onOrder={(id) => setRoute({ name: "order", productId: id })} />}
        {route.name === "order" && (
          <OrderScreen productId={route.productId} onBack={() => go("products")} onViewOrders={() => go("orders")} onContinue={() => go("products")} />
        )}
        {route.name === "orders" && <OrdersScreen onShop={() => go("products")} />}
        {route.name === "profile" && <ProfileScreen />}
      </View>
      <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
        {TABS.map((t) => {
          const selected = activeTab === t.name;
          return (
            <Pressable
              key={t.name}
              testID={t.testID}
              accessibilityLabel={t.a11y}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => go(t.name)}
              style={styles.tab}
            >
              <Text style={styles.tabIcon}>{t.icon}</Text>
              <Text style={[styles.tabLabel, selected && styles.tabLabelActive]}>{t.label}</Text>
              <View style={[styles.tabBar2, selected && styles.tabBar2Active]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Root() {
  const session = useSession();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bench, paddingTop: insets.top }}>
      {session ? <Main /> : <LoginScreen />}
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
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.sheet,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  },
  inline: { flexDirection: "row", alignItems: "center" },
  brand: { fontSize: 16, fontWeight: "800", color: colors.ink },
  muted: { fontSize: 13, color: colors.inkSoft },
  userName: { fontSize: 13, fontWeight: "700", color: colors.ink },
  balanceBox: { alignItems: "flex-end" },
  balance: { fontSize: 16, fontWeight: "800", color: colors.ink },
  tabBar: { flexDirection: "row", backgroundColor: colors.sheet, borderTopWidth: 1, borderTopColor: colors.rule },
  tab: { flex: 1, alignItems: "center", paddingTop: 6, minHeight: 56 },
  tabIcon: { fontSize: 20 },
  tabLabel: { fontSize: 12, color: colors.inkSoft, fontWeight: "600" },
  tabLabelActive: { color: colors.cobalt, fontWeight: "800" },
  tabBar2: { height: 3, alignSelf: "stretch", marginTop: 4, backgroundColor: "transparent" },
  tabBar2Active: { backgroundColor: colors.cobalt },
});
