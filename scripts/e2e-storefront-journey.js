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
const expectedProduct = catalogue[0];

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
  await page.goto(browserUrl, { waitUntil: "domcontentloaded" });
  const firstProduct = page.locator(".product-card a.product-title-link").first();
  await firstProduct.waitFor({ state: "visible", timeout: 20000 });

  // Compare products and exercise catalogue discovery controls.
  await page.locator(".nexio-compare-toggle").first().waitFor({ state: "visible" });
  await page.locator(".nexio-compare-toggle").nth(0).click();
  await page.locator(".nexio-compare-toggle").nth(1).click();
  await page.locator("#nexio-compare-dock").waitFor({ state: "visible" });
  await page.locator(".nexio-compare-open").click();
  await page.locator("#nexio-compare-overlay").waitFor({ state: "visible" });
  assert(await page.locator("#nexio-compare-overlay .nexio-compare-product").count() === 2,
    "The comparison view did not show both selected products.");
  await page.locator(".nexio-compare-close").click();
  await page.locator("#catalog-brand").selectOption({ label: "Lenovo" }).catch(() => {});
  await page.locator("#catalog-brand").selectOption("all");
  await firstProduct.click();
  await page.locator(".product-purchase-panel button[data-action='add']").waitFor({ state: "visible" });
  assert((await page.locator(".product-brand").textContent())?.trim() === expectedProduct.brand,
    "The product page did not open the expected catalogue item.");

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
