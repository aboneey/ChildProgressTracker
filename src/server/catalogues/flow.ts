import { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";

// Plumbing shared by the administrator list actions. It is not a server action file
// itself; the actions that import it are.

export const SERIALIZABLE = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
} as const;

export type WriteResult = { error: string } | { notice: string };

// The database refuses to delete a row that other rows still point to. This is the
// backstop for the screen's own check.
export const IN_USE_MESSAGE =
  "This is still used by other records, so it cannot be deleted. Deactivate it instead.";

export function formText(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export function formChecked(formData: FormData, key: string): boolean {
  return formData.get(key) === "on";
}

function messagePath(basePath: string, kind: "error" | "notice", message: string): string {
  return `${basePath}?${kind}=${encodeURIComponent(message)}`;
}

function isKnownError(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

// Runs one write and redirects back to the list with the outcome. redirect() works by
// throwing, so it is called outside the try block.
export async function finishWrite(
  base: string | (() => string),
  work: () => Promise<WriteResult>,
  duplicateMessage: string,
): Promise<never> {
  // A function is read after the write, for an action whose destination depends on the outcome.
  const pathNow = () => (typeof base === "string" ? base : base());
  let result: WriteResult;
  try {
    result = await work();
  } catch (error) {
    if (isKnownError(error, "P2002")) {
      redirect(messagePath(pathNow(), "error", duplicateMessage));
    }
    if (isKnownError(error, "P2003")) {
      redirect(messagePath(pathNow(), "error", IN_USE_MESSAGE));
    }
    if (isKnownError(error, "P2034")) {
      redirect(messagePath(pathNow(), "error", "Someone else changed this list at the same time. Try again."));
    }
    throw error;
  }
  if ("error" in result) {
    redirect(messagePath(pathNow(), "error", result.error));
  }
  redirect(messagePath(pathNow(), "notice", result.notice));
}
