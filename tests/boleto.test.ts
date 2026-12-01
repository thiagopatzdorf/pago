import { describe, expect, it } from "vitest";
import { dueDateFromFactor, findBoletosInText, parseBoleto } from "@/lib/boleto";

describe("boleto bancário", () => {
  it("lê linha digitável de exemplo do Banco do Brasil", () => {
    const b = parseBoleto("00190.50095 40144.816069 06809.350314 3 37370000000100", new Date("2008-01-01"));
    expect(b?.valid).toBe(true);
    expect(b?.type).toBe("bancario");
    expect(b?.bankCode).toBe("001");
    expect(b?.amount).toBe(1);
    expect(b?.dueDate).toBe("2007-12-31");
    expect(b?.barcode).toHaveLength(44);
  });

  it("converte código de barras para linha digitável e volta", () => {
    const fromLine = parseBoleto("00190500954014481606906809350314337370000000100", new Date("2008-01-01"))!;
    const fromBarcode = parseBoleto(fromLine.barcode, new Date("2008-01-01"))!;
    expect(fromBarcode.digitableLine).toBe(fromLine.digitableLine);
    expect(fromBarcode.valid).toBe(true);
  });

  it("recusa dígito verificador errado", () => {
    expect(parseBoleto("00190500954014481606906809350314437370000000100")?.valid).toBe(false);
  });

  it("aplica o novo ciclo do fator de vencimento (após 22/02/2025)", () => {
    expect(dueDateFromFactor(1000, new Date("2025-03-01"))).toBe("2025-02-22");
    expect(dueDateFromFactor(9999, new Date("2025-02-01"))).toBe("2025-02-21");
    expect(dueDateFromFactor(1652, new Date("2026-12-01"))).toBe("2026-12-06");
  });
});

describe("arrecadação", () => {
  it("lê linha de 48 dígitos e valida os blocos", () => {
    // Monta um código válido a partir de um código de barras e confere a ida e volta.
    const barcode44 = "8" + "3" + "6" + "0" + "00000012345" + "0000" + "1234567890123456789012345";
    const first = parseBoleto(barcode44)!;
    // recalcula o DV geral para o código ficar válido
    const body = barcode44.slice(0, 3) + barcode44.slice(4);
    let dvOk = first;
    for (let dv = 0; dv <= 9; dv++) {
      const cand = parseBoleto(barcode44.slice(0, 3) + dv + barcode44.slice(4))!;
      if (cand.valid) { dvOk = cand; break; }
    }
    expect(body).toHaveLength(43);
    expect(dvOk.valid).toBe(true);
    expect(dvOk.amount).toBe(123.45);
    const back = parseBoleto(dvOk.digitableLine)!;
    expect(back.barcode).toBe(dvOk.barcode);
    expect(back.valid).toBe(true);
  });
});

describe("busca em texto", () => {
  it("acha a linha digitável no meio do texto de um PDF", () => {
    const text = "Pagável em qualquer banco\n00190.50095 40144.816069 06809.350314 3 37370000000100\nSacado: Fulano";
    const found = findBoletosInText(text, new Date("2008-01-01"));
    expect(found).toHaveLength(1);
    expect(found[0].amount).toBe(1);
  });
});
