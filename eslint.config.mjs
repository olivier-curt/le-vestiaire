// Contrôle du code de l'app (npm run lint) : variables inconnues, code inutilisé, erreurs courantes.
import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["dist/", "scripts/"] },
  js.configs.recommended,
  {
    files: ["src/**/*.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: globals.browser },
    rules: {
      "no-unused-vars": ["error", { caughtErrors: "none" }],
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
  {
    files: ["*.mjs"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: globals.node },
  },
];
