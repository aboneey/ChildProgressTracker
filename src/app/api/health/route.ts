import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const env = getEnv();
    await prisma.$queryRaw`SELECT 1`;
    const setting = await prisma.systemSetting.findUnique({
      where: { key: "timezone" },
    });

    return NextResponse.json(
      {
        status: "ok",
        database: "ok",
        timezone: setting?.value ?? env.APP_TIMEZONE,
        seeded: setting !== null,
      },
      { headers: noStore },
    );
  } catch {
    console.error("health check failed");
    return NextResponse.json(
      { status: "error", database: "unavailable" },
      { status: 503, headers: noStore },
    );
  }
}
