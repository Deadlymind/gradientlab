import { appManifest } from "@/kit/manifest";

export const dynamic = "force-static";

export default function manifest() {
  return appManifest("gradientlab", {
    description: "Build gradients, meshes, shadows and glass panels by hand and copy the CSS. Nothing leaves your device.",
    themeColor: "#1b1430",
    backgroundColor: "#1b1430",
    shortcuts: [
      { name: "Gradient", url: "/lab/?tool=gradient" },
      { name: "Mesh", url: "/lab/?tool=mesh" },
      { name: "Box shadow", url: "/lab/?tool=shadow" },
    ],
  });
}
