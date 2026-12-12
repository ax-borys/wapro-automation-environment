export type MemoryStorage = {
   getItem: (key: string) => string | null;
   setItem: (key: string, value: string) => void;
   removeItem: (key: string) => void;
   clear: () => void;
   data: Map<string, string>;
};

/** A key-value storage kept in memory, shaped like zustand's StateStorage. */
export function memoryStorage(): MemoryStorage {
   const data = new Map<string, string>();

   return {
      data,
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => void data.set(key, value),
      removeItem: (key) => void data.delete(key),
      clear: () => data.clear(),
   };
}
