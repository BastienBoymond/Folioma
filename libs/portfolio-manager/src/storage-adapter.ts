export interface StorageAdapter {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  remove(keys: string[]): Promise<void>;
  multiGet?(keys: string[]): Promise<Record<string, unknown>>;
  multiSet?(entries: Record<string, unknown>): Promise<void>;
}
