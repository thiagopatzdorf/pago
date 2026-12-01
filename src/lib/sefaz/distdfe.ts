import { gunzipSync } from "node:zlib";
import { XMLParser } from "fast-xml-parser";
import type { LoadedCertificate } from "./certificate";
import { soapRequest } from "./soap";

/**
 * NFeDistribuicaoDFe (Ambiente Nacional): devolve os documentos fiscais em que
 * o CNPJ do certificado aparece como destinatário. Regras importantes:
 * - Pergunte sempre a partir do último NSU recebido (distNSU/ultNSU).
 * - cStat 137 (nenhum documento) ou ultNSU == maxNSU: espere 1 hora antes de consultar de novo,
 *   senão a SEFAZ devolve 656 (consumo indevido) e bloqueia o CNPJ por 1 hora.
 */

export const UF_CODES: Record<string, string> = {
  RO: "11", AC: "12", AM: "13", RR: "14", PA: "15", AP: "16", TO: "17", MA: "21", PI: "22", CE: "23",
  RN: "24", PB: "25", PE: "26", AL: "27", SE: "28", BA: "29", MG: "31", ES: "32", RJ: "33", SP: "35",
  PR: "41", SC: "42", RS: "43", MS: "50", MT: "51", GO: "52", DF: "53",
};

export type Ambiente = "producao" | "homologacao";

const ENDPOINTS = {
  producao: {
    dist: "https://www1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx",
    evento: "https://www.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
  },
  homologacao: {
    dist: "https://hom1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx",
    evento: "https://hom1.nfe.fazenda.gov.br/NFeRecepcaoEvento4/NFeRecepcaoEvento4.asmx",
  },
} as const;

export const endpoints = (amb: Ambiente) => ENDPOINTS[amb];
export const tpAmb = (amb: Ambiente) => (amb === "producao" ? "1" : "2");
export const ambienteAtual = (): Ambiente => (process.env.SEFAZ_AMBIENTE === "homologacao" ? "homologacao" : "producao");

export type DistDoc = { nsu: string; schema: string; xml: string };
export type DistResult = {
  cStat: string;
  xMotivo: string;
  ultNSU: string;
  maxNSU: string;
  docs: DistDoc[];
};

export function buildDistRequest(p: { amb: Ambiente; uf: string; cnpj: string; ultNSU: string }): string {
  const cUF = UF_CODES[p.uf.toUpperCase()];
  if (!cUF) throw new Error(`UF inválida: ${p.uf}`);
  return (
    '<nfeDistDFeInteresse xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe"><nfeDadosMsg>' +
    '<distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01">' +
    `<tpAmb>${tpAmb(p.amb)}</tpAmb><cUFAutor>${cUF}</cUFAutor><CNPJ>${p.cnpj}</CNPJ>` +
    `<distNSU><ultNSU>${p.ultNSU.padStart(15, "0")}</ultNSU></distNSU>` +
    "</distDFeInt></nfeDadosMsg></nfeDistDFeInteresse>"
  );
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  removeNSPrefix: true,
  parseTagValue: false,
  isArray: (name) => name === "docZip",
});

export function parseDistResponse(soap: string): DistResult {
  const doc = parser.parse(soap);
  const ret = doc?.Envelope?.Body?.nfeDistDFeInteresseResponse?.nfeDistDFeInteresseResult?.retDistDFeInt;
  if (!ret) throw new Error("Resposta da SEFAZ sem retDistDFeInt");
  const docs: DistDoc[] = (ret.loteDistDFeInt?.docZip ?? []).map((z: Record<string, string>) => ({
    nsu: String(z["@NSU"]),
    schema: String(z["@schema"]),
    xml: gunzipSync(Buffer.from(String(z["#text"]), "base64")).toString("utf8"),
  }));
  return {
    cStat: String(ret.cStat),
    xMotivo: String(ret.xMotivo ?? ""),
    ultNSU: String(ret.ultNSU ?? ""),
    maxNSU: String(ret.maxNSU ?? ""),
    docs,
  };
}

export async function consultarDistDFe(p: {
  cert: LoadedCertificate;
  amb: Ambiente;
  uf: string;
  cnpj: string;
  ultNSU: string;
}): Promise<DistResult> {
  const xml = await soapRequest({
    url: endpoints(p.amb).dist,
    action: "http://www.portalfiscal.inf.br/nfe/wsdl/NFeDistribuicaoDFe/nfeDistDFeInteresse",
    body: buildDistRequest(p),
    cert: p.cert,
  });
  return parseDistResponse(xml);
}
