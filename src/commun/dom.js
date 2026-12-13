// Petits outils pour la page.
export const $ = (id) => document.getElementById(id);
export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Bouton en deux temps : un 1er appui demande confirmation, le 2e agit.
export function twoStep(btn, label, fn) {
  btn.onclick = () => {
    if (btn.dataset.arm) {
      delete btn.dataset.arm;
      btn.textContent = label;
      fn();
    } else {
      btn.dataset.arm = "1";
      btn.textContent = "Confirmer : tout remettre à zéro";
      setTimeout(() => {
        if (btn.dataset.arm) {
          delete btn.dataset.arm;
          btn.textContent = label;
        }
      }, 4000);
    }
  };
}
