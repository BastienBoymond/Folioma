import { ImportPortfolioScreen } from "../screens/portfolio/ImportPortfolioScreen";
import React from "react";
import { TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Plus, LayoutDashboard, Briefcase, History, User, BarChart3, Target } from "lucide-react-native";
import { TreemapScreen } from "../screens/treemap/TreemapScreen";
import { WealthScreen } from "../screens/wealth/WealthScreen";
import { AnalyseScreen } from "../screens/analyse/AnalyseScreen";
import { StockDetailScreen } from "../screens/treemap/StockDetailScreen";
import { ArticlesScreen } from "../screens/treemap/ArticlesScreen";
import { PortfolioListScreen } from "../screens/portfolio/PortfolioListScreen";
import { AddStockScreen } from "../screens/portfolio/AddStockScreen";
import { HistoryScreen } from "../screens/history/HistoryScreen";
import { SimulationScreen } from "../screens/simulation/SimulationScreen";
import { AccountScreen } from "../screens/account/AccountScreen";
import { PricingScreen } from "../screens/account/PricingScreen";
import { LoginScreen } from "../screens/auth/LoginScreen";
import { RegisterScreen } from "../screens/auth/RegisterScreen";
import { useAuthStore } from "../store/useAuthStore";
import { colors, radius } from "../theme";
import type {
  TreemapStackParams,
  PortfolioStackParams,
  HistoryStackParams,
  AuthStackParams,
  AccountStackParams,
  AnalyseStackParams,
  SimulationStackParams,
} from "./types";

const Tab = createBottomTabNavigator();
const TreemapStack = createNativeStackNavigator<TreemapStackParams>();
const PortfolioStack = createNativeStackNavigator<PortfolioStackParams>();
const HistoryStack = createNativeStackNavigator<HistoryStackParams>();
const AccountStack = createNativeStackNavigator<AccountStackParams>();
const AuthStack = createNativeStackNavigator<AuthStackParams>();
const AnalyseStack = createNativeStackNavigator<AnalyseStackParams>();
const SimulationStack = createNativeStackNavigator<SimulationStackParams>();

function HeaderAddButton({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={{ paddingHorizontal: 12 }}>
      <Plus size={24} color={colors.accent} />
    </TouchableOpacity>
  );
}

const screenOptions = {
  headerStyle: {
    backgroundColor: colors.surface,
  },
  headerTintColor: colors.text,
  headerShadowVisible: false,
  headerTitleStyle: {
    fontWeight: "600" as const,
    fontSize: 16,
  },
};

function TreemapNavigator() {
  return (
    <TreemapStack.Navigator screenOptions={screenOptions}>
      <TreemapStack.Screen
        name="Treemap"
        component={TreemapScreen}
        options={{ headerShown: false }}
      />
      <TreemapStack.Screen
        name="StockDetail"
        component={StockDetailScreen}
        options={({ route }) => ({
          title: route.params.stock.name,
        })}
      />
      <TreemapStack.Screen name="Wealth" component={WealthScreen} options={{ title: "Patrimoine" }} />
      <TreemapStack.Screen
        name="Articles"
        component={ArticlesScreen}
        options={({ route }) => ({
          title: `${route.params.stock.name} — Actualités`,
        })}
      />
    </TreemapStack.Navigator>
  );
}

function PortfolioNavigator() {
  return (
    <PortfolioStack.Navigator screenOptions={screenOptions}>
      <PortfolioStack.Screen name="ImportPortfolio" component={ImportPortfolioScreen} options={{ title: "Importer un portefeuille" }} />
      <PortfolioStack.Screen
        name="PortfolioList"
        component={PortfolioListScreen}
        options={({ navigation }) => ({
          title: "Portefeuille",
          headerRight: () => (
            <HeaderAddButton onPress={() => navigation.navigate("AddStock")} />
          ),
        })}
      />
      <PortfolioStack.Screen
        name="AddStock"
        component={AddStockScreen}
        options={{ title: "Ajouter" }}
      />
      <PortfolioStack.Screen
        name="StockDetail"
        component={StockDetailScreen}
        options={({ route }) => ({
          title: route.params.stock.name,
          presentation: "modal",
        })}
      />
    </PortfolioStack.Navigator>
  );
}

function HistoryNavigator() {
  return (
    <HistoryStack.Navigator screenOptions={screenOptions}>
      <HistoryStack.Screen
        name="History"
        component={HistoryScreen}
        options={{ title: "Historique" }}
      />
    </HistoryStack.Navigator>
  );
}

function AnalyseNavigator() {
  return (
    <AnalyseStack.Navigator screenOptions={screenOptions}>
      <AnalyseStack.Screen
        name="Analyse"
        component={AnalyseScreen}
        options={{ title: "Analyse" }}
      />
    </AnalyseStack.Navigator>
  );
}

function SimulationNavigator() {
  return (
    <SimulationStack.Navigator screenOptions={screenOptions}>
      <SimulationStack.Screen
        name="Simulation"
        component={SimulationScreen}
        options={{ title: "Simulation" }}
      />
    </SimulationStack.Navigator>
  );
}

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={screenOptions}>
      <AuthStack.Screen
        name="Login"
        component={LoginScreen}
        options={{ title: "Connexion" }}
      />
      <AuthStack.Screen
        name="Register"
        component={RegisterScreen}
        options={{ title: "Inscription" }}
      />
    </AuthStack.Navigator>
  );
}

function AccountNavigator() {
  const { loggedIn } = useAuthStore();

  return (
    <AccountStack.Navigator screenOptions={screenOptions}>
      {loggedIn ? (
        <>
          <AccountStack.Screen
            name="Account"
            component={AccountScreen}
            options={{ title: "Compte" }}
          />
          <AccountStack.Screen
            name="Pricing"
            component={PricingScreen}
            options={{ title: "Premium" }}
          />
        </>
      ) : (
        <AccountStack.Screen
          name="Auth"
          component={AuthNavigator}
          options={{ headerShown: false }}
        />
      )}
    </AccountStack.Navigator>
  );
}

export function MainTabs() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom, 6);

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          elevation: 0,
          height: 56 + bottomPadding,
          paddingBottom: bottomPadding,
          paddingTop: 4,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
      }}
    >
      <Tab.Screen
        name="TreemapTab"
        component={TreemapNavigator}
        options={{
          tabBarLabel: "Treemap",
          tabBarIcon: ({ color, size }) => (
            <LayoutDashboard size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="PortfolioTab"
        component={PortfolioNavigator}
        options={{
          tabBarLabel: "Portefeuille",
          tabBarIcon: ({ color, size }) => (
            <Briefcase size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="HistoryTab"
        component={HistoryNavigator}
        options={{
          tabBarLabel: "Historique",
          tabBarIcon: ({ color, size }) => (
            <History size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="AnalyseTab"
        component={AnalyseNavigator}
        options={{
          tabBarLabel: "Analyse",
          tabBarIcon: ({ color, size }) => (
            <BarChart3 size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="SimulationTab"
        component={SimulationNavigator}
        options={{
          tabBarLabel: "Simulation",
          tabBarIcon: ({ color, size }) => (
            <Target size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="AccountTab"
        component={AccountNavigator}
        options={{
          tabBarLabel: "Compte",
          tabBarIcon: ({ color, size }) => (
            <User size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}
