import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trolas Awards",
    short_name: "Trolas Awards",
    description: "Votación para la ceremonia Trolas Awards",
    start_url: "/",
    display: "standalone",
    background_color: "#7a0e2e",
    theme_color: "#D7193F",
    icons: [
      {
        src: "/icons/android-chrome-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/android-chrome-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
