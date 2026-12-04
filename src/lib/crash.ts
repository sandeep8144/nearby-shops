import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { API_URL } from './api/client';
import { getDeviceInfo } from './device';

/**
 * Crash reporting so problems on real phones can be seen and fixed (Admin → More → Crashes).
 * - JavaScript errors: sent right away; fatal ones are also saved to a file first, because the
 *   app closes before a network request can finish.
 * - Native (Java/Kotlin) crashes: a small Android hook (plugins/withCrashFile.js) writes the
 *   stack trace to a file; it is sent on the next launch.
 */
const JS_FILE = 'last_js_crash.json';
const NATIVE_FILE = 'last_native_crash.txt';

type Kind = 'js' | 'native' | 'render';

export async function reportError(kind: Kind, message: string, stack?: string) {
  try {
    const device = await getDeviceInfo();
    await fetch(`${API_URL}/api/client-errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, message: message.slice(0, 1000), stack: stack?.slice(0, 12000), ...device }),
    });
  } catch {
    // offline — nothing else to do
  }
}

function file(name: string) {
  return new File(Paths.document, name);
}

/** Sends crashes saved during an earlier launch. */
async function sendPending() {
  if (Platform.OS === 'web') return;
  try {
    const js = file(JS_FILE);
    if (js.exists) {
      const { message, stack } = JSON.parse(js.textSync()) as { message: string; stack?: string };
      js.delete();
      await reportError('js', message, stack);
    }
    const native = file(NATIVE_FILE);
    if (native.exists) {
      const text = native.textSync();
      native.delete();
      await reportError('native', text.split('\n')[0] ?? 'native crash', text);
    }
  } catch {
    // never let crash reporting itself crash the app
  }
}

let installed = false;

export function installCrashReporter() {
  if (installed) return;
  installed = true;
  sendPending();

  const EU = (globalThis as unknown as { ErrorUtils?: { getGlobalHandler: () => (e: Error, fatal?: boolean) => void; setGlobalHandler: (h: (e: Error, fatal?: boolean) => void) => void } }).ErrorUtils;
  if (!EU) return;
  const previous = EU.getGlobalHandler();
  EU.setGlobalHandler((error, isFatal) => {
    const message = `${isFatal ? 'FATAL: ' : ''}${error?.message ?? String(error)}`;
    if (isFatal && Platform.OS !== 'web') {
      try {
        file(JS_FILE).writeSync(JSON.stringify({ message, stack: error?.stack }));
      } catch {
        // ignore
      }
    }
    reportError('js', message, error?.stack);
    previous(error, isFatal);
  });
}
