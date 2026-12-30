import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiFetch,
  clearApiCache,
  detectDeviceName,
  detectDeviceType,
  getOrCreateDeviceId,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../api/client';
import { syncNativeTheme } from '../lib/native';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(getStoredToken);
  const [user, setUser] = useState(null);
  const [preferences, setPreferences] = useState({
    theme: 'light',
    layoutMode: 'auto',
    captionMode: 'bilingual',
    defaultTrack: 'dub',
    playbackRate: 1.0,
    autoTurnPage: true,
    coverStyle: 'flat',
  });
  const [defaultNotebookId, setDefaultNotebookId] = useState(null);
  const [loading, setLoading] = useState(Boolean(getStoredToken()));
  const [evictionNotice, setEvictionNotice] = useState('');

  const applyThemeDom = useCallback(() => {
    document.documentElement.dataset.theme = 'light';
    syncNativeTheme('light', false);
  }, []);

  const clearSession = useCallback(() => {
    clearApiCache();
    setStoredToken('');
    setToken('');
    setUser(null);
    setDefaultNotebookId(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    applyThemeDom();
  }, [applyThemeDom]);

  const refreshMe = useCallback(async (overrideToken) => {
    const activeToken = overrideToken ?? getStoredToken();
    if (!activeToken) {
      setLoading(false);
      return null;
    }
    try {
      const data = await apiFetch('/api/auth/me', { token: activeToken });
      setUser(data.user);
      setDefaultNotebookId(data.defaultNotebookId);
      if (data.preferences) {
        setPreferences(data.preferences);
      }
      return data;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = useCallback(async (username, password) => {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      skipAuthRedirect: true,
      body: {
        username,
        password,
        deviceId: getOrCreateDeviceId(),
        deviceName: detectDeviceName(),
        deviceType: detectDeviceType(),
      },
    });
    setStoredToken(res.token);
    setToken(res.token);
    if (res.evictedDevices > 0) {
      setEvictionNotice(
        `已达到最多 ${res.maxDevices} 台同时在线设备上限，系统已自动下线最久未活跃的 ${res.evictedDevices} 台旧设备。`
      );
    } else {
      setEvictionNotice('');
    }
    await refreshMe(res.token);
    return res;
  }, [refreshMe]);

  const register = useCallback(async ({ inviteCode, username, displayName, email, password }) => {
    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      skipAuthRedirect: true,
      body: {
        inviteCode,
        username,
        displayName,
        email,
        password,
        deviceId: getOrCreateDeviceId(),
        deviceName: detectDeviceName(),
        deviceType: detectDeviceType(),
      },
    });
    setStoredToken(res.token);
    setToken(res.token);
    setEvictionNotice('');
    await refreshMe(res.token);
    return res;
  }, [refreshMe]);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await apiFetch('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
      }
    } catch {
      // ignore logout network errors
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const updatePreferences = useCallback(async (patch) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
    if (!getStoredToken()) return;
    const res = await apiFetch('/api/user/preferences', {
      method: 'PUT',
      body: patch,
    });
    if (res?.preferences) setPreferences(res.preferences);
  }, []);

  const dismissEvictionNotice = useCallback(() => setEvictionNotice(''), []);
  const setAuthToken = useCallback((nextTok) => {
    clearApiCache();
    setStoredToken(nextTok);
    setToken(nextTok);
  }, []);

  const ctxValue = useMemo(
    () => ({
      token,
      user,
      preferences,
      defaultNotebookId,
      loading,
      isAdmin: user?.role === 'admin',
      evictionNotice,
      dismissEvictionNotice,
      login,
      register,
      logout,
      refreshMe,
      updatePreferences,
      setToken: setAuthToken,
    }),
    [
      token,
      user,
      preferences,
      defaultNotebookId,
      loading,
      evictionNotice,
      dismissEvictionNotice,
      login,
      register,
      logout,
      refreshMe,
      updatePreferences,
      setAuthToken,
    ]
  );

  return (
    <AuthContext.Provider value={ctxValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
