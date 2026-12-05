import { cookies } from "next/headers";
import { anonymousViewer, type PortalViewer } from "./portal-chrome";

const djangoOrigin = new URL(process.env.DJANGO_BASE_URL ?? "http://127.0.0.1:8001").origin;
export type ContactIdentity = { name: string; email: string };

export function fetchPortalApi(path: string, session?: string) {
  return fetch(new URL(path, djangoOrigin), {
    cache: "no-store",
    headers: session ? { Cookie: `sessionid=${encodeURIComponent(session)}` } : undefined,
    signal: AbortSignal.timeout(5000),
  });
}

export async function getPortalSession() {
  const store = await cookies();
  return {
    session: store.get("sessionid")?.value,
    csrfToken: store.get("csrftoken")?.value,
  };
}

export async function getPortalViewer(session: Awaited<ReturnType<typeof getPortalSession>>, includeContact = false):
  Promise<PortalViewer & { contact?: ContactIdentity }> {
  if (!session.session) return anonymousViewer;
  try {
    const response = await fetchPortalApi(includeContact ? "/api/v1/viewer/?include=contact" : "/api/v1/viewer/", session.session);
    if (response.ok) return { ...await response.json(), csrfToken: session.csrfToken };
  } catch {
    // Public pages still work during a backend outage.
  }
  return anonymousViewer;
}
