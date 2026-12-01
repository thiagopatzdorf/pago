import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Bibliotecas que usam APIs do Node (TLS com certificado, zlib, XML) ficam fora do bundle.
  serverExternalPackages: ["node-forge", "xml-crypto", "@xmldom/xmldom", "exceljs", "unpdf"],
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
