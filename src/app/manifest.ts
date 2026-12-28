import type { MetadataRoute } from "next";
import { SITE_NAME } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/fa",
    name: `${SITE_NAME} — Chess tournaments`,
    short_name: SITE_NAME,
    description: "Find chess tournaments, register online and follow platform news.",
    lang: "fa",
    dir: "rtl",
    start_url: "/fa",
    scope: "/",
    display: "standalone",
    background_color: "#f5f7f5",
    theme_color: "#0f6b4f",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
