import { chromium } from "playwright";

const baseUrl = (process.env.NEXIO_TEST_URL || "http://127.0.0.1:4174").replace(/\/$/, "");
const browserUrl = (process.env.NEXIO_BROWSER_URL || baseUrl).replace(/\/$/, "");
const adminEmail = process.env.NEXIO_TEST_ADMIN_EMAIL || "ci@example.com";
const adminPassword = process.env.NEXIO_TEST_ADMIN_PASSWORD || "ci-test-password-long-enough-123";
const customerEmail = `qa-${Date.now()}@example.test`;
const customerName = "Nexio Journey QA";
const customerNote = "Please confirm delivery options and lead time.";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const catalogueResponse = await fetch(`${baseUrl}/api/products`);
assert(catalogueResponse.ok, `Public catalogue returned HTTP ${catalogueResponse.status}`);
const catalogue = await catalogueResponse.json();
assert(Array.isArray(catalogue) && catalogue.length > 0, "The public catalogue is empty.");
let expectedProduct = catalogue[0];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true });
const page = await context.newPage();
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));
page.on("response", response => {
  if (new URL(response.url()).pathname.startsWith("/api/")) {
    console.log(`[browser API] ${response.request().method()} ${response.status()} ${new URL(response.url()).pathname}`);
  }
});

try {
  // Customer discovers a real catalogue item and opens its product page.
  const browserCatalogueResponse = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/products" && response.ok(), { timeout: 20000 });
  await page.goto(browserUrl, { waitUntil: "domcontentloaded" });
  await browserCatalogueResponse;
  // Wait for the API catalogue to be applied and the storefront re-rendered.
  // The storefront sorts by featured/new-arrival, not by the API database order.
  await page.locator('#products[data-catalog-ready="true"]').waitFor({ state: "attached", timeout: 20000 });
  const firstProduct = page.locator("#products .all-products-grid .product-card a.product-title-link").first();
  await firstProduct.waitFor({ state: "visible", timeout: 20000 });
  const firstProductHref = await firstProduct.getAttribute("href");
  const displayedProductId = decodeURIComponent(firstProductHref?.match(/^\/product\/(.+)$/)?.[1] || "");
  expectedProduct = catalogue.find(product => product.id === displayedProductId);
  assert(Boolean(expectedProduct), "The first displayed product was not present in the API catalogue.");

  // Comparison: add three distinct catalogue products, enforce the three-item cap,
  // remove one item, then clear the comparison completely.
  const compareButtons = page.locator("#products .all-products-grid .product-card .nexio-compare-toggle");
  await compareButtons.first().waitFor({ state: "visible" });
  assert(await compareButtons.count() >= 4, "The catalogue needs at least four products for comparison limit coverage.");
  for (let index = 0; index < 3; index++) await compareButtons.nth(index).click();
  await compareButtons.nth(3).click();
  await page.locator("#nexio-compare-dock").waitFor({ state: "visible" });
  assert((await page.locator("#nexio-compare-dock .nexio-compare-count").textContent()).includes("3/3"),
    "Comparison did not enforce its three-product maximum.");
  await page.locator(".nexio-compare-open").click();
  await page.locator("#nexio-compare-overlay").waitFor({ state: "visible" });
  assert(await page.locator("#nexio-compare-overlay .nexio-compare-product").count() === 3,
    "The comparison view did not show all three selected products.");
  const comparedNames = await page.locator("#nexio-compare-overlay .nexio-compare-product h3").allTextContents();
  assert(new Set(comparedNames).size === 3, "Comparison contains duplicate product entries.");
  await page.locator("#nexio-compare-overlay [data-compare-remove]").first().click();
  // Wait for the refreshed comparison dialog after its catalogue request completes.
  await page.waitForFunction(() => document.querySelectorAll("#nexio-compare-overlay .nexio-compare-product").length === 2);
  assert(await page.locator("#nexio-compare-overlay .nexio-compare-product").count() === 2,
    "Removing a compared product did not update the comparison.");
  await page.locator(".nexio-compare-clear-dialog").click();
  await page.locator("#nexio-compare-overlay").waitFor({ state: "visible" });
  assert(await page.locator("#nexio-compare-overlay .nexio-compare-product").count() === 0,
    "Clearing comparison did not remove every selected product.");
  await page.locator(".nexio-compare-close").click();
  assert(await page.locator("#nexio-compare-dock").isHidden(), "The comparison dock remained visible after clearing.");

  // Exercise real catalogue filters and assert their results instead of swallowing selector errors.
  const expectedLenovoCount = catalogue.filter(product => product.brand === "Lenovo").length;
  await page.locator("#catalog-brand").selectOption("Lenovo");
  const brandCount = Number((await page.locator("#products .result-count").textContent()).match(/\d+/)?.[0] || 0);
  assert(brandCount === expectedLenovoCount && brandCount > 0,
    `Brand filter returned ${brandCount} products; expected ${expectedLenovoCount} Lenovo products.`);
  await page.locator("#catalog-brand").selectOption("all");

  const availabilityCounts = ["in_stock", "out_of_stock", "on_order", "unknown"]
    .map(value => ({ value, count: catalogue.filter(product => (product.availability || "unknown") === value).length }))
    .filter(item => item.count > 0)
    .sort((a, b) => b.count - a.count);
  const availability = availabilityCounts[0];
  assert(Boolean(availability), "The catalogue has no products with a recognized availability state.");
  await page.locator("#catalog-availability").selectOption(availability.value);
  const availabilityResultCount = Number((await page.locator("#products .result-count").textContent()).match(/\d+/)?.[0] || 0);
  assert(availabilityResultCount === availability.count,
    `Availability filter returned ${availabilityResultCount}; expected ${availability.count} for ${availability.value}.`);
  await page.locator("#catalog-availability").selectOption("all");

  const minPrice = Math.min(...catalogue.map(product => product.price));
  const maxPrice = catalogue.reduce((maximum, product) => Math.max(maximum, product.price), 0);
  await page.locator("#catalog-min-price").fill(String(minPrice));
  await page.locator("#catalog-max-price").fill(String(maxPrice));
  const priceResultCount = Number((await page.locator("#products .result-count").textContent()).match(/\d+/)?.[0] || 0);
  assert(priceResultCount === catalogue.length,
    `Price range filter returned ${priceResultCount}; expected all ${catalogue.length} products in the catalogue range.`);
  await page.locator("#catalog-min-price").fill("");
  await page.locator("#catalog-max-price").fill("");
  await page.locator("#catalog-sort").selectOption("priceAsc");
  const sortedFirstPrice = await page.locator("#products .all-products-grid .product-price").first().textContent();
  const sortedPriceValue = Number(String(sortedFirstPrice).replace(/[^0-9,.-]/g, "").replace(",", "."));
  const expectedLowestPrice = Math.min(...catalogue.map(product => product.price));
  assert(Math.abs(sortedPriceValue - expectedLowestPrice) < 0.02,
    `Price ascending sort showed ${sortedPriceValue}; expected ${expectedLowestPrice} first.`);
  await page.locator("#catalog-sort").selectOption("featured");
  const finalProductHref = await firstProduct.getAttribute("href");
  assert(Boolean(finalProductHref), "The first catalogue product has no product-page link.");
  const productUrl = new URL(finalProductHref, browserUrl).href;
  await page.goto(productUrl, { waitUntil: "domcontentloaded" });
  await page.locator(".product-purchase-panel button[data-action='add']").waitFor({ state: "visible", timeout: 15000 });
  assert((await page.locator(".product-brand").textContent())?.trim() === expectedProduct.brand,
    "The product page did not open the expected catalogue item.");
  const canonicalUrl = await page.locator('link[rel="canonical"]').getAttribute("href");
  assert(canonicalUrl === new URL(`/product/${encodeURIComponent(expectedProduct.id)}`, browserUrl).href,
    "The product page canonical URL did not match its clean product URL.");
  assert((await page.locator('meta[name="description"]').getAttribute("content"))?.length > 20,
    "The product page is missing its SEO description.");
  const productStructuredData = await page.locator("#nexio-structured-data").textContent();
  assert(JSON.parse(productStructuredData)["@type"] === "Product",
    "The product page is missing Product structured data.");

  // Verify clean category routing, canonical metadata and sitemap discoverability.
  const categoryUrl = `/category/${encodeURIComponent(expectedProduct.category)}`;
  await page.goto(browserUrl + categoryUrl, { waitUntil: "domcontentloaded" });
  await page.locator(".category-page-heading h1").waitFor({ state: "visible" });
  assert(await page.locator('link[rel="canonical"]').getAttribute("href") === new URL(categoryUrl, browserUrl).href,
    "The category page canonical URL did not match its clean category URL.");
  const sitemapResponse = await context.request.get(baseUrl + "/sitemap.xml");
  assert(sitemapResponse.ok(), `Sitemap returned HTTP ${sitemapResponse.status()}.`);
  const sitemap = await sitemapResponse.text();
  assert(sitemap.includes(new URL(`/product/${encodeURIComponent(expectedProduct.id)}`, baseUrl).href),
    "The sitemap did not include the expected product URL.");
  assert(sitemap.includes(new URL(categoryUrl, baseUrl).href),
    "The sitemap did not include the expected category URL.");

  await page.goto(browserUrl + `/product/${encodeURIComponent(expectedProduct.id)}`, { waitUntil: "domcontentloaded" });
  await page.locator(".product-purchase-panel button[data-action='add']").waitFor({ state: "visible" });

  // Add to cart, reload, and confirm that the cart survives navigation.
  await page.locator(".product-purchase-panel button[data-action='add']").click();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".product-purchase-panel button[data-action='add']").waitFor({ state: "visible" });
  await page.locator(".header-action[data-action='cart']").click();
  await page.locator(".modal-panel .modal-item").waitFor({ state: "visible" });
  assert((await page.locator(".modal-item .quantity span").textContent())?.trim() === "1",
    "The cart item was not persisted after reloading the product page.");

  // Change quantity and verify required-field validation on the quote form.
  await page.locator(".modal-item .quantity button[data-delta='1']").click();
  assert((await page.locator(".modal-item .quantity span").textContent())?.trim() === "2",
    "The cart quantity control did not update to two.");
  await page.locator("button[data-action='checkout']").click();
  await page.locator("#checkout-form").waitFor({ state: "visible" });
  const customerNameInput = page.locator("#checkout-form input[name='customerName']");
  await page.locator("#checkout-form button[type='submit']").click();
  assert(await customerNameInput.evaluate(input => input.validity.valueMissing),
    "The quote form did not enforce the required customer name.");

  await customerNameInput.fill(customerName);
  await page.locator("#checkout-form input[name='email']").fill(customerEmail);
  await page.locator("#checkout-form input[name='phone']").fill("+38344123456");
  await page.locator("#checkout-form input[name='city']").fill("Prishtina");
  await page.locator("#checkout-form textarea[name='note']").fill(customerNote);

  // Admin signs in after the customer submits the quote.
  const quoteResponsePromise = page.waitForResponse(response =>
    response.url().endsWith("/api/quote-requests") && response.request().method() === "POST"
  );
  await page.locator("#checkout-form button[type='submit']").click();
  const quoteResponse = await quoteResponsePromise;
  const quote = await quoteResponse.json();
  assert(quoteResponse.status() === 201,
    "Quote submission returned HTTP " + quoteResponse.status() + ": " + JSON.stringify(quote));
  assert(quote.ok === true && /^[0-9a-f-]{36}$/i.test(quote.reference || ""),
    "The server did not return a valid quote reference.");
  assert(quote.total === Number((expectedProduct.price * 2).toFixed(2)),
    "The saved quote total does not match the selected quantity and server price.");
  await page.locator(".quote-success").waitFor({ state: "visible" });
  assert((await page.locator(".quote-success").textContent()).includes(quote.reference),
    "The success screen did not show the submitted quote reference.");

  const adminPage = await context.newPage();
  adminPage.on("pageerror", error => pageErrors.push(error.message));
  adminPage.on("response", response => {
    if (new URL(response.url()).pathname.startsWith("/api/")) {
      console.log("[admin browser API] " + response.request().method() + " " + response.status() + " " + new URL(response.url()).pathname);
    }
  });
  await adminPage.goto(browserUrl + "/#/admin", { waitUntil: "domcontentloaded" });
  await adminPage.locator("#admin-login-form").waitFor({ state: "visible" });
  await adminPage.locator("#admin-login-form input[name='email']").fill(adminEmail);
  await adminPage.locator("#admin-login-form input[name='password']").fill(adminPassword);
  const loginResponsePromise = adminPage.waitForResponse(response =>
    response.url().endsWith("/api/auth/login") && response.request().method() === "POST"
  );
  await adminPage.locator("#admin-login-form button[type='submit']").click();
  const loginResponse = await loginResponsePromise;
  const loginPayload = await loginResponse.json();
  assert(loginResponse.status() === 200,
    "Admin login returned HTTP " + loginResponse.status() + ": " + JSON.stringify(loginPayload));
  await adminPage.locator(".admin-requests-panel:not(.admin-audit-panel)").waitFor({ state: "visible", timeout: 15000 }).catch(async error => {
    const loginError = await adminPage.locator("#admin-login-error").textContent().catch(() => "");
    const bodyText = await adminPage.locator("body").innerText().catch(() => "");
    throw new Error("Admin login did not open the workspace. Login message: " + loginError + ". Page: " + bodyText.slice(0, 1200) + ". " + error.message);
  });

  await adminPage.locator("#admin-request-search-form").waitFor({ state: "visible" });

  // Admin finds and manages the exact customer request.
  await adminPage.locator("#admin-request-search-form").waitFor({ state: "visible" });

  await adminPage.locator("#admin-request-search-form input[name='q']").fill(customerEmail);
  await adminPage.locator("#admin-request-search-form button[type='submit']").click();

  const requestRow = adminPage.locator(".admin-requests-panel:not(.admin-audit-panel) tbody tr").filter({ hasText: customerEmail });
  await requestRow.waitFor({ state: "visible", timeout: 10000 });
  assert((await requestRow.textContent()).includes(customerNote),
    "The customer note was not visible in the admin quote inbox.");
  assert((await requestRow.textContent()).includes(expectedProduct.sq),
    "The submitted product was not visible in the admin quote inbox.");

  const statusSelect = requestRow.locator("select[data-request-status]");
  const requestId = await statusSelect.getAttribute("data-id");
  assert(Boolean(requestId), "The admin inbox row did not expose its request ID.");
  const statusUpdatePromise = adminPage.waitForResponse(response =>
    response.url().endsWith("/api/admin/quote-requests/" + requestId) &&
    response.request().method() === "PATCH"
  );
  await statusSelect.selectOption("contacted");
  const statusUpdate = await statusUpdatePromise;
  assert(statusUpdate.status() === 200, `Admin status update returned HTTP ${statusUpdate.status()}.`);
  const filteredRequestsPromise = adminPage.waitForResponse(response =>
    response.url().includes("/api/admin/quote-requests?") &&
    response.request().method() === "GET"
  );
  await adminPage.locator("#admin-request-filter").selectOption("contacted");
  const filteredRequestsResponse = await filteredRequestsPromise;
  assert(filteredRequestsResponse.status() === 200,
    `Filtering quote requests returned HTTP ${filteredRequestsResponse.status()}.`);
  const filteredRequests = await filteredRequestsResponse.json();
  assert(filteredRequests.items.some(item => item.email === customerEmail && item.status === "contacted"),
    "The server did not return the updated Contacted status after filtering.");
  await adminPage.waitForFunction(email => {
    const row = [...document.querySelectorAll(".admin-requests-panel:not(.admin-audit-panel) tbody tr")]
      .find(element => element.innerText.includes(email));
    return row?.querySelector("select[data-request-status]")?.value === "contacted";
  }, customerEmail);

  // Save a staff-only note through the actual admin prompt and verify it is private to the admin API.
  adminPage.on("console", message => console.log("[admin console]", message.text()));
  adminPage.on("pageerror", error => console.log("[admin page error]", error.message));
  adminPage.on("requestfailed", request => console.log("[admin request failed]", request.method(), request.url(), request.failure()?.errorText));
  const internalNote = "QA staff-only follow-up note.";
  const filteredRequestRow = adminPage.locator(".admin-requests-panel:not(.admin-audit-panel) tbody tr").filter({ hasText: customerEmail });
  const noteDialogPromise = adminPage.waitForEvent("dialog");
  const noteResponsePromise = adminPage.waitForResponse(response =>
    response.url().endsWith("/api/admin/quote-requests/" + requestId) &&
    response.request().method() === "PATCH"
  );
  await filteredRequestRow.locator("button[data-action='admin-request-note']").click();
  const noteDialog = await noteDialogPromise;
  await noteDialog.accept(internalNote);
  const noteResponse = await noteResponsePromise;
  assert(noteResponse.status() === 200, `Saving the internal note returned HTTP ${noteResponse.status()}.`);
  await adminPage.getByText(internalNote, { exact: true }).waitFor({ state: "visible" });
  const noteApi = await adminPage.evaluate(async id => {
    const response = await fetch("/api/admin/quote-requests?status=contacted");
    return { status: response.status, payload: await response.json() };
  }, requestId);
  assert(noteApi.status === 200, "The admin quote API could not retrieve the updated request.");
  const notedRequest = noteApi.payload.items.find(item => item.id === requestId);
  assert(notedRequest?.adminNote === internalNote, "The staff-only note was not persisted by the admin API.");
  const publicQuoteLookup = await adminPage.evaluate(async () => (await fetch("/api/quote-requests")).status);
  assert(publicQuoteLookup === 404, "A public quote-request listing endpoint unexpectedly exists.");

  // Admin creates a product with a real image upload, edits it, archives/restores it, then deletes it.
  const qaSku = "qa-browser-" + Date.now();
  await adminPage.locator("button[data-action='admin-new']").click();
  const productForm = adminPage.locator("#admin-product-form");
  await productForm.locator('input[name="sq"]').fill("Produkt test QA");
  await productForm.locator('input[name="en"]').fill("QA Browser Test Product");
  await productForm.locator('input[name="brand"]').fill("Nexio QA");
  await productForm.locator('input[name="sku"]').fill(qaSku);
  await productForm.locator('input[name="price"]').fill("49.90");
  await productForm.locator('input[name="oldPrice"]').fill("59.90");
  await productForm.locator('input[name="stock"]').fill("7");
  await productForm.locator('select[name="category"]').selectOption({ index: 0 });
  await productForm.locator('textarea[name="descriptionSq"]').fill("Përshkrim testues në shqip.");
  await productForm.locator('textarea[name="descriptionEn"]').fill("QA description in English.");
  await productForm.locator('textarea[name="specs"]').fill(JSON.stringify({ Processor: "QA Core i7", RAM: "16 GB", Storage: "512 GB SSD" }, null, 2));
  await productForm.locator('select[name="availability"]').selectOption("in_stock");
  await productForm.locator('input[name="warrantyText"]').fill("QA warranty wording");
  await productForm.locator('input[name="deliveryText"]').fill("QA delivery wording");
  await productForm.locator('input[name="featured"]').check();
  await productForm.locator('input[name="newArrival"]').check();

  // Exercise server-side image validation directly through the authenticated browser session.
  // Keeping this separate from the form journey prevents a failed UI submission from masking the
  // actual validation result with an unhandled waitForResponse rejection.
  const invalidUploadStatus = await adminPage.evaluate(async csrfToken => {
    const form = new FormData();
    form.append("image", new Blob(["this is not a real image"], { type: "image/png" }), "not-an-image.png");
    const response = await fetch("/api/admin/uploads", {
      method: "POST",
      body: form,
      credentials: "same-origin",
      headers: { "X-CSRF-Token": csrfToken }
    });
    return response.status;
  }, loginPayload.csrfToken);
  assert(invalidUploadStatus === 415, `Invalid image upload returned HTTP ${invalidUploadStatus}.`);

  // A real PNG is uploaded and then attached to the new database product.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGO8E2DEwMDAxMDAwMDAAAARPAFiWJ3kmQAAAABJRU5ErkJggg==", "base64");
  await productForm.locator('input[name="imageFile"]').setInputFiles({
    name: "qa-product.png",
    mimeType: "image/png",
    buffer: png
  });
  const formValidity = await productForm.evaluate(form => ({
    valid: form.checkValidity(),
    invalid: [...form.elements].filter(element => !element.checkValidity()).map(element => ({
      name: element.name, type: element.type, value: element.value, validationMessage: element.validationMessage
    }))
  }));
  assert(formValidity.valid, "Product form is invalid before submission: " + JSON.stringify(formValidity.invalid));
  const uploadPromise = adminPage.waitForResponse(response =>
    response.url().endsWith("/api/admin/uploads") && response.request().method() === "POST",
    { timeout: 10000 }
  );
  const createPromise = adminPage.waitForResponse(response =>
    response.url().endsWith("/api/admin/products") && response.request().method() === "POST",
    { timeout: 10000 }
  );
  await productForm.locator('button[data-action="admin-product-save"]').click();
  const [uploadResponse, createResponse] = await Promise.all([uploadPromise, createPromise]);
  assert(!uploadResponse.waitError, "Product image upload request was not observed: " + uploadResponse.waitError);
  assert(!createResponse.waitError, "Product creation request was not observed: " + createResponse.waitError);
  assert(uploadResponse.status() === 201, `Product image upload returned HTTP ${uploadResponse.status()}.`);
  assert(createResponse.status() === 201, `Product creation returned HTTP ${createResponse.status()}.`);
  const createdProduct = await createResponse.json();
  // Verify admin catalogue pagination when the seeded catalogue spans multiple pages.
  const nextProductPage = adminPage.locator(".admin-list-panel button[data-action='admin-products-page'][data-page='1']");
  if (await nextProductPage.count()) {
    assert(!(await nextProductPage.isDisabled()), "The next catalogue page is disabled despite a second page being present.");
    await nextProductPage.click();
    await adminPage.locator(".admin-list-panel .admin-table-foot").getByText(/16–/).waitFor({ state: "visible" });
    await adminPage.locator(".admin-list-panel button[data-action='admin-products-page'][data-page='0']").click();
    await adminPage.locator(".admin-list-panel .admin-table-foot").getByText(/1–15/).waitFor({ state: "visible" });
  }
  assert(createdProduct.id === qaSku && createdProduct.stock === 7 && createdProduct.featured && createdProduct.newArrival,
    "The created product did not preserve its submitted fields.");
  assert(createdProduct.specs?.Processor === "QA Core i7" && createdProduct.specs?.RAM === "16 GB" && createdProduct.availability === "in_stock", "Structured product fields were not persisted.");
  assert(createdProduct.warrantyText === "QA warranty wording" && createdProduct.deliveryText === "QA delivery wording", "Customer-facing product terms were not persisted.");
  assert(createdProduct.image.startsWith("/uploads/"), "The created product did not reference the uploaded image.");
  const uploadedImageResponse = await adminPage.request.get(browserUrl + createdProduct.image);
  assert(uploadedImageResponse.status() === 200, "The uploaded product image could not be served back.");
  assert(uploadedImageResponse.headers()["content-type"]?.includes("image/png"), "The uploaded image was not served as PNG.");
  const imageDecoded = await adminPage.evaluate(url => new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth === 2 && image.naturalHeight === 2);
    image.onerror = () => resolve(false);
    image.src = url;
  }), createdProduct.image);
  assert(imageDecoded, "The uploaded PNG could not be decoded by the browser.");

  // Search and edit the saved listing; verify the updated value through the actual API response.
  await adminPage.locator("#admin-search").fill(qaSku);
  const qaRow = adminPage.locator(".admin-list-panel tbody tr").filter({ hasText: qaSku });
  await qaRow.waitFor({ state: "visible" });
  await qaRow.locator('button[data-action="admin-edit"]').click();
  const editForm = adminPage.locator("#admin-product-form");
  await editForm.locator('input[name="en"]').fill("QA Product Updated");
  await editForm.locator('input[name="price"]').fill("44.50");
  const editFormValidity = await editForm.evaluate(form => ({ valid: form.checkValidity(), image: form.elements.namedItem("image").value }));
  assert(editFormValidity.valid, "Existing uploaded image path invalidated the edit form: " + JSON.stringify(editFormValidity));
  assert(editFormValidity.image.startsWith("/uploads/"), "The edit form did not retain the uploaded image path.");
  const updatePromise = adminPage.waitForResponse(response =>
    response.url().endsWith("/api/admin/products/" + qaSku) && response.request().method() === "PUT"
  );
  await editForm.locator('button[data-action="admin-product-save"]').click();
  const updateResponse = await updatePromise;
  assert(updateResponse.status() === 200, `Product update returned HTTP ${updateResponse.status()}.`);
  assert((await updateResponse.json()).price === 44.5, "The edited product price was not persisted.");

  // Archive hides it from the public catalogue; Restore makes it visible again.
  const productRow = adminPage.locator(".admin-list-panel tbody tr").filter({ hasText: qaSku });
  const archivePromise = adminPage.waitForResponse(response =>
    response.url().endsWith("/api/admin/products/" + qaSku) && response.request().method() === "PUT"
  );
  await productRow.locator('button[data-action="admin-toggle-status"]').click();
  const archiveResponse = await archivePromise;
  assert(archiveResponse.status() === 200, `Product archive returned HTTP ${archiveResponse.status()}.`);
  let publicProducts = await adminPage.evaluate(async () => (await fetch("/api/products")).json());
  assert(!publicProducts.some(product => product.id === qaSku), "An archived product remained visible in the public catalogue.");

  const restorePromise = adminPage.waitForResponse(response =>
    response.url().endsWith("/api/admin/products/" + qaSku) && response.request().method() === "PUT"
  );
  await adminPage.locator(".admin-list-panel tbody tr").filter({ hasText: qaSku })
    .locator('button[data-action="admin-toggle-status"]').click();
  const restoreResponse = await restorePromise;
  assert(restoreResponse.status() === 200, `Product restore returned HTTP ${restoreResponse.status()}.`);
  publicProducts = await adminPage.evaluate(async () => (await fetch("/api/products")).json());
  assert(publicProducts.some(product => product.id === qaSku), "A restored product did not return to the public catalogue.");

  // Permanent deletion is explicit and must remove the product from both admin and public APIs.
  adminPage.once("dialog", dialog => dialog.accept());
  const deletePromise = adminPage.waitForResponse(response =>
    response.url().endsWith("/api/admin/products/" + qaSku) && response.request().method() === "DELETE"
  );
  await adminPage.locator(".admin-list-panel tbody tr").filter({ hasText: qaSku })
    .locator('button[data-action="admin-delete"]').click();
  const deleteResponse = await deletePromise;
  assert(deleteResponse.status() === 200, `Product deletion returned HTTP ${deleteResponse.status()}.`);
  const auditEntries = await adminPage.evaluate(async () => {
    const response = await fetch("/api/admin/audit-log?limit=100");
    return { status: response.status, entries: await response.json() };
  });
  assert(auditEntries.status === 200, "The admin audit-log endpoint did not return HTTP 200.");
  assert(auditEntries.entries.some(entry => entry.action === "product.create" && entry.entityId === qaSku),
    "The audit history did not record product creation.");
  assert(auditEntries.entries.some(entry => entry.action === "product.update" && entry.entityId === qaSku),
    "The audit history did not record product updates.");
  assert(auditEntries.entries.some(entry => entry.action === "product.delete" && entry.entityId === qaSku),
    "The audit history did not record product deletion.");
  assert(auditEntries.entries.some(entry => entry.action === "quote.note" && entry.entityId === requestId),
    "The audit history did not record the staff-only quote note.");
  await adminPage.locator(".admin-audit-panel").waitFor({ state: "visible" });
  assert(await adminPage.locator(".admin-audit-panel").getByText("product.create", { exact: true }).count() > 0,
    "The admin activity panel did not render recorded audit history.");
  publicProducts = await adminPage.evaluate(async () => (await fetch("/api/products")).json());
  assert(!publicProducts.some(product => product.id === qaSku), "A deleted product remained in the public catalogue.");
  const removedImageResponse = await adminPage.request.get(browserUrl + createdProduct.image);
  assert(removedImageResponse.status() === 404, "Deleting the last product reference did not remove its uploaded image.");

  await adminPage.locator("button[data-action='admin-logout']").click();
  await adminPage.locator("#admin-login-form").waitFor({ state: "visible", timeout: 10000 });
  assert(pageErrors.length === 0, `Browser JavaScript errors: ${pageErrors.join(" | ")}`);
  console.log(
    `Full browser journey passed: catalogue → product detail → persistent cart → required-field validation → quote ${quote.reference} → admin search → status update → logout.`
  );
} finally {
  await browser.close();
}
