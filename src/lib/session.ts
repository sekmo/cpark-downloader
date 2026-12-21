import { cookies } from "next/headers";
import { AUTH_COOKIE, verifyToken } from "./auth";

export async function isAuthenticated(): Promise<boolean> {
  const secret = process.env.APP_PASSWORD;
  if (!secret) return false;
  const store = await cookies();
  return verifyToken(store.get(AUTH_COOKIE)?.value, secret);
}
