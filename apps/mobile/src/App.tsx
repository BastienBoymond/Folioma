import { watchLocalDay } from "@folioma/core";
import React, { useEffect } from "react";
import { StatusBar, View, Text, StyleSheet, ActivityIndicator, AppState } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer } from "@react-navigation/native";
import { RootNavigator } from "./navigation/RootNavigator";
import { useAppStore } from "./store/useAppStore";
import { useAuthStore } from "./store/useAuthStore";
import { useUiStore } from "./store/useUiStore";
import { colors } from "./theme";

function AppContent() {
  const { portfolioMeta, init } = useAppStore();
  const { loading: authLoading, init: authInit } = useAuthStore();
  const { loadUiState } = useUiStore();

  useEffect(() => {
    async function bootstrap() {
      await authInit();
      loadUiState();
      await init();
    }
    bootstrap();
  }, []);

  useEffect(() => {
    const refresh = () => { void useAppStore.getState().refreshAccount(); };
    const watcher = watchLocalDay(refresh);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") { if (!watcher.check()) refresh(); }
    });
    return () => { watcher.stop(); subscription.remove(); };
  }, []);

  if (authLoading || !portfolioMeta) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={styles.loadingText}>Chargement...</Text>
      </View>
    );
  }

  return <RootNavigator />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <NavigationContainer
        theme={{
          dark: true,
          colors: {
            primary: colors.accent,
            background: colors.bg,
            card: colors.surface,
            text: colors.text,
            border: colors.border,
            notification: colors.accent,
          },
        }}
      >
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
        <AppContent />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.bg,
  },
  loadingText: {
    color: colors.textSecondary,
    marginTop: 12,
    fontSize: 14,
  },
});
