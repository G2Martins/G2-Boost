import { backend } from "@/lib/backend";

/**
 * Interface choices (language, theme, menu width, AI provider and model). They live in this
 * webview's storage and in a small file of the app's data folder, because the copy opened as
 * administrator keeps a webview profile of its own that nobody else can write to.
 */
const OURS = "g2boost.";
let timer = 0;

export function pref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked: defaults
  }
}

export function setPref(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    return; // still works for this session
  }
  window.clearTimeout(timer);
  timer = window.setTimeout(save, 300);
}

const all = () =>
  Object.fromEntries(
    Object.keys(localStorage)
      .filter((k) => k.startsWith(OURS))
      .map((k) => [k, localStorage.getItem(k) ?? ""]),
  );
const save = () => void backend.uiPrefsSave(all()).catch(() => undefined);

/** Before the first render: take the choices made in the other copy, then keep both the same. */
export async function syncPrefs() {
  const file = await backend.uiPrefs().catch(() => null);
  if (!file) return;
  try {
    for (const [k, v] of Object.entries(file))
      if (k.startsWith(OURS) && typeof v === "string") localStorage.setItem(k, v);
    if (Object.entries(all()).some(([k, v]) => file[k] !== v)) save();
  } catch {
    /* storage blocked */
  }
}
