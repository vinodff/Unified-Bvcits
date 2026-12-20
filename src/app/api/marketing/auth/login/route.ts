import { NextRequest, NextResponse } from "next/server";
import { login, isDevMode } from "@/backend/marketing/auth";
import { getStudioAccess } from "@/backend/marketing/studio-access";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { pin?: string };
    if (typeof body?.pin !== "string" || !body.pin) return NextResponse.json({ error: "PIN required" }, { status: 400 });
    const result = await login(body.pin);
    if (!result.ok) return NextResponse.json({ error: "Invalid PIN" }, { status: 401 });
    return NextResponse.json({ ok: true, dev: result.dev, reviewer: true });
  } catch {
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}

export async function GET() {
  const access = await getStudioAccess();
  return NextResponse.json({ ok: Boolean(access), reviewer: access?.reviewer ?? false, dev: isDevMode() });
}
