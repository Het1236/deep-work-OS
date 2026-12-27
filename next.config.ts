import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A stray package-lock.json in the user's home folder made Turbopack treat C:\Users\hetpa as the
  // workspace root (tailwindcss resolve errors, dev crashes). Pin the root to this project.
  turbopack: { root: __dirname },
  // These pages became one. Old links, bookmarks and Telegram messages still arrive.
  async redirects() {
    return [
      { source: "/planner", destination: "/plan", permanent: false },
      { source: "/calendar", destination: "/plan?view=month", permanent: false },
      { source: "/gtd", destination: "/plan?view=lists", permanent: false },
      { source: "/life", destination: "/progress", permanent: false },
      { source: "/scoreboard", destination: "/progress", permanent: false },
      { source: "/evolution", destination: "/progress", permanent: false },
      { source: "/gtd/review", destination: "/plan/review", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
