type ApiError = { message: string; requestId?: string };

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${escapeRegExp(name)}=([^;]*)`));
  return match ? decodeURIComponent(match[1]!) : null;
}

class ApiClient {
  private baseUrl: string;
  private accessToken: string | null = null;

  constructor() {
    this.baseUrl = (import.meta as any).env?.VITE_API_BASE_URL || "http://localhost:4000";
  }

  setAccessToken(token: string | null) {
    this.accessToken = token;
  }

  async request<T>(path: string, init?: RequestInit): Promise<T> {
    return this.requestInternal<T>(path, init, true);
  }

  private async requestInternal<T>(path: string, init: RequestInit | undefined, allowRefresh: boolean): Promise<T> {
    const headers = new Headers(init?.headers || {});
    headers.set("Content-Type", "application/json");
    if (this.accessToken) headers.set("Authorization", `Bearer ${this.accessToken}`);

    // CSRF protection for cookie-based refresh/logout endpoints
    if (path.startsWith("/api/v1/auth/refresh") || path.startsWith("/api/v1/auth/logout")) {
      const csrf = getCookie("uams_csrf");
      if (csrf) headers.set("x-csrf-token", csrf);
    }

    const res = await fetch(this.baseUrl + path, { ...init, headers, credentials: "include" });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (res.status === 401 && allowRefresh && !path.startsWith("/api/v1/auth/")) {
      try {
        const refreshed = await this.requestInternal<{ accessToken: string }>(
          "/api/v1/auth/refresh",
          { method: "POST", body: JSON.stringify({}) },
          false
        );
        this.setAccessToken(refreshed.accessToken);
        localStorage.setItem("uams_access", refreshed.accessToken);
        return this.requestInternal<T>(path, init, false);
      } catch {
        // fall through to original error
      }
    }

    if (!res.ok) {
      const err = (data || { message: "Request failed" }) as ApiError;
      throw new Error(err.message);
    }
    return data as T;
  }
}

export const api = new ApiClient();

