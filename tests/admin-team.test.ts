import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeNeon } from "./fake-neon";

// Cuentas de administración por invitación: la dueña invita, la persona crea su cuenta con el enlace,
// entra con su usuario, y al quitarle el acceso su sesión deja de valer.
const jar = new Map<string, string>();

async function setup() {
  vi.resetModules();
  jar.clear();
  const fake = createFakeNeon();
  vi.doMock("@neondatabase/serverless", () => ({ neon: fake.neon }));
  vi.doMock("@/lib/security", () => ({ isRateLimited: async () => false }));
  vi.doMock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined) }) }));
  process.env.DATABASE_URL = "postgres://fake"; delete process.env.VERCEL;
  process.env.ADMIN_USERNAME = "duena"; process.env.ADMIN_PASSWORD = "clave-de-la-duena";
  process.env.ADMIN_SESSION_SECRET = "x".repeat(40);
  const auth = await import("@/lib/admin-auth");
  const team = await import("@/app/api/admin/team/route");
  const invitation = await import("@/app/api/admin/invitation/route");
  const login = await import("@/app/api/admin/login/route");
  return { auth, team, invitation, login };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

const json = (body: unknown) => new Request("http://localhost/api/admin/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const form = (url: string, fields: Record<string, string>) => { const data = new FormData(); for (const [k, v] of Object.entries(fields)) data.set(k, v); return new Request(`http://localhost${url}`, { method: "POST", body: data }); };
const cookieFrom = (response: Response) => decodeURIComponent(/eldivan_admin=([^;]*)/.exec(response.headers.get("set-cookie") || "")?.[1] || "");

async function signInAsOwner(ctx: Ctx) { jar.set("eldivan_admin", ctx.auth.createAdminSession()); }
async function inviteAndAccept(ctx: Ctx, username = "laura") {
  await signInAsOwner(ctx);
  const created = await (await ctx.team.POST(json({ action: "invite", name: "Laura Méndez" }))).json();
  const token = new URL(created.link).searchParams.get("token")!;
  const accepted = await ctx.invitation.POST(form("/api/admin/invitation", { token, username, name: "Laura Méndez", password: "una-clave-larga", confirm: "una-clave-larga" }));
  return { created, token, accepted };
}

describe("admin accounts by invitation", () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it("the owner invites; the invitee creates an account, is signed in, and the link is single-use", async () => {
    const ctx = await setup();
    const { created, token, accepted } = await inviteAndAccept(ctx);
    expect(created.link).toMatch(/^http:\/\/localhost\/administracion\/invitacion\?token=[\w-]{40,}$/);
    expect(accepted.headers.get("location")).toBe("http://localhost/administracion");
    jar.set("eldivan_admin", cookieFrom(accepted));
    expect(await ctx.auth.getAdminIdentity()).toMatchObject({ role: "admin", username: "laura", name: "Laura Méndez" });

    const again = await ctx.invitation.POST(form("/api/admin/invitation", { token, username: "otra", name: "x", password: "una-clave-larga", confirm: "una-clave-larga" }));
    expect(decodeURIComponent(again.headers.get("location") || "")).toMatch(/ya se usó/);
  });

  it("the invitee logs in with their own username; the owner still logs in with the Vercel credentials", async () => {
    const ctx = await setup();
    await inviteAndAccept(ctx);
    jar.clear();
    const ok = await ctx.login.POST(form("/api/admin/login", { username: "laura", password: "una-clave-larga" }));
    expect(ok.headers.get("location")).toBe("http://localhost/administracion");
    jar.set("eldivan_admin", cookieFrom(ok));
    expect((await ctx.auth.getAdminIdentity())?.role).toBe("admin");

    const wrong = await ctx.login.POST(form("/api/admin/login", { username: "laura", password: "otra-clave-cualquiera" }));
    expect(wrong.headers.get("location")).toMatch(/error=1/);
    const owner = await ctx.login.POST(form("/api/admin/login", { username: "duena", password: "clave-de-la-duena" }));
    jar.set("eldivan_admin", cookieFrom(owner));
    expect((await ctx.auth.getAdminIdentity())?.role).toBe("owner");
  });

  it("invited admins are master accounts: they manage access too, but cannot revoke themselves", async () => {
    const ctx = await setup();
    const { accepted } = await inviteAndAccept(ctx);
    jar.set("eldivan_admin", cookieFrom(accepted));

    const mine = await (await ctx.team.GET()).json();
    expect(mine.me).toBe(mine.users[0].id);
    const invited = await (await ctx.team.POST(json({ action: "invite", name: "Pedro" }))).json();
    expect(invited.ok).toBe(true);
    expect(invited.link).toMatch(/\/administracion\/invitacion\?token=/);
    const self = await ctx.team.POST(json({ action: "revoke", id: mine.me }));
    expect(self.status).toBe(400);
    expect((await (await ctx.team.GET()).json()).users).toHaveLength(1);

    jar.delete("eldivan_admin");
    expect((await ctx.team.GET()).status).toBe(401);
  });

  it("revoking an account ends its session immediately", async () => {
    const ctx = await setup();
    const { accepted } = await inviteAndAccept(ctx);
    const lauraSession = cookieFrom(accepted);

    await signInAsOwner(ctx);
    const list = await (await ctx.team.GET()).json();
    expect(list.users).toHaveLength(1);
    expect(JSON.stringify(list)).not.toMatch(/passwordHash|tokenHash/);
    await ctx.team.POST(json({ action: "revoke", id: list.users[0].id }));

    jar.set("eldivan_admin", lauraSession);
    expect(await ctx.auth.hasAdminSession()).toBe(false);
  });

  it("rejects the owner's username, duplicates, bad usernames, short or mismatched passwords", async () => {
    const ctx = await setup();
    await signInAsOwner(ctx);
    const token = new URL((await (await ctx.team.POST(json({ action: "invite", name: "Ana" }))).json()).link).searchParams.get("token")!;
    const tryAccept = async (fields: Record<string, string>) => decodeURIComponent((await ctx.invitation.POST(form("/api/admin/invitation", { token, name: "Ana", password: "una-clave-larga", confirm: "una-clave-larga", ...fields }))).headers.get("location") || "");
    expect(await tryAccept({ username: "DUENA" })).toMatch(/ocupado/);
    expect(await tryAccept({ username: "a b" })).toMatch(/3 a 32 caracteres/);
    expect(await tryAccept({ username: "ana", password: "corta", confirm: "corta" })).toMatch(/al menos 10/);
    expect(await tryAccept({ username: "ana", confirm: "distinta-clave" })).toMatch(/no coinciden/);
    expect(await tryAccept({ username: "ana" })).toBe("http://localhost/administracion");
  });

  it("a cancelled or forged invitation does not work, and signed-out visitors get 401", async () => {
    const ctx = await setup();
    expect((await ctx.team.GET()).status).toBe(401);
    await signInAsOwner(ctx);
    const created = await (await ctx.team.POST(json({ action: "invite", name: "Ana" }))).json();
    await ctx.team.POST(json({ action: "cancel", id: created.invite.id }));
    const token = new URL(created.link).searchParams.get("token")!;
    for (const t of [token, "inventado"]) {
      const response = await ctx.invitation.POST(form("/api/admin/invitation", { token: t, username: "ana", name: "Ana", password: "una-clave-larga", confirm: "una-clave-larga" }));
      expect(decodeURIComponent(response.headers.get("location") || "")).toMatch(/ya se usó, se canceló o venció/);
    }
  });

  it("a forged session for an unknown account is rejected", async () => {
    const ctx = await setup();
    jar.set("eldivan_admin", ctx.auth.createAdminSession({ id: "no-existe", passwordHash: "h" }));
    expect(await ctx.auth.hasAdminSession()).toBe(false);
    jar.set("eldivan_admin", "admin:9999999999.firma-falsa");
    expect(await ctx.auth.hasAdminSession()).toBe(false);
  });
});
