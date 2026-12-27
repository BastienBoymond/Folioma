import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Pressable,
} from "react-native";
import { CircleCheck, CircleAlert } from "lucide-react-native";
import { colors, spacing, radius } from "../theme";

interface InfoModalProps {
  visible: boolean;
  title: string;
  message: string;
  type?: "success" | "error";
  onClose: () => void;
}

export function InfoModal({
  visible,
  title,
  message,
  type = "success",
  onClose,
}: InfoModalProps) {
  const isError = type === "error";
  const Icon = isError ? CircleAlert : CircleCheck;
  const iconColor = isError ? colors.down : colors.up;
  const barColor = isError ? colors.down : colors.up;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.panel} onPress={() => {}}>
          <View style={[styles.accentBar, { backgroundColor: barColor }]} />
          <View style={styles.header}>
            <Icon size={20} color={iconColor} />
            <Text style={styles.title}>{title}</Text>
          </View>
          <Text style={styles.message}>{message}</Text>
          <TouchableOpacity
            style={styles.okBtn}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <Text style={styles.okText}>OK</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(13, 17, 23, 0.85)",
    justifyContent: "center",
    alignItems: "center",
  },
  panel: {
    width: "85%",
    maxWidth: 340,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: "hidden",
    paddingTop: spacing.xl + 3,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },
  accentBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  title: {
    color: colors.white,
    fontSize: 17,
    fontWeight: "700",
  },
  message: {
    color: colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  okBtn: {
    marginTop: spacing.xl,
    paddingVertical: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
  },
  okText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
});
