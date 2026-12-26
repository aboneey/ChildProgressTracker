import type { Metadata } from "next";

export const metadata: Metadata = { title: "Observations" };

export default function ObservationsPage() {
  return (
    <>
      <h1>Observations</h1>
      <div className="panel">
        <p>No observation week is open yet.</p>
      </div>
    </>
  );
}
