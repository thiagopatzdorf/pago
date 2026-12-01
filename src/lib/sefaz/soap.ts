import https from "node:https";
import tls from "node:tls";
import type { LoadedCertificate } from "./certificate";
import { ICP_BRASIL_ROOTS } from "./icp-roots";

let caCache: string[] | null = null;

/** Raízes públicas do Node + raízes ICP-Brasil (os webservices da SEFAZ usam a cadeia ICP-Brasil). */
function caBundle(): string[] {
  if (caCache) return caCache;
  const icp = ICP_BRASIL_ROOTS.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
  const extra = process.env.SEFAZ_EXTRA_CA ? [process.env.SEFAZ_EXTRA_CA] : [];
  caCache = [...tls.rootCertificates, ...icp, ...extra];
  return caCache;
}

export async function soapRequest(opts: {
  url: string;
  action: string;
  body: string;
  cert: LoadedCertificate;
  timeoutMs?: number;
}): Promise<string> {
  const envelope =
    '<?xml version="1.0" encoding="utf-8"?>' +
    '<soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">' +
    `<soap12:Body>${opts.body}</soap12:Body></soap12:Envelope>`;

  return new Promise((resolve, reject) => {
    const req = https.request(
      opts.url,
      {
        method: "POST",
        key: opts.cert.keyPem,
        cert: opts.cert.certPem,
        ca: caBundle(),
        minVersion: "TLSv1.2",
        headers: {
          "Content-Type": `application/soap+xml; charset=utf-8; action="${opts.action}"`,
          "Content-Length": Buffer.byteLength(envelope),
        },
        timeout: opts.timeoutMs ?? 30_000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          if ((res.statusCode ?? 500) >= 400) reject(new Error(`SEFAZ HTTP ${res.statusCode}: ${text.slice(0, 300)}`));
          else resolve(text);
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("Tempo esgotado falando com a SEFAZ")));
    req.on("error", reject);
    req.write(envelope);
    req.end();
  });
}
