import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/current-user";
import { branchFilterOptions, listChildren, listFilters } from "@/server/children/query";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in required." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const url = new URL(request.url);
  const branches = await branchFilterOptions();
  const children = await listChildren(
    user,
    listFilters(
      {
        q: url.searchParams.get("q") ?? undefined,
        status: url.searchParams.get("status") ?? undefined,
        branch: url.searchParams.get("branch") ?? undefined,
      },
      branches.map((branch) => branch.id),
    ),
  );

  return NextResponse.json(
    {
      children: children.map((child) => ({
        id: child.id,
        code: child.code,
        name: child.name,
        status: child.status,
        branch: child.branch.name,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
