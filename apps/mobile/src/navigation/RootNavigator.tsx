import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { MainTabs } from "./MainTabs";
import { PortfolioSelectorModal } from "../screens/modals/PortfolioSelectorModal";
import { colors } from "../theme";
import type { RootStackParams } from "./types";

const Stack = createNativeStackNavigator<RootStackParams>();

export function RootNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="MainTabs"
        component={MainTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="PortfolioSelector"
        component={PortfolioSelectorModal}
        options={{
          presentation: "modal",
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      />
    </Stack.Navigator>
  );
}
