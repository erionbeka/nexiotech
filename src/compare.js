const app = document.querySelector("#app");
const STORAGE_KEY = "nexio-compare";
const MAX_ITEMS = 3;
const text = (sq, en) => document.documentElement.lang === "sq" ? sq : en;
const readItems = () => {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value.filter(item => item && typeof item.id === "string").slice(0, MAX_ITEMS) : [];
  } catch { return []; }
};
let items = readItems();
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(items));

function snapshot(card) {
  const link = card.querySelector("a.product-open, a.product-title-link");
  const image = card.querySelector(".product-image img, .product-visual img");
  const title = card.querySelector(".product-title-link, h3");
  const price = card.querySelector(".product-price");
  const oldPrice = card.querySelector(".product-price-wrap del");
  if (!link || !title) return null;
  const match = link.getAttribute("href")?.match(/(?:^#\/product\/|^\/product\/)([^/?#]+)/);
  if (!match) return null;
  return {
    id: decodeURIComponent(match[1]),
    name: title.textContent.trim(),
    image: image?.getAttribute("src") || "",
    price: price?.textContent.trim() || "—",
    oldPrice: oldPrice?.textContent.trim() || ""
  };
}

function syncCards() {
  app.querySelectorAll(".product-card").forEach(card => {
    const product = snapshot(card);
    if (!product) return;
    let button = card.querySelector(".nexio-compare-toggle");
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "nexio-compare-toggle";
      button.setAttribute("aria-label", "Compare product");
      button.title = "Compare";
      button.textContent = "⇄";
      const info = card.querySelector(".product-info");
      if (info) info.append(button);
    }
    const selected = items.some(item => item.id === product.id);
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    button.title = selected ? "Remove from comparison" : "Compare";
  });
}

function ensureDock() {
  let dock = document.querySelector("#nexio-compare-dock");
  if (!dock) {
    dock = document.createElement("div");
    dock.id = "nexio-compare-dock";
    dock.innerHTML = '<span class="nexio-compare-count"></span><button type="button" class="nexio-compare-open"><b>⇄</b></button><button type="button" class="nexio-compare-clear" aria-label="Clear comparison">×</button>';
    document.body.append(dock);
    dock.addEventListener("click", event => {
      if (event.target.closest(".nexio-compare-open")) openComparison();
      if (event.target.closest(".nexio-compare-clear")) {
        items = [];
        save();
        refresh();
      }
    });
  }
  dock.hidden = items.length === 0;
  dock.querySelector(".nexio-compare-count").textContent = items.length + "/3 " + text("produkte", "selected");
  dock.querySelector(".nexio-compare-open").lastChild.textContent = " " + text("Krahaso produktet", "Compare products");
  dock.querySelector(".nexio-compare-clear").setAttribute("aria-label", text("Pastro krahasimin", "Clear comparison"));
}

function refresh() {
  syncCards();
  ensureDock();
}

function closeComparison() {
  document.querySelector("#nexio-compare-overlay")?.remove();
}

async function openComparison() {
  closeComparison();
  let catalogue = [];
  try { const response = await fetch("/api/products", { credentials: "same-origin" }); if (response.ok) catalogue = await response.json(); } catch { /* comparison remains usable with its saved product snapshots */ }
  const currentById = new Map(catalogue.map(product => [product.id, product]));
  items = items.map(item => { const current = currentById.get(item.id); return current ? { ...item, name: current[document.documentElement.lang === "sq" ? "sq" : "en"] || item.name, price: new Intl.NumberFormat(document.documentElement.lang === "sq" ? "de-DE" : "en-IE", { style: "currency", currency: "EUR" }).format(current.price), specs: current.specs || {}, availability: current.availability || "unknown" } : item; });
  const overlay = document.createElement("div");
  overlay.id = "nexio-compare-overlay";
  overlay.className = "nexio-compare-overlay";
  const columns = items.map(item => `
    <article class="nexio-compare-product">
      ${item.image ? `<img src="${escapeHtml(item.image)}" alt="">` : ""}
      <h3>${escapeHtml(item.name)}</h3>
      <strong>${escapeHtml(item.price)}</strong>
      ${item.oldPrice ? `<del>${escapeHtml(item.oldPrice)}</del>` : ""}
      <a href="/product/${encodeURIComponent(item.id)}" class="nexio-compare-view">${text("Shiko produktin", "View product")} ↗</a>
      <dl class="nexio-compare-specs">${Object.entries(item.specs || {}).map(([key,value]) => `<div><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>
      <small class="nexio-compare-availability">${text("Disponueshmëria", "Availability")}: ${text(({in_stock:"Në stok",out_of_stock:"Jashtë stokut",on_order:"Me porosi",unknown:"E pakonfirmuar"})[item.availability||"unknown"],({in_stock:"In stock",out_of_stock:"Out of stock",on_order:"Available to order",unknown:"Unconfirmed"})[item.availability||"unknown"])}</small>
      <button type="button" data-compare-remove="${escapeHtml(item.id)}">${text("Hiq", "Remove")} ×</button>
    </article>`).join("");
  overlay.innerHTML = `
    <section class="nexio-compare-dialog" role="dialog" aria-modal="true" aria-labelledby="nexio-compare-title">
      <button type="button" class="nexio-compare-close" aria-label="Close">×</button>
      <span class="nexio-compare-kicker">NEXIO TECH / ${text("ZBULO PRODUKTET", "PRODUCT DISCOVERY")}</span>
      <h2 id="nexio-compare-title">${text("Krahaso produktet", "Compare products")}</h2>
      <p>${text("Krahaso emrat dhe çmimet e publikuara krah për krah. Specifikimet teknike nuk shfaqen nëse nuk janë plotësuar në listimin e produktit.", "Compare published product names and prices side by side. Technical specifications are not shown unless they have been entered in the product listing.")}</p>
      <div class="nexio-compare-grid">${columns || '<p class="nexio-compare-empty">' + text("Zgjidh produkte nga katalogu për t’i krahasuar.", "Choose products from the catalogue to compare them.") + '</p>'}</div>
      <div class="nexio-compare-footer"><span>${items.length} ${text("nga 3 produkte të zgjedhura", "of 3 products selected")}</span><button type="button" class="nexio-compare-clear-dialog">${text("Pastro krahasimin", "Clear comparison")}</button></div>
    </section>`;
  overlay.addEventListener("click", event => {
    if (event.target === overlay || event.target.closest(".nexio-compare-close")) closeComparison();
    const remove = event.target.closest("[data-compare-remove]");
    if (remove) {
      items = items.filter(item => item.id !== remove.dataset.compareRemove);
      save();
      refresh();
      openComparison();
    }
    if (event.target.closest(".nexio-compare-clear-dialog")) {
      items = [];
      save();
      refresh();
      openComparison();
    }
  });
  document.body.append(overlay);
}

app.addEventListener("click", event => {
  const button = event.target.closest(".nexio-compare-toggle");
  if (!button) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const card = button.closest(".product-card");
  const product = card && snapshot(card);
  if (!product) return;
  const existing = items.findIndex(item => item.id === product.id);
  if (existing >= 0) items.splice(existing, 1);
  else if (items.length >= MAX_ITEMS) {
    button.title = text("Mund të krahasosh deri në 3 produkte", "You can compare up to 3 products");
    return;
  } else items.push(product);
  save();
  refresh();
}, true);

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeComparison();
});

const observer = new MutationObserver(refresh);
observer.observe(app, { childList: true, subtree: true });
refresh();
