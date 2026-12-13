// Les trois jeux de bout en bout, comme un joueur sur son téléphone.
import { test, expect } from "@playwright/test";
import joueurs from "../../data/joueurs.json" with { type: "json" };
import compos from "../../data/compos.json" with { type: "json" };

// Toute erreur JavaScript pendant un test le fait échouer.
let erreurs = [];
test.beforeEach(async ({ page }) => {
  erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  await page.goto("/");
});
test.afterEach(async () => {
  expect(erreurs, "erreurs JavaScript dans la page").toEqual([]);
});

test("le menu affiche les trois jeux, la version et le bandeau de test", async ({ page }) => {
  await expect(page.locator("[data-go]")).toHaveCount(3);
  await expect(page.locator(".ver")).toContainText(/Version \d{4}-\d{2}-\d{2} · \w+ · version de test/);
  await expect(page.locator(".envtest")).toHaveText("Version de test");
});

test("Qui ? : trouver un joueur, finir la partie, record et historique sauvegardés", async ({ page }) => {
  await page.click('[data-go="parcours"]');
  await page.locator("#nClubs").fill("7"); // tous les clubs visibles
  await page.click("#start");
  const clubs = await page.locator("#career li span").allTextContents();
  const candidats = joueurs.filter((j) => j.clubs.join("|") === clubs.join("|"));
  expect(candidats.length).toBeGreaterThan(0);
  await page.fill("#guess", candidats[0].nom);
  await page.press("#guess", "Enter");
  await expect(page.locator("#rMsg")).toContainText("Trouvé");
  await page.click("#next");
  await page.click("#skip");
  await expect(page.locator("#rMsg")).toHaveText("Passé");
  await page.click("#quit");
  await expect(page.locator("#eLine")).toContainText("1 trouvé sur 2 joués");
  const score = parseInt(await page.locator("#eScore").textContent());
  expect(score).toBeGreaterThan(0);

  await page.reload();
  await expect(page.locator("#mRecP")).toHaveText(`Record ${score} pts`);
  await expect(page.locator("#hList .game")).toHaveCount(1);
  await page.click('[data-go="parcours"]');
  await expect(page.locator("#pSeen")).toContainText("2 joueurs déjà joués");
});

test("Où ? : trouver un club, passer, voir le bilan", async ({ page }) => {
  await page.click('[data-go="ou"]');
  await page.click("#oStart");
  const nom = await page.locator("#oName").textContent();
  const joueur = joueurs.find((j) => j.nom === nom);
  await page.fill("#oGuess", joueur.clubs[0]);
  await page.press("#oGuess", "Enter");
  await expect(page.locator("#oMsg")).toHaveClass(/ok/);
  await page.click("#oSkip");
  await page.click("#oQuit");
  await expect(page.locator("#oEnd")).toBeVisible();
  await expect(page.locator("#oELine")).toContainText("1 clubs trouvés");
  await page.click("#back");
  await expect(page.locator("#hList .game")).toHaveCount(1);
});

test("La Compo : trouver un titulaire, abandonner, voir le bilan", async ({ page }) => {
  await page.click('[data-go="compo"]');
  await page.click("#cStart");
  const equipe = await page.locator("#cTeam").textContent();
  const meta = await page.locator("#cMeta").textContent();
  const compo = compos.find(
    (c) => c.equipe === equipe && meta.startsWith(`Contre ${c.adversaire} · ${c.score}`),
  );
  expect(compo).toBeTruthy();
  await page.fill("#cGuess", compo.titulaires[5].nom);
  await page.press("#cGuess", "Enter");
  await expect(page.locator("#cMsg")).toHaveClass(/ok/);
  await page.click("#cGive");
  await expect(page.locator("#cEnd")).toBeVisible();
  await expect(page.locator("#cELine")).toContainText("1/11 trouvés");
});
