import { SignedXml } from "xml-crypto";
import { XMLParser } from "fast-xml-parser";
import type { LoadedCertificate } from "./certificate";
import { soapRequest } from "./soap";
import { endpoints, tpAmb, type Ambiente } from "./distdfe";

/**
 * Manifestação do destinatário, evento 210210 "Ciência da Operação".
 * Depois dela a SEFAZ passa a entregar o XML completo (procNFe) pelo DistDFe,
 * com as duplicatas (vencimentos) que viram contas a pagar.
 */

function dhEvento(now = new Date()): string {
  // Horário de Brasília (UTC-3, sem horário de verão desde 2019).
  const local = new Date(now.getTime() - 3 * 3600_000);
  return local.toISOString().slice(0, 19) + "-03:00";
}

export function buildCienciaEvento(p: { amb: Ambiente; cnpj: string; chave: string; now?: Date }): string {
  const id = `ID210210${p.chave}01`;
  return (
    '<evento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00">' +
    `<infEvento Id="${id}">` +
    `<cOrgao>91</cOrgao><tpAmb>${tpAmb(p.amb)}</tpAmb><CNPJ>${p.cnpj}</CNPJ><chNFe>${p.chave}</chNFe>` +
    `<dhEvento>${dhEvento(p.now)}</dhEvento><tpEvento>210210</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento>` +
    '<detEvento versao="1.00"><descEvento>Ciencia da Operacao</descEvento></detEvento>' +
    "</infEvento></evento>"
  );
}

export function signEvento(xml: string, cert: LoadedCertificate): string {
  const sig = new SignedXml({
    privateKey: cert.keyPem,
    publicCert: cert.certPem,
    signatureAlgorithm: "http://www.w3.org/2000/09/xmldsig#rsa-sha1",
    canonicalizationAlgorithm: "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
  });
  sig.addReference({
    xpath: "//*[local-name(.)='infEvento']",
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
    ],
    digestAlgorithm: "http://www.w3.org/2000/09/xmldsig#sha1",
  });
  sig.computeSignature(xml, { location: { reference: "//*[local-name(.)='infEvento']", action: "after" } });
  return sig.getSignedXml();
}

const parser = new XMLParser({ removeNSPrefix: true, parseTagValue: false, isArray: (n) => n === "retEvento" });

export async function manifestarCiencia(p: {
  cert: LoadedCertificate;
  amb: Ambiente;
  cnpj: string;
  chave: string;
}): Promise<{ ok: boolean; cStat: string; xMotivo: string }> {
  const evento = signEvento(buildCienciaEvento(p), p.cert);
  const body =
    '<nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4">' +
    `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>${Date.now()}</idLote>` +
    evento +
    "</envEvento></nfeDadosMsg>";
  const res = await soapRequest({
    url: endpoints(p.amb).evento,
    action: "http://www.portalfiscal.inf.br/nfe/wsdl/NFeRecepcaoEvento4/nfeRecepcaoEvento",
    body,
    cert: p.cert,
  });
  const doc = parser.parse(res);
  const inf = doc?.Envelope?.Body?.nfeResultMsg?.retEnvEvento?.retEvento?.[0]?.infEvento;
  const cStat = String(inf?.cStat ?? doc?.Envelope?.Body?.nfeResultMsg?.retEnvEvento?.cStat ?? "");
  const xMotivo = String(inf?.xMotivo ?? "");
  // 135: evento registrado; 573: duplicidade (já manifestado antes).
  return { ok: cStat === "135" || cStat === "136" || cStat === "573", cStat, xMotivo };
}
