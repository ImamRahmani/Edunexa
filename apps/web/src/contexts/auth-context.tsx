import * as React from 'react';
import { registerSessionExpiredListener, tokenStorage } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { authApi, type AuthUserProfile } from '@/lib/auth-api';

interface AuthContextValue {
  user: AuthUserProfile | null;
  initializing: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AuthUserProfile | null>(null);
  const [initializing, setInitializing] = React.useState(true);
  const [sessionNotice, setSessionNotice] = React.useState<string | null>(null);

  const clearSessionNotice = React.useCallback(() => {
    setSessionNotice(null);
  }, []);

  React.useEffect(() => {
    registerSessionExpiredListener((reason) => {
      setUser(null);
      setSessionNotice(
        reason === 'ACCOUNT_DEACTIVATED'
          ? 'Akun Anda telah dinonaktifkan oleh Admin. Silakan hubungi Admin Edunexa.'
          : 'Sesi Anda telah berakhir. Silakan masuk kembali.',
      );
    });

    return () => {
      registerSessionExpiredListener(null);
    };
  }, []);

  const refreshProfile = React.useCallback(async () => {
    const token = tokenStorage.getAccessToken();
    if (!token) {
      setUser(null);
      setInitializing(false);
      return;
    }

    try {
      const res = await authApi.me();
      if (res.user.role !== 'ADMIN' && res.user.role !== 'TENTOR') {
        tokenStorage.clear();
        setUser(null);
        setSessionNotice('Panel Web hanya dapat diakses oleh akun Admin dan Tentor.');
      } else {
        setUser(res.user);
      }
    } catch {
      tokenStorage.clear();
      setUser(null);
    } finally {
      setInitializing(false);
    }
  }, []);

  React.useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const login = React.useCallback(async (email: string, password: string) => {
    const res = await authApi.login(email.trim().toLowerCase(), password);

    if (res.user.role === 'STUDENT' || res.accountBlocked || !res.accessToken || !res.refreshToken) {
      tokenStorage.clear();
      throw new ApiError(403, {
        errorCode: 'WEB_ROLE_NOT_ALLOWED',
        message: 'Akun Murid hanya dapat masuk melalui Aplikasi Android Edunexa Home.',
        fieldErrors: {},
      });
    }

    tokenStorage.setTokens({
      accessToken: res.accessToken,
      refreshToken: res.refreshToken,
    });
    setSessionNotice(null);
    setUser(res.user);
  }, []);

  const logout = React.useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Tetap bersihkan token lokal meskipun sesi sudah kadaluarsa di server
    } finally {
      tokenStorage.clear();
      setUser(null);
    }
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      initializing,
      sessionNotice,
      clearSessionNotice,
      login,
      logout,
      refreshProfile,
    }),
    [user, initializing, sessionNotice, clearSessionNotice, login, logout, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
