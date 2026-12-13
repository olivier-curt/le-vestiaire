import { describe, it, expect, vi } from "vitest";
import { norm, lev, shuffle, fmt } from "../../src/commun/texte.js";

describe("norm : met une saisie à plat", () => {
  it("enlève accents, majuscules, ponctuation et espaces en trop", () => {
    expect(norm("  Kylian MBAPPÉ ")).toBe("kylian mbappe");
    expect(norm("N'Golo Kanté")).toBe("n golo kante");
    expect(norm("Saint-Étienne")).toBe("saint etienne");
  });
});

describe("lev : nombre de fautes entre deux mots", () => {
  it("compte ajouts, suppressions et remplacements", () => {
    expect(lev("zidane", "zidane")).toBe(0);
    expect(lev("zidan", "zidane")).toBe(1);
    expect(lev("zudane", "zidane")).toBe(1);
    expect(lev("", "abc")).toBe(3);
    expect(lev("abc", "")).toBe(3);
  });
});

describe("shuffle", () => {
  it("mélange sans perdre ni dupliquer, et sans toucher l'original", () => {
    const liste = [1, 2, 3, 4, 5, 6, 7, 8];
    const melange = shuffle(liste);
    expect([...melange].sort()).toEqual(liste);
    expect(liste).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it("utilise le hasard", () => {
    const hasard = vi.spyOn(Math, "random").mockReturnValue(0);
    expect(shuffle([1, 2, 3])).toEqual([2, 3, 1]);
    hasard.mockRestore();
  });
});

describe("fmt : durée en minutes:secondes", () => {
  it("formate et arrondit", () => {
    expect(fmt(0)).toBe("0:00");
    expect(fmt(65)).toBe("1:05");
    expect(fmt(479.6)).toBe("8:00");
    expect(fmt(-3)).toBe("0:00");
    expect(fmt(undefined)).toBe("0:00");
  });
});
