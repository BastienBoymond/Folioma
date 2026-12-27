import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StorageAdapter } from "@folioma/portfolio-manager";

export const asyncStorageAdapter: StorageAdapter = {
  async get<T>(key: string): Promise<T | undefined> {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  },
  async set(key: string, value: unknown): Promise<void> {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  },
  async remove(keys: string[]): Promise<void> {
    await AsyncStorage.multiRemove(keys);
  },
};
