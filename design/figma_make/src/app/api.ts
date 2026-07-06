// API client for the secure backend. Bearer-token auth stored in localStorage.
// Same-origin by default: requests go to "/api/…" and Vite (dev) or the
// reverse proxy (prod) forwards them to the backend. Works locally and through
// a public tunnel without hardcoding the host.
const BASE: string = (import.meta as any).env?.VITE_API_URL ?? "";

let token: string | null = localStorage.getItem("tc_token");

async function call(method: string, path: string, body?: any) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = "Bearer " + token;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let msg = "Ошибка сервера";
    try {
      msg = (await res.json()).error || msg;
    } catch {}
    throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  get token() {
    return token;
  },
  async login(email: string, password: string) {
    const d = await call("POST", "/api/login", { email, password });
    token = d.token;
    localStorage.setItem("tc_token", token!);
    return d;
  },
  logout() {
    call("POST", "/api/logout").catch(() => {});
    token = null;
    localStorage.removeItem("tc_token");
  },
  bootstrap() {
    return call("GET", "/api/bootstrap");
  },
  createIssue(data: any) {
    return call("POST", "/api/issues", data);
  },
  updateIssue(id: string, data: any) {
    return call("PATCH", "/api/issues/" + id, data);
  },
  addComment(id: string, text: string) {
    return call("POST", "/api/issues/" + id + "/comments", { text });
  },
  readAllNotifications() {
    return call("POST", "/api/notifications/read-all");
  },
};
