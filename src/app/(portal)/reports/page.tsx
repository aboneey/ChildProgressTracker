import type { Metadata } from "next";

export const metadata: Metadata = { title: "Reports" };

export default function ReportsPage() {
  return (
    <>
      <h1>Reports</h1>
      <div className="panel">
        <p>No monthly reports yet.</p>
      </div>
    </>
  );
}
