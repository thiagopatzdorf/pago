import forge from "node-forge";
import { onlyDigits } from "../format";

export type LoadedCertificate = {
  keyPem: string;
  certPem: string;
  /** Certificado em base64 (DER), para o KeyInfo da assinatura XML. */
  certBase64: string;
  subject: string;
  cnpj: string;
  notBefore: Date;
  notAfter: Date;
};

/**
 * Abre um .pfx/.p12 (certificado A1). Usa node-forge para aceitar PFX antigos
 * (RC2/3DES) que o OpenSSL 3 do Node recusa por padrão.
 */
export function loadPfx(pfx: Buffer, password: string): LoadedCertificate {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const asn1 = forge.asn1.fromDer(forge.util.createBuffer(pfx.toString("binary")));
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password);
  } catch {
    throw new Error("Não foi possível abrir o certificado. Confira o arquivo .pfx e a senha.");
  }

  const keyBag =
    p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag]?.[0] ??
    p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag]?.[0];
  if (!keyBag?.key) throw new Error("O certificado não contém chave privada.");

  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
  const privateKey = keyBag.key as forge.pki.rsa.PrivateKey;
  // O certificado do titular é o que corresponde à chave privada.
  const cert =
    certBags
      .map((b) => b.cert)
      .find((c) => c && (c.publicKey as forge.pki.rsa.PublicKey).n.equals(privateKey.n)) ?? certBags[0]?.cert;
  if (!cert) throw new Error("O arquivo não contém certificado.");

  const subject = cert.subject.attributes.map((a) => `${a.shortName ?? a.name}=${a.value}`).join(", ");
  const cn = String(cert.subject.getField("CN")?.value ?? "");
  // CN de e-CNPJ: "RAZAO SOCIAL:12345678000199". Fallback: extensão otherName 2.16.76.1.3.3.
  let cnpj = onlyDigits(cn.split(":").pop());
  if (cnpj.length !== 14) {
    const der = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
    const idx = der.indexOf(forge.asn1.oidToDer("2.16.76.1.3.3").getBytes());
    if (idx >= 0) cnpj = onlyDigits(der.slice(idx, idx + 40)).slice(0, 14);
  }

  const certDer = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
  return {
    keyPem: forge.pki.privateKeyToPem(privateKey),
    certPem: forge.pki.certificateToPem(cert),
    certBase64: forge.util.encode64(certDer),
    subject,
    cnpj,
    notBefore: cert.validity.notBefore,
    notAfter: cert.validity.notAfter,
  };
}
