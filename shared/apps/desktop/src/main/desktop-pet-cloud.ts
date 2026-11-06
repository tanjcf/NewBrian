import {
  DEFAULT_PET_CLOUD,
  type PetAchievementsPayload,
  type PetIdentityPin,
  type PetRecord
} from "../shared/desktop-pet";

export interface PetCloudAuth {
  getAccessToken: () => Promise<string>;
  getAuthUserId: () => Promise<string>;
  readGatewayOrigin: () => Promise<string>;
  authHeaders: (token: string) => Record<string, string>;
  /** Rotate the desktop session after Spring rejects the current access token. */
  refreshAccessToken?: () => Promise<string>;
}

export interface PetCloudSnapshot {
  ok?: boolean;
  serverTime?: string;
  online?: boolean;
  pet: PetRecord | null;
  partnerInvite?: unknown;
  achievements?: PetAchievementsPayload["achievements"];
  pins?: PetIdentityPin[];
  plan?: string;
  features?: PetRecord["features"];
  heartbeat?: { accepted?: boolean; reason?: string; applied?: number };
  visitor?: PetRecord["partner"];
  daily?: PetRecord["daily"];
  mailUnread?: number;
  error?: string;
  message?: string;
  [key: string]: unknown;
}

export class PetCloudClient {
  constructor(private readonly auth: PetCloudAuth) {}

  async origin(): Promise<string> {
    const override = process.env.PET_CLOUD_ORIGIN?.replace(/\/+$/u, "");
    if (override) return override;
    try {
      const gateway = (await this.auth.readGatewayOrigin()).replace(/\/+$/u, "");
      if (gateway) return `${gateway}/api/desktop/pet`;
    } catch {
      // local cloud
    }
    return DEFAULT_PET_CLOUD;
  }

  async call<T>(method: string, path: string, body?: unknown, query?: Record<string, string>): Promise<T> {
    return this.callOnce(method, path, body, query, false);
  }

  private async callOnce<T>(
    method: string,
    path: string,
    body: unknown,
    query: Record<string, string> | undefined,
    retried: boolean,
    tokenOverride?: string
  ): Promise<T> {
    let token = (tokenOverride || (await this.auth.getAccessToken()) || "").trim();
    if (!token && !retried && this.auth.refreshAccessToken) {
      token = (await this.auth.refreshAccessToken().catch(() => "")).trim();
    }
    if (!token) {
      const error = new Error("未登录");
      (error as Error & { code?: string }).code = "PET_UNAUTH";
      throw error;
    }
    const origin = await this.origin();
    const params = query && Object.keys(query).length
      ? `?${new URLSearchParams(query).toString()}`
      : "";
    const verb = method.toUpperCase();
    const response = await fetch(`${origin}${path}${params}`, {
      method: verb,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...this.auth.authHeaders(token)
      },
      body: verb === "GET" || body == null ? undefined : JSON.stringify(body)
    });
    const json = await response.json() as T & { error?: string; message?: string };
    if (!response.ok) {
      const code = json.error || "PET_ERROR";
      const unauth = response.status === 401 || code === "PET_UNAUTH";
      if (unauth && !retried && this.auth.refreshAccessToken) {
        const refreshed = (await this.auth.refreshAccessToken().catch(() => "")).trim();
        if (refreshed) return this.callOnce(method, path, body, query, true, refreshed);
      }
      const error = new Error(json.message || json.error || `pet cloud ${response.status}`);
      (error as Error & { code?: string; status?: number }).code = code;
      (error as Error & { status?: number }).status = response.status;
      throw error;
    }
    return json;
  }

  private request<T>(method: string, path: string, body?: unknown) {
    return this.call<T>(method, path, body);
  }

  snapshot() {
    return this.request<PetCloudSnapshot>("GET", "/snapshot");
  }

  achievements(query?: Record<string, string>) {
    return this.call<PetAchievementsPayload>("GET", "/achievements", undefined, query);
  }

  hatch(input: { gender?: string; name?: string }) {
    return this.request<PetCloudSnapshot>("POST", "/hatch", input);
  }

  heartbeat(input: Record<string, unknown>) {
    return this.request<PetCloudSnapshot>("POST", "/heartbeat", input);
  }

  coupleInvite(input: Record<string, unknown>) {
    return this.request<PetCloudSnapshot>("POST", "/couple/invite", input);
  }

  coupleUnbind() {
    return this.request<PetCloudSnapshot>("POST", "/couple/unbind", {});
  }

  visitPresence() {
    return this.request<PetCloudSnapshot>("POST", "/visit/presence", {});
  }
}
