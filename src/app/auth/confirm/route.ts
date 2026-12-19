import { NextResponse } from "next/server";
import { createClient } from "@/backend/auth/server";
import { safeNext, authLink } from "@/shared/auth/return-path";
import { isSupabaseConfigured } from "@/backend/supabase/client";

/** Complete email confirmation in the signing-up browser. Another browser can sign in normally. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  if (code && isSupabaseConfigured()) {
    const client = await createClient();
    const result = await client.auth.exchangeCodeForSession(code).catch(() => null);
    if (result?.data.session) return NextResponse.redirect(new URL(next, request.url));
  }
  return NextResponse.redirect(new URL(authLink("/login", next), request.url));
}
