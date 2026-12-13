import { describe, it, expect } from "vitest";
import { PLAYERS, isMatch } from "../../src/commun/joueurs.js";
import donneesJoueurs from "../../data/joueurs.json";

const joueur = (nom) => PLAYERS.find((p) => p.name === nom);

describe("PLAYERS", () => {
  it("reprend tous les joueurs de data/joueurs.json", () => {
    expect(PLAYERS).toHaveLength(donneesJoueurs.length);
    const z = joueur("Zinedine Zidane");
    expect(z.clubs.slice(0, 3)).toEqual(["Cannes", "Bordeaux", "Juventus"]);
    expect(z.alias).toContain("zizou");
  });
});

describe("isMatch : le nom tapé correspond-il au joueur ?", () => {
  const zidane = joueur("Zinedine Zidane");
  const mbappe = joueur("Kylian Mbappé");
  const henry = joueur("Thierry Henry");

  it("accepte le nom complet, le nom de famille et les alias", () => {
    expect(isMatch("Zinedine Zidane", zidane)).toBe(true);
    expect(isMatch("zidane", zidane)).toBe(true);
    expect(isMatch("Zizou", zidane)).toBe(true);
    expect(isMatch("mbappe", mbappe)).toBe(true);
  });
  it("tolère les accents et une faute", () => {
    expect(isMatch("MBAPPÉ", mbappe)).toBe(true);
    expect(isMatch("zidanne", zidane)).toBe(true);
    expect(isMatch("thiery henry", henry)).toBe(true);
  });
  it("refuse les mots trop courts avec faute, les vides et les autres joueurs", () => {
    expect(isMatch("hnery", henry)).toBe(false); // 2 fautes sur 5 lettres
    expect(isMatch("", zidane)).toBe(false);
    expect(isMatch("  -- ", zidane)).toBe(false);
    expect(isMatch("henry", zidane)).toBe(false);
  });
  it("ne prend pas le prénom seul", () => {
    expect(isMatch("thierry", henry)).toBe(false);
  });
});
