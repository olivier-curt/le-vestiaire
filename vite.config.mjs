// Configuration de Vite (serveur local + construction du site dans dist/).
import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";

// Version affichée en bas de l'app : date du build + commit.
// Netlify fournit COMMIT_REF et CONTEXT (production, deploy-preview, branch-deploy).
function infosVersion() {
  let commit = process.env.COMMIT_REF || "";
  if (!commit) {
    try {
      commit = execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] })
        .toString()
        .trim();
    } catch {
      commit = "";
    }
  }
  const contexte = process.env.CONTEXT || "local";
  const date = new Date().toISOString().slice(0, 10);
  return { texte: `${date} · ${commit ? commit.slice(0, 7) : "local"}`, test: contexte !== "production" };
}

// Version dans le pied de page et bandeau « Version de test » (tout sauf la production).
function versionEtBandeau() {
  return {
    name: "vestiaire-version",
    transformIndexHtml(html) {
      const v = infosVersion();
      if (!html.includes("@@VERSION@@")) throw new Error("Marqueur @@VERSION@@ introuvable dans index.html");
      html = html.replace("@@VERSION@@", () => v.texte + (v.test ? " · version de test" : ""));
      if (v.test) {
        if (!html.includes('<div class="wrap">'))
          throw new Error('Bloc <div class="wrap"> introuvable dans index.html');
        html = html.replace(
          '<div class="wrap">',
          () => '<div class="envtest" role="note">Version de test</div>\n<div class="wrap">',
        );
      }
      return html;
    },
  };
}

// Service worker (hors ligne) : sa VERSION est l'empreinte du site construit, donc chaque
// changement force les téléphones à récupérer la nouvelle version. Les fichiers JS et CSS
// produits par Vite sont ajoutés à la liste mise en cache dès l'installation.
function serviceWorker() {
  return {
    name: "vestiaire-sw",
    apply: "build",
    generateBundle(_options, bundle) {
      const fichiers = Object.keys(bundle).sort();
      const h = createHash("sha256");
      for (const nom of fichiers) {
        const f = bundle[nom];
        h.update(nom).update(f.type === "chunk" ? f.code : f.source);
      }
      const empreinte = h.digest("hex").slice(0, 10);
      const aPrecharger = fichiers.filter((n) => n !== "index.html");
      let sw = readFileSync(new URL("./src/sw.js", import.meta.url), "utf8");
      const avant = sw;
      sw = sw
        .replace(/const VERSION = "[^"]*";/, `const VERSION = "vestiaire-${empreinte}";`)
        .replace(
          /const FICHIERS_DU_BUILD = \[\];/,
          `const FICHIERS_DU_BUILD = ${JSON.stringify(aPrecharger)};`,
        );
      if (sw === avant || sw.includes("FICHIERS_DU_BUILD = [];"))
        throw new Error("src/sw.js : VERSION ou FICHIERS_DU_BUILD introuvable");
      this.emitFile({ type: "asset", fileName: "sw.js", source: sw });
      console.log(`Cache hors ligne : vestiaire-${empreinte} (${aPrecharger.length} fichiers du build)`);
    },
  };
}

export default defineConfig({
  base: "./", // chemins relatifs, comme avant (le manifeste utilise "./")
  plugins: [versionEtBandeau(), serviceWorker()],
  server: { host: true }, // accessible depuis le téléphone sur le même Wi-Fi
  preview: { host: true },
  test: { include: ["tests/unitaires/**/*.test.js"] }, // tests de la logique (npm test)
});
