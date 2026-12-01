import { describe, expect, it } from "vitest";
import { parseNfeXml } from "@/lib/nfe";
import { CHAVE, CNPJ_DEST, CNPJ_EMIT, nfeXml, resNfeXml } from "./fixtures/nfe";

describe("leitura de NF-e", () => {
  it("lê XML completo com duplicatas", () => {
    const n = parseNfeXml(nfeXml());
    expect(n.kind).toBe("completa");
    expect(n.accessKey).toBe(CHAVE);
    expect(n.number).toBe("12345");
    expect(n.issuedAt).toBe("2026-11-05");
    expect(n.total).toBe(1500);
    expect(n.emitter).toEqual({ cnpj: CNPJ_EMIT, name: "FORNECEDORA EXEMPLO" });
    expect(n.recipientCnpj).toBe(CNPJ_DEST);
    expect(n.duplicatas).toEqual([
      { number: "001", dueDate: "2026-12-07", amount: 750 },
      { number: "002", dueDate: "2027-01-06", amount: 750 },
    ]);
    expect(n.itemsSummary).toBe("PRODUTO A (+1)");
    expect(n.paymentKinds).toEqual(["boleto"]);
  });

  it("lê o resumo (resNFe) da SEFAZ", () => {
    const n = parseNfeXml(resNfeXml);
    expect(n.kind).toBe("resumo");
    expect(n.number).toBe("12345");
    expect(n.total).toBe(1500);
  });

  it("recusa XML que não é NF-e", () => {
    expect(() => parseNfeXml("<foo/>")).toThrow();
  });
});
