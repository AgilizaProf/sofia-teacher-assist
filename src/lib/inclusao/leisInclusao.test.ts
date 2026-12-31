import { describe, expect, it } from "vitest";
import {
  fraseLegalCurtaInclusao,
  fraseLegalInclusao,
  leisCurtoInclusao,
  leisInclusao,
} from "./leisInclusao";

describe("leis da Inclusão por diagnóstico", () => {
  it("TEA cita a LBI e a Lei 12.764, não a 14.254", () => {
    const l = leisInclusao({ cid: "F84.0", diag: "TEA" });
    expect(l).toEqual(["LBI (Lei 13.146/2015)", "Lei 12.764/2012 (TEA)"]);
    expect(leisCurtoInclusao({ cid: "F84.0" })).toBe("LBI · Lei 12.764/2012");
  });
  it("TDAH cita a Lei 14.254", () => {
    expect(leisInclusao({ cid: "F90.0" }).join()).toContain("14.254/2021");
  });
  it("sem diagnóstico, só a LBI", () => {
    expect(leisInclusao(null)).toEqual(["LBI (Lei 13.146/2015)"]);
    expect(fraseLegalInclusao(null)).toContain("LBI (Lei 13.146/2015) e na BNCC");
  });
  it("rodapé curto da ficha chama de LBI só a Lei 13.146/2015", () => {
    expect(fraseLegalCurtaInclusao({ cid: "CID F84.0", diag: "TEA" })).toBe(
      "PEI com base na LBI (Lei 13.146/2015), na Lei 12.764/2012 e na BNCC.",
    );
    expect(fraseLegalCurtaInclusao({ cid: "CID F90.0", diag: "TDAH" })).toBe(
      "PEI com base na LBI (Lei 13.146/2015), na Lei 14.254/2021 e na BNCC.",
    );
    expect(fraseLegalCurtaInclusao({ cid: "CID F84.0, F90.0" })).toBe(
      "PEI com base na LBI (Lei 13.146/2015), na Lei 12.764/2012, na Lei 14.254/2021 e na BNCC.",
    );
    expect(fraseLegalCurtaInclusao(null)).toBe("PEI com base na LBI (Lei 13.146/2015) e na BNCC.");
  });
});
