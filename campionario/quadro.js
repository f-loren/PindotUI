// Nelle pagine dei pezzi: «testo grande» o «compatta» dall'indirizzo (#grande, #compatta) e altezza del contenuto a chi le mostra in un quadro.
(() => {
  const radice = document.documentElement;
  const STATI = ["#grande", "#compatta", "#normale"];
  // ogni altro indirizzo (#fuoco…) lascia il testo com'è
  const segui = () => {
    let h = location.hash;
    // in un quadro la scelta resta nel nome: un collegamento o un modulo dell'esempio perde il #grande o #compatta dell'indirizzo
    if (parent !== window) {
      if (STATI.includes(h)) window.name = h;
      else h = window.name;
    }
    if (!STATI.includes(h)) return;
    radice.classList.toggle("grande", h === "#grande");
    radice.classList.toggle("compatta", h === "#compatta");
  };
  segui();
  addEventListener("hashchange", segui);
  if (parent === window) return;
  radice.classList.add("cam-inquadrata"); // il nome del pezzo lo dice già l'indice: niente titolo doppio
  addEventListener("DOMContentLoaded", () => {
    const main = document.querySelector("main");
    // finestre, menu e avvisi stanno rispetto allo schermo: in un quadro alto quanto la pagina finirebbero fuori vista
    if ("schermo" in main.dataset) return parent.postMessage({ altezza: 720 }, "*");
    // si misura main e non il documento: body è alto almeno quanto il quadro, e l'altezza non scenderebbe più
    new ResizeObserver(() => parent.postMessage({ altezza: main.getBoundingClientRect().height }, "*"))
      .observe(main, { box: "border-box" });
  });
})();
