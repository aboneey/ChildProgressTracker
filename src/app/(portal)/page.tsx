import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/guards";

export default async function DashboardPage() {
  const user = await requireUser();

  // The specialist's home is the Children Directory (UI spec U9).
  if (user.role === "SPECIALIST") {
    redirect("/children");
  }

  if (user.role === "ADMIN") {
    return (
      <>
        <h1>Dashboard</h1>
        <p className="lede">Manage who can sign in to the center portal.</p>
        <ul className="menu">
          <li>
            <Link href="/children">
              <strong>Children</strong>
              <span>Enroll a child and assign a therapist and specialist</span>
            </Link>
          </li>
          <li>
            <Link href="/admin/branches">
              <strong>Branches</strong>
              <span>Add, rename, and deactivate center locations</span>
            </Link>
          </li>
          <li>
            <Link href="/admin/diagnoses">
              <strong>Diagnoses</strong>
              <span>Add, edit, and deactivate medical diagnoses</span>
            </Link>
          </li>
          <li>
            <Link href="/admin/therapies">
              <strong>Therapies</strong>
              <span>Add, edit, and deactivate therapies and programmes</span>
            </Link>
          </li>

          <li>
            <Link href="/admin/users">
              <strong>Users</strong>
              <span>Create users, change roles, and deactivate access</span>
            </Link>
          </li>
          <li>
            <Link href="/account/password">
              <strong>Change my password</strong>
              <span>Choose a new password for your own account</span>
            </Link>
          </li>
        </ul>
      </>
    );
  }


  return (
    <>
      <h1>Dashboard</h1>
      <p className="lede">
        Record weekly observations for the children assigned to you.
      </p>
      <ul className="menu">
        <li>
          <Link href="/children">
            <strong>Children</strong>
            <span>Profiles and who is assigned to each child</span>
          </Link>
        </li>
        <li>
          <Link href="/observations">
            <strong>Observations</strong>
            <span>Weekly ratings and notes</span>
          </Link>
        </li>
        <li>
          <Link href="/account/password">
            <strong>Change my password</strong>
            <span>Choose a new password for your own account</span>
          </Link>
        </li>
      </ul>
    </>
  );
}
