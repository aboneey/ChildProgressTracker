import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/current-user";
import { ROLE_LABEL } from "@/server/auth/roles";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      name: user.name,
      email: user.email,
      role: ROLE_LABEL[user.role],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
