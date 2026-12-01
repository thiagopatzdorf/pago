export const CNPJ_DEST = "11222333000181";
export const CNPJ_EMIT = "11444777000161";
export const CHAVE = "35261111444777000161550010000123451000123450";

export const nfeXml = (opts: { dest?: string; dups?: [string, string, string][]; chave?: string } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe><infNFe Id="NFe${opts.chave ?? CHAVE}" versao="4.00">
    <ide><cUF>35</cUF><nNF>12345</nNF><serie>1</serie><dhEmi>2026-11-05T10:00:00-03:00</dhEmi></ide>
    <emit><CNPJ>${CNPJ_EMIT}</CNPJ><xNome>FORNECEDORA EXEMPLO LTDA</xNome><xFant>FORNECEDORA EXEMPLO</xFant></emit>
    <dest><CNPJ>${opts.dest ?? CNPJ_DEST}</CNPJ><xNome>ALFA COMERCIO</xNome></dest>
    <det nItem="1"><prod><xProd>PRODUTO A</xProd></prod></det>
    <det nItem="2"><prod><xProd>PRODUTO B</xProd></prod></det>
    <total><ICMSTot><vNF>1500.00</vNF></ICMSTot></total>
    <cobr>${(opts.dups ?? [["001", "2026-12-07", "750.00"], ["002", "2027-01-06", "750.00"]])
      .map(([n, d, v]) => `<dup><nDup>${n}</nDup><dVenc>${d}</dVenc><vDup>${v}</vDup></dup>`)
      .join("")}</cobr>
    <pag><detPag><tPag>15</tPag><vPag>1500.00</vPag></detPag></pag>
  </infNFe></NFe>
</nfeProc>`;

export const resNfeXml = `<resNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01">
  <chNFe>${CHAVE}</chNFe><CNPJ>${CNPJ_EMIT}</CNPJ><xNome>FORNECEDORA EXEMPLO LTDA</xNome><IE>123</IE>
  <dhEmi>2026-11-05T10:00:00-03:00</dhEmi><tpNF>1</tpNF><vNF>1500.00</vNF><digVal>abc</digVal>
  <dhRecbto>2026-11-05T10:01:00-03:00</dhRecbto><nProt>1</nProt><cSitNFe>1</cSitNFe>
</resNFe>`;
