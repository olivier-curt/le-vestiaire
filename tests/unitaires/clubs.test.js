import { describe, it, expect } from "vitest";
import { CLUBS, cn, clubExact, clubFuzzy } from "../../src/commun/clubs.js";
import donneesClubs from "../../data/clubs.json";

const trouve = (saisie, club) => clubExact(cn(saisie), club) || clubFuzzy(cn(saisie), club);

describe("CLUBS", () => {
  it("reprend tous les clubs avec pays et couleurs", () => {
    expect(Object.keys(CLUBS)).toHaveLength(donneesClubs.length);
    expect(CLUBS["Bayern Munich"]).toEqual({ country: "Allemagne", c1: "#d4202a", c2: "#ffffff" });
    expect(CLUBS["Paris 13 Atletico"].c1).toBeNull();
  });
});

describe("reconnaissance d'un club tapé", () => {
  it("ignore les mots courants (FC, AC, de…)", () => {
    expect(cn("AC Milan")).toBe("milan");
    expect(cn("Paris FC")).toBe("paris");
  });
  it("accepte le nom, les alias et une faute", () => {
    expect(trouve("Manchester United", "Manchester United")).toBe(true);
    expect(trouve("man utd", "Manchester United")).toBe(true);
    expect(trouve("bayern munchen", "Bayern Munich")).toBe(true);
    expect(trouve("real madird", "Real Madrid")).toBe(true);
  });
  it("refuse un autre club", () => {
    expect(trouve("real", "Bayern Munich")).toBe(false);
    expect(trouve("barcelone", "Real Madrid")).toBe(false);
  });
});
