import { categories, industrySolutions, products } from "./catalog.js";
import { copy } from "./copy.js";
import "./styles.css";
import "./experience.css";

const app = document.querySelector("#app");
const state = { lang:"sq", filter:"all", industry:null, mode:null, query:"", cart:readStore("nexio-cart",[]), saved:readStore("nexio-saved",[]), modal:null };
const t = (key) => copy[state.lang][key] ?? key;
const money = (value) => new Intl.NumberFormat(state.lang === "sq" ? "de-DE" : "en-IE",{style:"currency",currency:"EUR",maximumFractionDigits:2}).format(value);
const safe = (value) => String(value).replace(/[&<>"']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function readStore(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function persist(){localStorage.setItem("nexio-cart",JSON.stringify(state.cart));localStorage.setItem("nexio-saved",JSON.stringify(state.saved))}
function productName(p){return p[state.lang]}
function productCard(p){const saved=state.saved.includes(p.id);return `<article class="product-card"><div class="product-image">${p.label?`<span class="product-label">${safe(p.label)}</span>`:p.newArrival?`<span class="product-label">${t("newTag")}</span>`:""}<button class="save-button ${saved?"is-saved":""}" data-action="save" data-id="${p.id}" aria-label="Save product">${saved?"♥":"♡"}</button><img src="${safe(p.image)}" alt="${safe(productName(p))}" loading="lazy"></div><div class="product-info"><span class="product-brand">${safe(p.brand)}</span><h3>${safe(productName(p))}</h3><div class="product-price">${money(p.price)} ${p.oldPrice?`<del>${money(p.oldPrice)}</del>`:""}</div><p class="availability">● ${t("inStock")}</p><div class="product-actions"><button class="button button-dark button-small" data-action="details" data-id="${p.id}">${t("details")}</button><button class="button button-orange button-small" data-action="add" data-id="${p.id}">+</button></div></div></article>`}
function visibleProducts(){
 const industry=industrySolutions.find(x=>x.id===state.industry);
 const query=state.query.toLowerCase();
 const matchingIndustryCategories=query?industrySolutions.filter(s=>`${s.sq} ${s.en} ${s.sqText} ${s.enText}`.toLowerCase().includes(query)).flatMap(s=>s.categories):[];
 return products.filter(p=>(state.filter==="all"||p.category===state.filter)&&(!industry||industry.categories.includes(p.category))&&(!state.mode||(state.mode==="offers"?Boolean(p.oldPrice):Boolean(p.newArrival)))&&(!query||`${p.brand} ${p.sq} ${p.en} ${categories.find(c=>c.id===p.category)?.sq??""} ${categories.find(c=>c.id===p.category)?.en??""}`.toLowerCase().includes(query)||matchingIndustryCategories.includes(p.category)));
}
function render(){
 document.documentElement.lang=state.lang;const shown=visibleProducts();
 app.innerHTML=`<div class="announcement"><div class="container announcement-inner"><span>↗ ${t("shipping")}</span><strong>${t("notice")}</strong><span class="announcement-right">Prishtinë · Kosovë</span></div></div>
 <header class="site-header"><div class="header-main"><a class="brand-lockup" href="#"><span class="brand-symbol">N</span><span>NEXIO<span class="brand-accent">TECH</span></span></a><form class="search-box" id="search-form" role="search"><input id="search-input" value="${safe(state.query)}" placeholder="${t("search")}" aria-label="${t("search")}"><button aria-label="Search">⌕</button></form><div class="header-actions"><button class="header-action" data-action="wishlist"><span>♡<i class="counter">${state.saved.length}</i></span><small>${t("saved")}</small></button><button class="header-action" data-action="cart"><span>▣<i class="counter">${state.cart.reduce((s,x)=>s+x.qty,0)}</i></span><small>${t("cart")}</small></button><div class="language-switch"><button data-action="language" data-lang="sq" class="${state.lang==="sq"?"active":""}">SQ</button><span>/</span><button data-action="language" data-lang="en" class="${state.lang==="en"?"active":""}">EN</button></div></div></div><nav class="main-nav"><div class="container nav-inner"><a href="#industries">${t("navSolutions")}</a><a href="#categories">${t("navCategories")}</a><a href="#products" data-action="new-arrivals">${t("navNew")}</a><a class="nav-highlight" href="#products" data-action="offers">${t("navOffers")}</a><a href="#business">${t("navBusiness")}</a><a href="#footer">${t("navContact")}</a></div></nav></header>
 <main><section class="container hero-section"><div class="hero-panel"><div class="hero-content"><span class="eyebrow">${t("eyebrow")}</span><h1>${t("heroTitle")}</h1><p>${t("heroText")}</p><a class="button button-orange" href="#products">${t("shopNow")} <span>→</span></a></div><div class="hero-visual tech-universe" aria-hidden="true"><div class="universe-grid"></div><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="hero-glow"></div><div class="universe-label universe-label-top">NEXIO TECH <span> / PRODUCT UNIVERSE</span></div><div class="showcase-stage">${[{brand:"Sunmi",sq:"Terminal POS për dyqane",en:"POS terminal for retail",image:"https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=720"},{brand:"Zebra",sq:"Skaner barkodesh",en:"Barcode scanner",image:"https://images.unsplash.com/photo-1586953208448-b95a79798f07?w=720"},{brand:"Hikvision",sq:"Siguri për biznese",en:"Business security",image:"https://images.unsplash.com/photo-1557324232-b8917d3c3dcb?w=720"},{brand:"Epson",sq:"Printim profesional",en:"Professional printing",image:"https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=720"},{brand:"Ubiquiti",sq:"Rrjet për kompani",en:"Business networking",image:"https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=720"},{brand:"BenQ",sq:"Prezantime dhe konferenca",en:"Presentations and meetings",image:"https://images.unsplash.com/photo-1535016120720-40c646be5580?w=720"},{brand:"Samsung",sq:"Pajisje mobile për terren",en:"Mobile field devices",image:"https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=720"},{brand:"APC",sq:"Energji rezervë",en:"Backup power",image:"https://images.unsplash.com/photo-1621905251918-48416bd8575a?w=720"}].map((p,index)=>`<div class="showcase-product showcase-product-${index+1}"><div class="showcase-image"><img src="${safe(p.image)}" alt=""></div><div class="showcase-product-meta"><span>${safe(p.brand)}</span><strong>${safe(p[state.lang])}</strong></div></div>`).join("")}<div class="showcase-crosshair">+</div></div><div class="universe-chip chip-top">08 <span>INDUSTRIES</span></div><div class="universe-chip chip-bottom">NEXIO / TECH <span>● LIVE VISUAL</span></div><div class="universe-side-note">RETAIL · HEALTH · EDUCATION · INDUSTRY</div></div><span class="hero-index">01 / NEXIO</span></div><div class="hero-promos"><a href="#categories" class="promo-card promo-office"><span class="promo-kicker">WORK SMARTER</span><h2>${t("promoOne")}</h2><span class="promo-link">${t("explore")}</span><span class="promo-symbol">▤</span></a><a href="#categories" class="promo-card promo-security"><span class="promo-kicker">SECURITY & CONTROL</span><h2>${t("promoTwo")}</h2><span class="promo-link">${t("explore")}</span><span class="promo-symbol">◉</span></a></div></section>
 <section class="container benefit-strip">${[1,2,3,4].map((n)=>`<div class="benefit"><span class="benefit-icon">${["✓","↗","◎","＋"][n-1]}</span><div><strong>${t(`benefit${n}`)}</strong><small>${t(`benefit${n}sub`)}</small></div></div>`).join("")}</section>
 <section class="container section-block" id="industries"><div class="section-heading"><div><span class="section-kicker">01 — SOLUTIONS BY INDUSTRY</span><h2>${t("industryTitle")}</h2><p>${t("industrySub")}</p></div></div><div class="industry-grid">${industrySolutions.map(s=>`<button class="industry-card ${state.industry===s.id?"selected":""}" data-action="industry" data-id="${s.id}"><span class="industry-icon">${s.icon}</span><span class="industry-copy"><strong>${s[state.lang]}</strong><small>${s[state.lang+"Text"]}</small></span><span class="industry-arrow">↗</span></button>`).join("")}</div></section>\n <section class="container section-block" id="categories"><div class="section-heading"><div><span class="section-kicker">01 — DISCOVER</span><h2>${t("categoriesTitle")}</h2><p>${t("categoriesSub")}</p></div><a href="#products" class="text-link">${t("productsTitle")} ↗</a></div><div class="category-grid">${categories.filter(c=>products.some(p=>p.category===c.id)).map(c=>`<button class="category-tile ${state.filter===c.id?"selected":""}" data-action="filter" data-id="${c.id}"><span class="category-icon">${c.icon}</span><strong>${c[state.lang]}</strong><span class="category-arrow">↗</span></button>`).join("")}</div></section>
 <section class="container section-block" id="products"><div class="section-heading"><div><span class="section-kicker">02 — THE SELECTION</span><h2>${t("productsTitle")}</h2><p>${t("productsSub")}</p></div><span class="result-count">${String(shown.length).padStart(2,"0")} ${state.lang==="sq"?"PRODUKTE":"PRODUCTS"}${state.industry?` · ${industrySolutions.find(x=>x.id===state.industry)?.[state.lang]??""}`:state.mode?` · ${t(state.mode==="offers"?"navOffers":"navNew")}`:""}</span></div><div class="filter-row"><button class="filter-chip ${state.filter==="all"?"active":""}" data-action="filter" data-id="all">${t("all")}</button>${categories.filter(c=>products.some(p=>p.category===c.id)).map(c=>`<button class="filter-chip ${state.filter===c.id?"active":""}" data-action="filter" data-id="${c.id}">${c[state.lang]}</button>`).join("")}</div><div class="product-grid">${shown.length?shown.map(productCard).join(""):`<div class="empty-state"><p>${t("noResults")}</p><button class="button button-dark button-small" data-action="reset-search">${t("clearFilters")}</button></div>`}</div><p class="catalogue-note">${t("demo")}</p></section>
 <section class="container business-banner" id="business"><div><span class="eyebrow">${t("businessEyebrow")}</span><h2>${t("businessTitle")}</h2><p>${t("businessText")}</p><a class="button button-orange" href="mailto:info@nexiotech.com">${t("contactUs")} <span>→</span></a></div><div class="business-art" aria-hidden="true"><span>NX</span><i></i></div></section>
 <section class="container section-block why-section"><div class="section-heading"><div><span class="section-kicker">03 — THE NEXIO WAY</span><h2>${t("whyTitle")}</h2><p>${t("whySub")}</p></div></div><div class="why-grid"><article><span>01</span><h3>${t("why1")}</h3><p>${t("why1sub")}</p></article><article><span>02</span><h3>${t("why2")}</h3><p>${t("why2sub")}</p></article><article><span>03</span><h3>${t("why3")}</h3><p>${t("why3sub")}</p></article></div></section>
 <section class="newsletter"><div class="container newsletter-inner"><div><span class="section-kicker">NEXIO FOR BUSINESS</span><h2>${t("newsletter")}</h2></div><a class="button button-orange" href="#industries">${t("exploreIndustries")} <span>→</span></a></div></section></main>
 <footer class="site-footer" id="footer"><div class="container footer-grid"><div><a class="brand-lockup footer-brand" href="#"><span class="brand-symbol">N</span><span>NEXIO<span class="brand-accent">TECH</span></span></a><p>${t("footerText")}</p></div><div><h3>${t("shop")}</h3><a href="#categories">${t("navCategories")}</a><a href="#products">${t("navNew")}</a><a href="#products">${t("navOffers")}</a></div><div><h3>${t("customer")}</h3><a href="#business">${t("navBusiness")}</a><a href="mailto:info@nexiotech.com">${t("contact")}</a></div><div><h3>${t("contact")}</h3><p>${t("city")}<br><a href="mailto:info@nexiotech.com">info@nexiotech.com</a></p></div></div><div class="container footer-bottom"><span>© 2026 Nexio Tech</span><span>${t("demo")}</span></div></footer>${state.modal?renderModal():""}<div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}
function modalShell(content){return `<div class="modal-backdrop" data-action="backdrop"><section class="modal-panel" role="dialog" aria-modal="true"><button class="modal-close" data-action="close" aria-label="Close">×</button>${content}<button class="modal-dismiss" data-action="close">${t("close")}</button></section></div>`}
function renderModal(){const type=state.modal.type;if(type==="details"){const p=products.find(x=>x.id===state.modal.id);return modalShell(`<div class="detail-layout"><img src="${safe(p.image)}" alt="${safe(productName(p))}"><div><span class="product-brand">${safe(p.brand)}</span><h2>${safe(productName(p))}</h2><strong class="detail-price">${money(p.price)}</strong><p class="availability">${t("inStock")}</p><p class="catalogue-note">${t("demo")}</p><button class="button button-orange" data-action="add" data-id="${p.id}">${t("add")}</button></div></div>`)}
 const items=type==="wishlist"?state.saved.map(id=>({...products.find(p=>p.id===id),qty:1})):state.cart.map(x=>({...products.find(p=>p.id===x.id),qty:x.qty})).filter(p=>p.id);const title=type==="wishlist"?t("saved"):t("cart");if(!items.length)return modalShell(`<h2>${title}</h2><p class="empty-state">${type==="wishlist"?t("emptySaved"):t("emptyCart")}</p>`);const total=state.cart.reduce((s,x)=>s+(products.find(p=>p.id===x.id)?.price??0)*x.qty,0);return modalShell(`<h2>${title}</h2><div class="modal-items">${items.map(p=>`<div class="modal-item"><img src="${safe(p.image)}" alt=""><div class="modal-item-info"><strong>${safe(productName(p))}</strong><small>${money(p.price)}</small></div>${type==="cart"?`<div class="quantity"><button data-action="quantity" data-id="${p.id}" data-delta="-1">−</button><span>${p.qty}</span><button data-action="quantity" data-id="${p.id}" data-delta="1">+</button></div>`:""}<button class="remove-button" data-action="remove-${type}" data-id="${p.id}">${t("remove")}</button></div>`).join("")}</div>${type==="cart"?`<div class="cart-total"><strong>${t("total")}</strong><strong>${money(total)}</strong></div><p class="catalogue-note">${t("checkoutNote")}</p><button class="button button-orange" data-action="checkout">${t("continue")}</button>`:""}`)}
function toast(message){const el=document.querySelector("#toast");if(!el)return;el.textContent=message;el.classList.add("visible");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("visible"),2200)}
function openModal(type,id=null){state.modal={type,id};render()}
function addToCart(id){const item=state.cart.find(x=>x.id===id);item?item.qty++:state.cart.push({id,qty:1});persist();render();toast(t("added"))}
function handleAction(button){const {action,id,lang,delta}=button.dataset;
 if(action==="language"){state.lang=lang;render()}
 if(action==="filter"){state.filter=id;state.industry=null;state.mode=null;render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="industry"){state.industry=state.industry===id?null:id;state.filter="all";state.mode=null;render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="reset-search"){state.industry=null;state.filter="all";state.mode=null;state.query="";render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="offers"||action==="new-arrivals"){state.mode=action==="offers"?"offers":"new";state.industry=null;state.filter="all";render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}
 if(action==="add")addToCart(id);
 if(action==="save"){state.saved=state.saved.includes(id)?state.saved.filter(x=>x!==id):[...state.saved,id];persist();render()}
 if(action==="details")openModal("details",id);
 if(["cart","wishlist"].includes(action))openModal(action);
 if(action==="close"||action==="backdrop"){state.modal=null;render()}
 if(action==="remove-cart"){state.cart=state.cart.filter(x=>x.id!==id);persist();render()}
 if(action==="remove-wishlist"){state.saved=state.saved.filter(x=>x!==id);persist();render()}
 if(action==="quantity"){const item=state.cart.find(x=>x.id===id);if(item)item.qty+=Number(delta);state.cart=state.cart.filter(x=>x.qty>0);persist();render()}
 if(action==="checkout"){const lines=state.cart.map(x=>{const p=products.find(p=>p.id===x.id);return p?`${p.brand} — ${productName(p)} × ${x.qty} — ${money(p.price*x.qty)}`:""}).filter(Boolean);const summary=`NEXIO TECH — ${state.lang==="sq"?"Kërkesë për ofertë":"Quote request"}\n\n${lines.join("\n")}\n\n${t("total")}: ${money(state.cart.reduce((sum,x)=>sum+(products.find(p=>p.id===x.id)?.price??0)*x.qty,0))}\n\n${t("checkoutNote")}`;if(navigator.clipboard?.writeText){navigator.clipboard.writeText(summary).then(()=>toast(t("requestCopied"))).catch(()=>toast(t("copyFailed")))}else{toast(t("copyFailed"))}}
}
app.addEventListener("click",event=>{const button=event.target.closest("[data-action]");if(button){if(button.dataset.action==="backdrop"&&button!==event.target)return;event.preventDefault();handleAction(button)}});
app.addEventListener("submit",event=>{if(event.target.id==="search-form"){event.preventDefault();state.query=document.querySelector("#search-input").value.trim();render();document.querySelector("#products")?.scrollIntoView({behavior:"smooth"})}});
app.addEventListener("input",event=>{if(event.target.id==="search-input"){const pos=event.target.selectionStart;state.query=event.target.value;render();const input=document.querySelector("#search-input");input.focus();input.setSelectionRange(pos,pos)}});
render();


// Small interaction details that make the storefront feel responsive, not static.
let sectionRevealObserver;
const revealTargets = () => {
  const targets = app.querySelectorAll(
    ".benefit, .section-heading, .industry-card, .category-tile, .product-card, .business-banner, .why-grid article, .newsletter-inner"
  );
  if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("reveal-ready");
  if (!sectionRevealObserver) sectionRevealObserver = new IntersectionObserver((entries, activeObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        activeObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -35px 0px" });
  targets.forEach((target, index) => {
    target.classList.add("reveal-item");
    target.style.transitionDelay = `${Math.min(index % 6, 5) * 55}ms`;
    if (!target.classList.contains("is-visible")) sectionRevealObserver.observe(target);
  });
};
const revealObserver = new MutationObserver(() => revealTargets());
revealObserver.observe(app, { childList: true, subtree: true });
revealTargets();

app.addEventListener("pointermove", (event) => {
  const card = event.target.closest(".product-card");
  if (!card || event.pointerType !== "mouse") return;
  const bounds = card.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width - 0.5;
  const y = (event.clientY - bounds.top) / bounds.height - 0.5;
  card.style.setProperty("--tilt-x", `${x * 2.2}deg`);
  card.style.setProperty("--tilt-y", `${y * -2.2}deg`);
});
app.addEventListener("pointerout", (event) => {
  const card = event.target.closest(".product-card");
  if (card && !card.contains(event.relatedTarget)) {
    card.style.setProperty("--tilt-x", "0deg");
    card.style.setProperty("--tilt-y", "0deg");
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.modal) {
    state.modal = null;
    render();
  }
});
