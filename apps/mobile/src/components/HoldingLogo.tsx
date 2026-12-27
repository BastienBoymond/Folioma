import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { holdingLogoUrl, holdingMonogram } from "@folioma/core";
import type { HoldingLogoSource } from "@folioma/core";
import { colors, radius, spacing } from "../theme";

interface Props {
  stock: HoldingLogoSource;
  name: string;
}

export function HoldingLogo({ stock, name }: Props) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = holdingLogoUrl(stock);
  if (!url || failedUrl === url) {
    return (
      <View style={[styles.box, styles.monogram]}>
        <Text style={styles.initials}>{holdingMonogram(name)}</Text>
      </View>
    );
  }
  return <Image source={{ uri: url }} style={styles.box} onError={() => setFailedUrl(url)} />;
}

const styles = StyleSheet.create({
  box: {
    width: 36,
    height: 36,
    marginRight: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  monogram: {
    alignItems: "center",
    justifyContent: "center",
  },
  initials: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
});
