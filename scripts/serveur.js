#!/usr/bin/env node
// Lance Le Vestiaire en local : construit le site, le sert, et le reconstruit
// dès qu'un fichier de src/ ou data/ change (il suffit de recharger la page).
// Aussi accessible depuis un téléphone sur le même Wi-Fi (adresse affichée au démarrage).
// Usage : npm run dev   (ou : node scripts/serveur.js [port])
"use strict";
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const RACINE = path.join(__dirname, "..");
const DIST = path.join(RACINE, "dist");
const PORT = +process.argv[2] || +process.env.PORT || 8080;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
};

function construire() {
  try {
    execFileSync(process.execPath, [path.join(__dirname, "verifier.js")], { stdio: "inherit" });
    execFileSync(process.execPath, [path.join(__dirname, "build.js")], { stdio: "inherit" });
    return true;
  } catch {
    console.error("⚠️  Build en échec : corrige l'erreur ci-dessus, le site sera reconstruit automatiquement.");
    return false;
  }
}

let minuterie = null;
function surveiller(dossier) {
  fs.watch(dossier, { recursive: true }, () => {
    clearTimeout(minuterie);
    minuterie = setTimeout(() => { console.log("\nChangement détecté, reconstruction…"); construire(); }, 200);
  });
}

const serveur = http.createServer((req, res) => {
  const chemin = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let fichier = path.normalize(path.join(DIST, chemin));
  if (!fichier.startsWith(DIST)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(fichier) && fs.statSync(fichier).isDirectory()) fichier = path.join(fichier, "index.html");
  fs.readFile(fichier, (err, contenu) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Introuvable"); return; }
    // Pas de cache en local : chaque rechargement montre la dernière version.
    res.writeHead(200, { "Content-Type": TYPES[path.extname(fichier)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(contenu);
  });
});

construire();
surveiller(path.join(RACINE, "src"));
surveiller(path.join(RACINE, "data"));
serveur.listen(PORT, "0.0.0.0", () => {
  const ips = Object.values(os.networkInterfaces()).flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address);
  console.log(`\nLe Vestiaire tourne en local :`);
  console.log(`  sur cet ordi :        http://localhost:${PORT}`);
  for (const ip of ips) console.log(`  depuis un téléphone : http://${ip}:${PORT}  (même Wi-Fi)`);
  console.log(`\nModifie src/ ou data/, puis recharge la page. Ctrl+C pour arrêter.\n`);
});
