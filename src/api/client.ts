import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { isOnline } from './network';
import { enqueue, registerSender } from './outbox';
import { BRAND } from '../brand';

// The client's backend (auth, students, fees, attendance, etc.), set in brand/<id>/brand.json.
// EXPO_PUBLIC_SOLUTIONS_API_URL points to the separate Solutions Hub backend — see solutions.tsx.
const API_URL = process.env.EXPO_PUBLIC_API_URL || BRAND.apiUrl;

/** The site the API belongs to (for public document links such as receipts). */
export const WEB_URL = API_URL.replace(/\/api\/v1\/?$/, '');

const client = axios.create({
  baseURL: API_URL,
  timeout: 30000,
});

// Add a request interceptor to attach the JWT token
client.interceptors.request.use(
  async (config) => {
    let token = null;
    if (Platform.OS === 'web') {
      token = localStorage.getItem('userToken');
    } else {
      token = await SecureStore.getItemAsync('userToken');
    }
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ── Offline + no-duplicates layer ──
// 1. The same save sent twice within a moment (a double tap) is sent once, and both taps get the same answer.
// 2. Offline: safe actions (attendance, marks, syllabus) are saved on the phone and sent later; everything else says it needs internet.
const baseAdapter = axios.getAdapter(client.defaults.adapter as any);
const inflight = new Map<string, Promise<any>>();
const QUEUEABLE = [/^\/teacher\/attendance$/, /^\/teacher\/bulk_save_attendance$/, /^\/teacher\/scores\/[^/]+$/, /^\/teacher\/syllabus\/update$/];

client.defaults.adapter = async (config: any) => {
  const method = String(config.method || 'get').toLowerCase();
  if (method === 'get' || config.__flush) return baseAdapter(config);
  const url = String(config.url || '');

  if (!isOnline()) {
    if (QUEUEABLE.some((r) => r.test(url))) {
      await enqueue(method, url, config.data);
      return { data: { success: true, queued: true, message: 'Saved on this phone. It will be sent when you are back online.' }, status: 200, statusText: 'Queued', headers: {}, config } as any;
    }
    const err: any = new Error("You're offline. This needs an internet connection.");
    err.offline = true;
    err.response = { status: 0, data: { error: "You're offline. This needs an internet connection." } };
    throw err;
  }

  const isForm = typeof FormData !== 'undefined' && config.data instanceof FormData;
  const key = `${method} ${url} ${isForm ? '' : String(config.data)}`;
  const hit = inflight.get(key);
  if (hit) return hit;
  const p = baseAdapter(config);
  inflight.set(key, p);
  const clear = () => setTimeout(() => inflight.delete(key), 1500);
  p.then(clear, clear);
  return p;
};

registerSender(async (it) => {
  await client.request({ method: it.method as any, url: it.url, data: it.body, headers: { 'Content-Type': 'application/json' }, __flush: true } as any);
});

export default client;
