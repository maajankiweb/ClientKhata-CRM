const TOKEN_KEY = 'nexuscrm_token';
const SESSION_CACHE_PREFIX = 'ck_session_cache:';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    clearSessionApiCache();
  }
}

export function clearSessionApiCache() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(SESSION_CACHE_PREFIX)) keys.push(k);
    }
    for (const k of keys) sessionStorage.removeItem(k);
  } catch {
    // ignore storage limits
  }
}

function isCacheableGet(path: string, method: string): boolean {
  if (method.toUpperCase() !== 'GET') return false;
  if (!path.startsWith('/api/')) return false;
  // Never store settings/secrets/credentials beyond active memory; /api/auth/me is stored only in ephemeral sessionStorage for offline reload continuity
  if (path.startsWith('/api/auth/') && path !== '/api/auth/me') return false;
  if (path.startsWith('/api/settings')) return false;
  return true;
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const method = (options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      credentials: 'same-origin',
      headers,
    });
  } catch (networkErr) {
    // Offline / server unreachable fallback: session-scoped read-only cache
    let cachedHit: T | null = null;
    if (isCacheableGet(path, method)) {
      try {
        const cached = sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${path}`);
        if (cached) cachedHit = JSON.parse(cached) as T;
      } catch {
        // ignore parse errors
      }
    }
    window.dispatchEvent(new CustomEvent('clientkhata:offline-readonly', { detail: true }));
    if (cachedHit !== null) {
      return cachedHit;
    }
    if (method !== 'GET') {
      throw new Error('Offline mode: changes require a connection to your ClientKhata server.');
    }
    throw networkErr;
  }

  if (res.status === 401 && !path.includes('/api/auth/login')) {
    setToken(null);
    window.dispatchEvent(new Event('nexuscrm:unauthorized'));
  }

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }

  if (isCacheableGet(path, method)) {
    try {
      sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${path}`, JSON.stringify(data));
      window.dispatchEvent(new CustomEvent('clientkhata:offline-readonly', { detail: false }));
    } catch {
      // ignore quota
    }
  }

  return data as T;
}
