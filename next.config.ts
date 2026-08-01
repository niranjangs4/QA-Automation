import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    progress_design: process.env.progress_design || process.env.PROGRESS_DESIGN || process.env.NEXT_PUBLIC_PROGRESS_DESIGN || "center",
    NEXT_PUBLIC_PROGRESS_Diagrams: process.env.NEXT_PUBLIC_PROGRESS_Diagrams || process.env.NEXT_PUBLIC_PROGRESS_DIAGRAMS || "false",
  },
};

export default nextConfig;
