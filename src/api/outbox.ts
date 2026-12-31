// Changes made while offline are kept on the phone and sent, in order, as soon as the internet is back.
// Only safe, repeatable actions are queued (attendance, marks, syllabus). Money and account actions need to be online.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { onNetwork, isOnline } from './network';
import { toast } from '../utils/toast';

export interface OutboxItem { id: string; method: string; url: string; body: string; at: number; label: string }
const KEY = 'outbox:v1';
let items: OutboxItem[] = [];
let loaded = false;
let flushing = false;
let sender: ((it: OutboxItem) => Promise<void>) | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const registerSender = (fn: (it: OutboxItem) => Promise<void>) => { sender = fn; };
export const subscribeOutbox = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const pendingCount = () => items.length;
export const isSyncing = () => flushing;

async function load() {
  if (loaded) return;
  try { items = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]'); } catch { items = []; }
  loaded = true; emit();
}
const save = () => AsyncStorage.setItem(KEY, JSON.stringify(items)).catch(() => {});

const labelFor = (url: string) => /attendance/.test(url) ? 'Attendance' : /scores/.test(url) ? 'Marks' : /syllabus/.test(url) ? 'Syllabus' : 'Change';

export async function enqueue(method: string, url: string, body: any) {
  await load();
  items.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, method, url, body: typeof body === 'string' ? body : JSON.stringify(body ?? {}), at: Date.now(), label: labelFor(url) });
  await save(); emit();
}

export async function flushOutbox() {
  await load();
  if (flushing || !sender || items.length === 0 || !isOnline()) return;
  flushing = true; emit();
  let sent = 0;
  try {
    while (items.length) {
      const it = items[0];
      try { await sender(it); items.shift(); sent++; await save(); emit(); }
      catch (e: any) {
        if (!e?.response) break;                                   // still no connection: try again later
        items.shift(); await save(); emit();                       // the server refused it: drop it and say so
        toast.show({ kind: 'error', title: `${it.label} could not be saved`, message: e.response?.data?.error || e.response?.data?.message || 'The server refused this change.' });
      }
    }
  } finally { flushing = false; emit(); }
  if (sent) toast.show({ kind: 'success', title: `${sent} change${sent === 1 ? '' : 's'} synced`, message: 'Everything saved offline is now on the server.' });
}

export function initOutbox() {
  load().then(() => flushOutbox());
  const off = onNetwork((o) => { if (o) flushOutbox(); });
  const sub = AppState.addEventListener('change', (s) => { if (s === 'active') flushOutbox(); });
  return () => { off(); sub.remove(); };
}
