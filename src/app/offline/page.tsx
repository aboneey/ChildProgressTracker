import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="offline">
      <div className="offline-card">
        <h1>Connection required</h1>
        <p>
          This portal saves observations on the center server. Reconnect, then
          open the home screen again.
        </p>
        {/* Full page load: the offline screen must not depend on the client router. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/">Try again</a>
      </div>
    </div>
  );
}
