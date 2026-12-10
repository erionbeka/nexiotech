const app = document.querySelector("#app");
const STORAGE_KEY = "nexio-compare";
const MAX_ITEMS = 3;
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
  const match = link.getAttribute("href")?.match(/#\/product\/([^/?#]+)/);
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
    dock.innerHTML = '<span class="nexio-compare-count"></span><button type="button" class="nexio-compare-open">Compare products <b>⇄</b></button><button type="button" class="nexio-compare-clear" aria-label="Clear comparison">×</button>';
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
  dock.querySelector(".nexio-compare-count").textContent = items.length + "/3 selected";
}

function refresh() {
  syncCards();
  ensureDock();
}

function closeComparison() {
  document.querySelector("#nexio-compare-overlay")?.remove();
}

function openComparison() {
  closeComparison();
  const overlay = document.createElement("div");
  overlay.id = "nexio-compare-overlay";
  overlay.className = "nexio-compare-overlay";
  const columns = items.map(item => `
    <article class="nexio-compare-product">
      ${item.image ? `<img src="${escapeHtml(item.image)}" alt="">` : ""}
      <h3>${escapeHtml(item.name)}</h3>
      <strong>${escapeHtml(item.price)}</strong>
      ${item.oldPrice ? `<del>${escapeHtml(item.oldPrice)}</del>` : ""}
      <a href="#/product/${encodeURIComponent(item.id)}" class="nexio-compare-view">View product ↗</a>
      <button type="button" data-compare-remove="${escapeHtml(item.id)}">Remove ×</button>
    </article>`).join("");
  overlay.innerHTML = `
    <section class="nexio-compare-dialog" role="dialog" aria-modal="true" aria-labelledby="nexio-compare-title">
      <button type="button" class="nexio-compare-close" aria-label="Close">×</button>
      <span class="nexio-compare-kicker">NEXIO TECH / PRODUCT DISCOVERY</span>
      <h2 id="nexio-compare-title">Compare products</h2>
      <p>Compare the published product names and prices side by side. Detailed technical specifications are not shown unless they are available in the product listing.</p>
      <div class="nexio-compare-grid">${columns || '<p class="nexio-compare-empty">Choose products from the catalogue to compare them.</p>'}</div>
      <div class="nexio-compare-footer"><span>${items.length} of 3 products selected</span><button type="button" class="nexio-compare-clear-dialog">Clear comparison</button></div>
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
    button.title = "You can compare up to 3 products";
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
