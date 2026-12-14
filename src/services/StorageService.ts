import type { CalibrationBox, RecordedTake, StudioPreferences } from '@/engines/types';

const DB_NAME = 'ai-hand-music-studio-db';
const DB_VERSION = 1;
const STORE_SETTINGS = 'settings';
const STORE_TAKES = 'takes';
const CALIBRATION_KEY = 'calibration-box';
const PREFERENCES_KEY = 'studio-preferences';

export class StorageService {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable in this environment'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS);
        }
        if (!db.objectStoreNames.contains(STORE_TAKES)) {
          db.createObjectStore(STORE_TAKES, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
    });
    return this.dbPromise;
  }

  async saveCalibration(box: CalibrationBox): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SETTINGS, 'readwrite');
        tx.objectStore(STORE_SETTINGS).put(box, CALIBRATION_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Non-fatal if browser blocks storage in private mode
    }
  }

  async loadCalibration(): Promise<CalibrationBox | null> {
    try {
      const db = await this.openDb();
      return await new Promise<CalibrationBox | null>((resolve, reject) => {
        const tx = db.transaction(STORE_SETTINGS, 'readonly');
        const req = tx.objectStore(STORE_SETTINGS).get(CALIBRATION_KEY);
        req.onsuccess = () => resolve((req.result as CalibrationBox | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async savePreferences(prefs: StudioPreferences): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SETTINGS, 'readwrite');
        tx.objectStore(STORE_SETTINGS).put(prefs, PREFERENCES_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Non-fatal in private browsing
    }
  }

  async loadPreferences(): Promise<Partial<StudioPreferences> | null> {
    try {
      const db = await this.openDb();
      return await new Promise<Partial<StudioPreferences> | null>((resolve, reject) => {
        const tx = db.transaction(STORE_SETTINGS, 'readonly');
        const req = tx.objectStore(STORE_SETTINGS).get(PREFERENCES_KEY);
        req.onsuccess = () => resolve((req.result as Partial<StudioPreferences> | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async saveTake(take: RecordedTake): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TAKES, 'readwrite');
      tx.objectStore(STORE_TAKES).put(take);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async listTakes(): Promise<RecordedTake[]> {
    try {
      const db = await this.openDb();
      return await new Promise<RecordedTake[]>((resolve, reject) => {
        const tx = db.transaction(STORE_TAKES, 'readonly');
        const req = tx.objectStore(STORE_TAKES).getAll();
        req.onsuccess = () => {
          const items = (req.result as RecordedTake[]) ?? [];
          items.sort((a, b) => b.createdAt - a.createdAt);
          resolve(items);
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async deleteTake(id: string): Promise<void> {
    const db = await this.openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TAKES, 'readwrite');
      tx.objectStore(STORE_TAKES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
