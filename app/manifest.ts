import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nafahat Hamidiya · Cheikh Abdoul Hamid Sarr", short_name: "Nafahat", description: "Enseignements audio et vidéo de Cheikh Abdoul Hamid Sarr", id: "/", start_url: "/", scope: "/", display: "standalone", lang: "fr",
    background_color: "#090909", theme_color: "#090909", categories: ["education", "music"],
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
    shortcuts: [{ name: "Recherche", url: "/recherche" }, { name: "Favoris", url: "/favoris" }],
  };
}
