"use client";
import { DEFAULT_SETTINGS, type Dataset, type Settings } from "../types";
import { assertImage, type Collection, type Repository } from "./repository";

const STORES = ["trades", "strategies", "psych", "alerts", "settings", "images"] as const;
/** A write is durable only once its transaction completes, not when the request succeeds. */
const done = (s: IDBObjectStore) => new Promise<void>((res, rej) => { s.transaction.oncomplete = () => res(); s.transaction.onerror = s.transaction.onabort = () => rej(s.transaction.error); });
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/** Browser-only persistence (IndexedDB). Demo and personal data live in separate databases. */
export class LocalRepository implements Repository {
  private db?: Promise<IDBDatabase>;
  private urls = new Map<string, string>();
  constructor(private name: "tcc-local" | "tcc-demo", private seed?: () => Dataset) {}

  private open() {
    return (this.db ??= new Promise((res, rej) => {
      const r = indexedDB.open(this.name, 1);
      r.onupgradeneeded = () => STORES.forEach((s) => r.result.createObjectStore(s));
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  }
  private async tx(store: (typeof STORES)[number], mode: IDBTransactionMode) {
    return (await this.open()).transaction(store, mode).objectStore(store);
  }
  private async set(store: (typeof STORES)[number], key: string, value: unknown) {
    const s = await this.tx(store, "readwrite");
    s.put(value, key);
    await done(s);
  }
  async load(): Promise<Dataset> {
    const all = async <T,>(s: (typeof STORES)[number]) => req((await this.tx(s, "readonly")).getAll() as IDBRequest<T[]>);
    let settings = await req((await this.tx("settings", "readonly")).get("main") as IDBRequest<Settings | undefined>);
    if (!settings && this.seed) {
      const d = this.seed();
      for (const c of ["trades", "strategies", "psych", "alerts"] as const) for (const x of d[c]) await this.set(c, x.id, x);
      await this.saveSettings(d.settings);
      settings = d.settings;
    }
    return {
      trades: await all("trades"), strategies: await all("strategies"), psych: await all("psych"), alerts: await all("alerts"),
      settings: { ...DEFAULT_SETTINGS, ...settings, goals: { ...DEFAULT_SETTINGS.goals, ...settings?.goals }, risk: { ...DEFAULT_SETTINGS.risk, ...settings?.risk } },
    };
  }
  async put<C extends Collection>(c: C, record: Dataset[C][number]) { await this.set(c, record.id, record); }
  private async del(store: (typeof STORES)[number], key: string) {
    const s = await this.tx(store, "readwrite");
    s.delete(key);
    await done(s);
  }
  async remove(c: Collection, id: string) { await this.del(c, id); }
  async saveSettings(s: Settings) { await this.set("settings", "main", s); }
  async saveImage(file: Blob) {
    assertImage(file);
    const id = crypto.randomUUID();
    await this.set("images", id, file);
    return id;
  }
  async imageUrl(ref: string) {
    if (!this.urls.has(ref)) {
      const blob = await req((await this.tx("images", "readonly")).get(ref) as IDBRequest<Blob | undefined>);
      if (!blob) return null;
      this.urls.set(ref, URL.createObjectURL(blob));
    }
    return this.urls.get(ref)!;
  }
  async removeImage(ref: string) { await this.del("images", ref); }
}
