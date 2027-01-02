import { refuseWrongEnv } from "./lib/envGuard.mjs";

refuseWrongEnv(); // a preview that could reach real customers or real money is never built

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_PPG_PREVIEW: process.env.VERCEL_ENV === "preview" ? "1" : "" },
  // One page per job. Old pages point to where that job lives now.
  async redirects() {
    return [
      { source: "/service-dog-kit", destination: "/service-dog", permanent: true },
      { source: "/service-dog-kit/:path*", destination: "/service-dog", permanent: true },
      { source: "/service-dog/dot-form", destination: "/service-dog", permanent: true },
      { source: "/signup", destination: "/passport/create", permanent: false },
      { source: "/pricing", destination: "/#pricing", permanent: false },
    ];
  },
};

export default nextConfig;
