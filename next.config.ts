import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_PROGRESS_Diagrams: process.env.NEXT_PUBLIC_PROGRESS_Diagrams || process.env.NEXT_PUBLIC_PROGRESS_DIAGRAMS || "false",
  },
};

export default nextConfig;
