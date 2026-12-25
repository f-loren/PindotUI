// Indice del campionario: altezza dei quadri e interruttori «Testo grande» e «Compatta».
// postMessage e hash, non contentDocument: la pagina può girare con origini opache.
addEventListener("message", (e) => {
  const quadro = [...document.querySelectorAll("iframe")].find((f) => f.contentWindow === e.source);
  const h = e.data?.altezza;
  if (!quadro || !Number.isFinite(h) || h <= 0) return;
  quadro.dataset.pronto = "1";
  quadro.style.height = Math.ceil(h) + "px";
});

addEventListener("DOMContentLoaded", () => {
  // il nome è la classe su <html> e l'indirizzo dei quadri; se ne accende una alla volta
  const scelte = { grande: document.getElementById("testo-grande"), compatta: document.getElementById("misura-compatta") };
  const accesa = () => Object.keys(scelte).find((n) => scelte[n].checked) ?? "";
  const applica = () => {
    const nome = accesa();
    for (const n in scelte) document.documentElement.classList.toggle(n, n === nome);
    for (const f of document.querySelectorAll("iframe")) {
      const url = new URL(f.getAttribute("src"), location.href);
      url.hash = nome || "normale";
      // replace non aggiunge passi alla cronologia; un quadro non ancora caricato cambia solo indirizzo
      if (f.dataset.pronto) f.contentWindow.location.replace(url.href);
      else f.src = url.href;
    }
    for (const a of document.querySelectorAll(".cam-apri")) a.hash = nome;
  };
  const scegli = (nome) => { for (const n in scelte) scelte[n].checked = n === nome; };
  for (const [nome, casella] of Object.entries(scelte)) {
    casella.addEventListener("change", () => { if (casella.checked) scegli(nome); applica(); });
  }
  if (location.hash.slice(1) in scelte) scegli(location.hash.slice(1));
  if (accesa()) applica();
  // senza script gli interruttori non farebbero nulla: restano nascosti
  for (const casella of Object.values(scelte)) casella.closest("label").hidden = false;
});
