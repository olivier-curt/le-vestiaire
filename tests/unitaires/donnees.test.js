import { describe, it, expect } from "vitest";
import { joueursEnLignes, composEnLignes, clubsEnTexte, aliasClubs } from "../../src/donnees.js";
import { FORMS } from "../../src/jeux/compo-systemes.js";
import compos from "../../data/compos.json";

describe("conversion des données pour les jeux", () => {
  it("joueurs : clubs séparés par |, alias par des virgules", () => {
    const [ligne] = joueursEnLignes([
      {
        nom: "A",
        nationalite: "France",
        notoriete: 1,
        poste: "Milieu",
        clubs: ["X", "Y"],
        alias: ["a", "b"],
      },
    ]);
    expect(ligne).toEqual(["A", "France", 1, "Milieu", "X|Y", "a,b"]);
  });
  it("compos : libellé de compétition et XI « Nom=alias;… »", () => {
    const [ligne] = composEnLignes(
      [
        {
          equipe: "E",
          competition: "ldc",
          annee: 2005,
          adversaire: "F",
          score: "3-3",
          lieu: "L",
          niveau: 1,
          systeme: "4-4-2",
          maillot: { couleur: "#fff", texte: "#000" },
          titulaires: [
            { nom: "J1", alias: ["j"] },
            { nom: "J2", alias: [] },
          ],
        },
      ],
      { ldc: "Finale LDC" },
    );
    expect(ligne[1]).toBe("Finale LDC");
    expect(ligne[10]).toBe("J1=j;J2");
  });
  it("clubs : couleurs absentes laissées vides, alias regroupés", () => {
    const clubs = [
      { nom: "A", pays: "France", couleur1: null, couleur2: null, alias: [] },
      { nom: "B", pays: "Italie", couleur1: "#000000", couleur2: "#ffffff", alias: ["bb", "b2"] },
    ];
    expect(clubsEnTexte(clubs)).toBe("\nA;France;;\nB;Italie;#000000;#ffffff\n");
    expect(aliasClubs(clubs)).toEqual({ B: "bb,b2" });
  });
});

describe("systèmes de jeu de La Compo", () => {
  it("chaque système place 11 joueurs, gardien en premier", () => {
    for (const [nom, postes] of Object.entries(FORMS)) {
      expect(postes, nom).toHaveLength(11);
      expect(postes[0][2], nom).toBe("GB");
    }
  });
  it("toutes les compos de data/compos.json ont un système dessinable", () => {
    for (const c of compos) expect(FORMS, `${c.equipe} ${c.annee}`).toHaveProperty([c.systeme]);
  });
});
