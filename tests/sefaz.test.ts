import { describe, expect, it } from "vitest";
import { gzipSync } from "node:zlib";
import forge from "node-forge";
import { SignedXml } from "xml-crypto";
import { buildDistRequest, parseDistResponse } from "@/lib/sefaz/distdfe";
import { buildCienciaEvento, signEvento } from "@/lib/sefaz/manifestacao";
import { loadPfx } from "@/lib/sefaz/certificate";
import { CHAVE, resNfeXml } from "./fixtures/nfe";

function makePfx(password: string, cn = "EMPRESA TESTE LTDA:11222333000181") {
  const keys = forge.pki.rsa.generateKeyPair(1024);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 86400_000);
  cert.validity.notAfter = new Date(Date.now() + 365 * 86400_000);
  const attrs = [{ name: "commonName", value: cn }, { name: "countryName", value: "BR" }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password, { algorithm: "3des" });
  return Buffer.from(forge.asn1.toDer(p12).getBytes(), "binary");
}

describe("certificado A1", () => {
  it("abre o pfx e extrai o CNPJ do CN", () => {
    const c = loadPfx(makePfx("1234"), "1234");
    expect(c.cnpj).toBe("11222333000181");
    expect(c.keyPem).toContain("PRIVATE KEY");
    expect(c.notAfter > new Date()).toBe(true);
  });

  it("senha errada dá erro claro", () => {
    expect(() => loadPfx(makePfx("1234"), "errada")).toThrow(/senha/);
  });
});

describe("NFeDistribuicaoDFe", () => {
  it("monta o pedido por NSU", () => {
    const xml = buildDistRequest({ amb: "producao", uf: "SP", cnpj: "11222333000181", ultNSU: "42" });
    expect(xml).toContain("<tpAmb>1</tpAmb><cUFAutor>35</cUFAutor><CNPJ>11222333000181</CNPJ>");
    expect(xml).toContain("<ultNSU>000000000000042</ultNSU>");
  });

  it("lê a resposta e descompacta os documentos", () => {
    const zip = gzipSync(Buffer.from(resNfeXml)).toString("base64");
    const soap = `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body>
      <nfeDistDFeInteresseResponse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDistDFeInteresseResult>
      <retDistDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>1</tpAmb><cStat>138</cStat><xMotivo>Documento localizado</xMotivo>
      <ultNSU>000000000000005</ultNSU><maxNSU>000000000000009</maxNSU>
      <loteDistDFeInt><docZip NSU="000000000000005" schema="resNFe_v1.01.xsd">${zip}</docZip></loteDistDFeInt>
      </retDistDFeInt></nfeDistDFeInteresseResult></nfeDistDFeInteresseResponse></soap:Body></soap:Envelope>`;
    const r = parseDistResponse(soap);
    expect(r.cStat).toBe("138");
    expect(r.ultNSU).toBe("000000000000005");
    expect(r.maxNSU).toBe("000000000000009");
    expect(r.docs).toHaveLength(1);
    expect(r.docs[0].schema).toMatch(/^resNFe/);
    expect(r.docs[0].xml).toContain(CHAVE);
  });
});

describe("manifestação (ciência da operação)", () => {
  it("assina o evento e a assinatura confere", () => {
    const cert = loadPfx(makePfx("1"), "1");
    const xml = buildCienciaEvento({ amb: "producao", cnpj: cert.cnpj, chave: CHAVE, now: new Date("2026-12-01T15:00:00Z") });
    expect(xml).toContain(`Id="ID210210${CHAVE}01"`);
    expect(xml).toContain("<dhEvento>2026-12-01T12:00:00-03:00</dhEvento>");
    const signed = signEvento(xml, cert);
    expect(signed).toContain("<X509Certificate>");
    const verifier = new SignedXml({ publicCert: cert.certPem });
    const sigNode = signed.match(/<Signature[\s\S]*<\/Signature>/)![0];
    verifier.loadSignature(sigNode);
    expect(verifier.checkSignature(signed)).toBe(true);
  });
});
