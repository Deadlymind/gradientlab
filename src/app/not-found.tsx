import Link from "next/link";
import "./reading.css";

export const metadata = {
  title: { absolute: "Page not found · GradientLab" },
  robots: { index: false },
};

export default function NotFound() {
  return (
    <div className="lost dawn">
      <h1>No light on this page</h1>
      <p>The link may be broken, or the page may have moved.</p>
      <div className="lost-ways">
        <Link className="btn" href="/lab/">
          Open the lab
        </Link>
        <Link className="btn-quiet" href="/">
          Home
        </Link>
      </div>
    </div>
  );
}
