import type { Metadata } from "next";

export const metadata: Metadata = { title: "Not allowed" };

export default function ForbiddenPage() {
  return (
    <>
      <h1>Not allowed</h1>
      <div className="panel">
        <p>Your account cannot open this page.</p>
      </div>
    </>
  );
}
