import type { ReactNode } from "react";
import { DesignNote } from "@/design/DesignSwitch";
import { metaOf } from "../meta";
import { ClearSaved } from "./ClearSaved";
import "../reading.css";

export const metadata = metaOf("/privacy/", "Privacy policy · GradientLab", "GradientLab generates CSS, PNG and SVG entirely in your browser. No uploads, no accounts, no database and no tracking.");

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="read">
      <div className="read-light dawn">
        <h1>Privacy policy</h1>
        <p>GradientLab has no backend: it cannot see, store or share what you make.</p>
      </div>
      <div className="read-plate prose">
        <Part title="What happens to your designs">
          <p>GradientLab never receives your designs. Every gradient, shadow, glass panel and shape is computed by code running inside your own browser tab. We have no servers that process designs, no database and no user accounts.</p>
          <p>The code you copy and the PNG and SVG files you export are generated locally and handed to you through your browser&apos;s clipboard and download features.</p>
        </Part>
        <Part title="Pictures and files you open">
          <p>A picture that you drop, paste or choose is read on your device to find its colours. It is not uploaded and not stored: only the gradient that came out of it stays, as part of your design.</p>
          <p>CSS that you paste into the Paste CSS dialog is read by a parser that runs on your device. It is not sent anywhere.</p>
        </Part>
        <Part title="What this browser keeps">
          <p>Your language, your theme and the code format you chose, the design you are working on, and the designs you save under a name, so that you find them again. All of it stays on this device. Other people who use this browser profile can see it. A copy of this site is kept as well, so that it opens without a connection.</p>
          <p>GradientLab does not use tracking or advertising cookies.</p>
          <DesignNote />
          <ClearSaved />
        </Part>
        <Part title="Share links">
          <p>A share link holds the design itself, behind the # sign. Browsers keep that part to themselves and do not send it to the server, so not even the host of this site learns what is in it. Anyone you give the link to can see and edit a copy of the design.</p>
          <p>Links made in the classic design have “?d=” in them. They open here too, but the host may see that part in its access log when somebody opens one.</p>
        </Part>
        <Part title="Clipboard access">
          <p>Copy buttons write to your clipboard only when you press them. GradientLab never reads your clipboard on its own: it only gets what you paste.</p>
        </Part>
        <Part title="What the server sees">
          <p>The site consists of static files. To keep the service secure and reliable, the hosting provider may log your IP address, browser type and the time of your request.</p>
          <p>No third-party analytics, advertising or tracking scripts are loaded by the application. Fonts are bundled with the site and served from the same host.</p>
        </Part>
        <Part title="Working offline">
          <p>Once the lab has loaded you can disconnect from the internet and keep working. This is a simple way to verify that nothing is sent anywhere.</p>
        </Part>
        <Part title="Changes to this policy">
          <p>If this policy changes, the updated version will be published on this page with a new revision date.</p>
          <p>Last updated 23 December 2026</p>
        </Part>
      </div>
    </div>
  );
}
