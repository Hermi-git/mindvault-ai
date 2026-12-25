/** JWT pair in localStorage. Safe to call where storage is unavailable. */
const ACCESS = 'mindvault_access_token';
const REFRESH = 'mindvault_refresh_token';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export const TokenStorage = {
  getAccessToken: () => read(ACCESS),
  getRefreshToken: () => read(REFRESH),
  setTokens(accessToken: string, refreshToken: string) {
    localStorage.setItem(ACCESS, accessToken);
    localStorage.setItem(REFRESH, refreshToken);
  },
  clearTokens() {
    try {
      localStorage.removeItem(ACCESS);
      localStorage.removeItem(REFRESH);
    } catch {
      // Nothing was stored.
    }
  },
};
