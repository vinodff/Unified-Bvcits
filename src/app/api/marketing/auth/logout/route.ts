import { NextResponse } from "next/server";
import { logout } from "@/backend/marketing/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  await logout();
  return NextResponse.json({ ok: true });
}