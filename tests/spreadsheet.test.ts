import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { parseSpreadsheet, rowsFromMatrix } from "@/lib/spreadsheet";

const HEADER = ["EMPRESA", "FORNECEDOR", "ITEM", "NOTA FISCAL", "EMISSÃO", "VALOR", "VENCIMENTO", "SITUAÇÃO", "PRAZO"];

describe("planilha", () => {
  it("acha o cabeçalho abaixo do título e lê as linhas", () => {
    const r = rowsFromMatrix([
      ["CONTAS A PAGAR 2026"],
      HEADER,
      ["ALFA COMERCIO", "BETA INDUSTRIA", "PRODUTOS", "55501 - IMPOSTO", new Date("2026-11-16"), 500.25, new Date("2026-12-06"), "A VENCER", null],
      ["EPSILON COMERCIO", "FORNECEDORA EXEMPLO", "PRODUTOS", "12346 - BOLETO", "05/11/2026", "2.000,50", "07/12/2026", "PAGO", "30DD"],
      [],
      ["", "SEM EMPRESA", "", "", "", "10", "", "", ""],
    ]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ company: "ALFA COMERCIO", document: "55501", kind: "imposto", amount: 500.25, dueDate: "2026-12-06", paid: false });
    expect(r.rows[1]).toMatchObject({ kind: "boleto", amount: 2000.5, issuedAt: "2026-11-05", paid: true, terms: "30DD" });
    expect(r.errors).toHaveLength(1);
  });

  it("lê xlsx e csv", async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Planilha1");
    ws.addRow(["CONTAS A PAGAR"]);
    ws.addRow(HEADER);
    ws.addRow(["GAMA LOJA", "FORNECEDORA EXEMPLO", "PRODUTOS", "12347 - IMPOSTO", new Date("2026-11-05"), 300.1, new Date("2026-12-07"), "A VENCER", "30DD"]);
    const xlsx = Buffer.from(await wb.xlsx.writeBuffer());
    const a = await parseSpreadsheet(xlsx, "contas.xlsx");
    expect(a.rows[0]).toMatchObject({ company: "GAMA LOJA", amount: 300.1, dueDate: "2026-12-07" });

    const csv = `${HEADER.join(";")}\nDELTA LOJA;FORNECEDORA EXEMPLO;PRODUTOS;12348 - IMPOSTO;05/11/2026;"300,10";07/12/2026;A VENCER;30DD\n`;
    const b = await parseSpreadsheet(Buffer.from(csv), "contas.csv");
    expect(b.rows[0]).toMatchObject({ company: "DELTA LOJA", amount: 300.1 });
  });
});
