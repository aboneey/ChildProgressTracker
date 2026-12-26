import Link from "next/link";

export default function ChildNotFound() {
  return (
    <div className="stack">
      <Link className="back" href="/children">
        Children
      </Link>
      <h1>Child</h1>
      <div className="panel">
        <p>This child is not available.</p>
      </div>
    </div>
  );
}
