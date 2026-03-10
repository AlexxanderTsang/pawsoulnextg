export interface LocalJournalEntry {
  id: string;
  userId: string;
  petId?: string;
  title: string;
  category: string;
  mood?: string;
  note: string;
  images?: string[];
  createdAt: string;
}

export interface LocalReminder {
  id: string;
  userId: string;
  title: string;
  type: string;
  time: string;
  message: string;
  createdAt: string;
}

export interface LocalGlucoseReading {
  id: string;
  userId: string;
  petId?: string;
  value: number;
  status: 'Low' | 'Normal' | 'High';
  capturedAt: string;
  source: 'scan';
}

export interface LocalDetectorDevice {
  id: string;
  userId: string;
  name: string;
  source: 'bluetooth' | 'manual';
  signal: 'Strong' | 'Good' | 'Fair';
  batteryLevel?: number;
  connectedAt: string;
  isActive: boolean;
}

const KEY_PREFIX = 'pawsoul';

function getStorageKey(base: string, userId?: string): string {
  return `${KEY_PREFIX}:${base}:${userId || 'guest'}`;
}

function readArray<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as T[] : [];
  } catch {
    return [];
  }
}

function writeArray<T>(key: string, value: T[]): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function getJournalEntries(userId?: string, petId?: string): LocalJournalEntry[] {
  const entries = readArray<LocalJournalEntry>(getStorageKey('journal_entries', userId));
  const filtered = petId ? entries.filter((entry) => entry.petId === petId) : entries;
  return filtered.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

export function addJournalEntry(userId: string | undefined, entry: Omit<LocalJournalEntry, 'id' | 'createdAt'>): LocalJournalEntry {
  const key = getStorageKey('journal_entries', userId);
  const existing = readArray<LocalJournalEntry>(key);
  const nextEntry: LocalJournalEntry = {
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString()
  };

  writeArray(key, [nextEntry, ...existing]);
  return nextEntry;
}

export function getReminders(userId?: string): LocalReminder[] {
  return readArray<LocalReminder>(getStorageKey('reminders', userId)).sort(
    (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)
  );
}

export function addReminder(userId: string | undefined, reminder: Omit<LocalReminder, 'id' | 'createdAt'>): LocalReminder {
  const key = getStorageKey('reminders', userId);
  const existing = readArray<LocalReminder>(key);
  const nextReminder: LocalReminder = {
    ...reminder,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString()
  };

  writeArray(key, [nextReminder, ...existing]);
  return nextReminder;
}

export function getGlucoseReadings(userId?: string, petId?: string): LocalGlucoseReading[] {
  const readings = readArray<LocalGlucoseReading>(getStorageKey('glucose_readings', userId));
  const filtered = petId ? readings.filter((reading) => reading.petId === petId) : readings;
  return filtered.sort((a, b) => +new Date(b.capturedAt) - +new Date(a.capturedAt));
}

export function addGlucoseReading(userId: string | undefined, reading: Omit<LocalGlucoseReading, 'id' | 'capturedAt'>): LocalGlucoseReading {
  const key = getStorageKey('glucose_readings', userId);
  const existing = readArray<LocalGlucoseReading>(key);
  const nextReading: LocalGlucoseReading = {
    ...reading,
    id: crypto.randomUUID(),
    capturedAt: new Date().toISOString()
  };

  writeArray(key, [nextReading, ...existing]);
  return nextReading;
}

export function getDetectorDevices(userId?: string): LocalDetectorDevice[] {
  return readArray<LocalDetectorDevice>(getStorageKey('detector_devices', userId)).sort(
    (a, b) => +new Date(b.connectedAt) - +new Date(a.connectedAt)
  );
}

export function setActiveDetectorDevice(userId: string | undefined, deviceId: string): void {
  const key = getStorageKey('detector_devices', userId);
  const existing = readArray<LocalDetectorDevice>(key);
  const updated = existing.map((device) => ({
    ...device,
    isActive: device.id === deviceId
  }));
  writeArray(key, updated);
}

export function saveDetectorDevice(
  userId: string | undefined,
  device: Omit<LocalDetectorDevice, 'connectedAt' | 'isActive' | 'userId'>
): LocalDetectorDevice {
  const key = getStorageKey('detector_devices', userId);
  const existing = readArray<LocalDetectorDevice>(key);
  const now = new Date().toISOString();

  const merged = existing
    .filter((item) => item.id !== device.id)
    .map((item) => ({ ...item, isActive: false }));

  const nextDevice: LocalDetectorDevice = {
    ...device,
    userId: userId || 'guest',
    connectedAt: now,
    isActive: true
  };

  writeArray(key, [nextDevice, ...merged]);
  return nextDevice;
}

export function getActiveDetectorDevice(userId?: string): LocalDetectorDevice | null {
  const devices = getDetectorDevices(userId);
  return devices.find((device) => device.isActive) || null;
}
