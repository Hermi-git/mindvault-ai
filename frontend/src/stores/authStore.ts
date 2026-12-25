import { create } from 'zustand';
import { TokenStorage } from '@/lib/auth/storage';
import { authApi, type Profile, type TokenPair } from '@/services/api';

interface AuthState {
  user: Profile | null;
  /** `loading` until the stored session has been checked with the server. */
  status: 'loading' | 'signed-in' | 'signed-out' | 'unreachable';
  load: () => Promise<void>;
  signIn: (tokens: TokenPair) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  user: null,
  status: 'loading',

  load: async () => {
    if (!TokenStorage.getAccessToken()) {
      set({ user: null, status: 'signed-out' });
      return;
    }
    try {
      set({ user: await authApi.profile(), status: 'signed-in' });
    } catch {
      // A rejected session has been cleared by the API client by now.
      const signedOut = !TokenStorage.getAccessToken();
      set({ user: null, status: signedOut ? 'signed-out' : 'unreachable' });
    }
  },

  signIn: async (tokens) => {
    TokenStorage.setTokens(tokens.access_token, tokens.refresh_token);
    await get().load();
  },

  signOut: async () => {
    // Sign out here even if the server cannot be told.
    await authApi.logout().catch(() => undefined);
    TokenStorage.clearTokens();
    set({ user: null, status: 'signed-out' });
  },
}));
