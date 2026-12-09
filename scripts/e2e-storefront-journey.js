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
  await adminPage.locator(".admin-requests-panel").waitFor({ state: "visible", timeout: 15000 }).catch(async error => {
    const loginError = await adminPage.locator("#admin-login-error").textContent().catch(() => "");
    const bodyText = await adminPage.locator("body").innerText().catch(() => "");
    throw new Error("Admin login did not open the workspace. Login message: " + loginError + ". Page: " + bodyText.slice(0, 1200) + ". " + error.message);
  });

  await adminPage.locator("#admin-request-search-form").waitFor({ state: "visible" });

  // Admin finds and manages the exact customer request.
  await adminPage.locator("#admin-request-search-form").waitFor({ state: "visible" });

  await adminPage.locator("#admin-request-search-form input[name='q']").fill(customerEmail);
  await adminPage.locator("#admin-request-search-form button[type='submit']").click();

  const requestRow = adminPage.locator(".admin-requests-panel tbody tr").filter({ hasText: customerEmail });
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
  await adminPage.locator("#admin-request-filter").selectOption("contacted");
  const filteredRow = adminPage.locator(".admin-requests-panel tbody tr").filter({ hasText: customerEmail });
  await filteredRow.waitFor({ state: "visible" });
  assert(await filteredRow.locator("select[data-request-status]").inputValue() === "contacted",
    "The quote status did not persist as Contacted after filtering.");

  await adminPage.locator("button[data-action='admin-logout']").click();
  await adminPage.locator("#admin-login-form").waitFor({ state: "visible", timeout: 10000 });
  assert(pageErrors.length === 0, `Browser JavaScript errors: ${pageErrors.join(" | ")}`);
  console.log(
    `Full browser journey passed: catalogue → product detail → persistent cart → required-field validation → quote ${quote.reference} → admin search → status update → logout.`
  );
} finally {
  await browser.close();
}
