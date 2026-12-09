const baseUrl = process.env.NEXIO_TEST_URL || "http://127.0.0.1:4174";
const email = "ci@example.com";
const password = "ci-test-password-long-enough-123";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(path, { method = "GET", cookie, csrf, body, headers = {} } = {}) {
  const requestHeaders = new Headers(headers);
  if (cookie) requestHeaders.set("cookie", cookie);
  if (csrf) requestHeaders.set("x-csrf-token", csrf);
  let payload = body;
  if (body && !(body instanceof FormData) && typeof body !== "string") {
    requestHeaders.set("content-type", "application/json");
    payload = JSON.stringify(body);
  }
  return fetch(new URL(path, baseUrl), { method, headers: requestHeaders, body: payload });
}

async function expectStatus(response, expected, label) {
  const detail = await response.text();
  assert(response.status === expected, `${label}: expected HTTP ${expected}, received ${response.status}: ${detail}`);
  return detail ? JSON.parse(detail) : null;
}

const unauthorised = await request("/api/admin/products");
await expectStatus(unauthorised, 401, "Admin API must reject anonymous users");

const login = await request("/api/auth/login", {
  method: "POST",
  body: { email, password },
  headers: { "x-forwarded-proto": "https" }
});
const loginData = await expectStatus(login, 200, "Admin login");
const setCookies = login.headers.getSetCookie?.() || [login.headers.get("set-cookie") || ""];
const sessionCookie = setCookies.map(value => value.split(";")[0]).find(value => value.startsWith("nexio.sid="));
assert(sessionCookie, "Login did not issue the admin session cookie");
assert(loginData.csrfToken, "Login did not issue a CSRF token");

const missingCsrf = await request("/api/admin/products", {
  method: "POST",
  cookie: sessionCookie,
  body: { id: "ci-no-csrf", brand: "CI", category: "computers", sq: "Test", en: "Test", price: 10, image: "https://example.com/test.png" }
});
await expectStatus(missingCsrf, 403, "Admin mutations must require CSRF protection");

const product = {
  id: "ci-regression-product",
  brand: "Nexio CI",
  category: "computers",
  sq: "Produkt testues",
  en: "Regression test product",
  price: 125,
  oldPrice: 150,
  image: "https://example.com/ci-product.png",
  stock: 4,
  featured: true,
  newArrival: false,
  status: "active",
  descriptionSq: "Test për CI",
  descriptionEn: "CI test"
};

const createdResponse = await request("/api/admin/products", {
  method: "POST",
  cookie: sessionCookie,
  csrf: loginData.csrfToken,
  body: product
});
await expectStatus(createdResponse, 201, "Create product");

const duplicateResponse = await request("/api/admin/products", {
  method: "POST",
  cookie: sessionCookie,
  csrf: loginData.csrfToken,
  body: product
});
await expectStatus(duplicateResponse, 409, "Duplicate SKU must be rejected");

const updatedResponse = await request("/api/admin/products/ci-regression-product", {
  method: "PUT",
  cookie: sessionCookie,
  csrf: loginData.csrfToken,
  body: { ...product, price: 119, oldPrice: 149 }
});
const updated = await expectStatus(updatedResponse, 200, "Update product");
assert(updated.price === 119 && updated.oldPrice === 149, "Updated product prices were not persisted");

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/pZsAAAAASUVORK5CYII=",
  "base64"
);
const form = new FormData();
form.append("image", new Blob([png], { type: "image/png" }), "ci-image.png");
const uploadResponse = await request("/api/admin/uploads", {
  method: "POST",
  cookie: sessionCookie,
  csrf: loginData.csrfToken,
  body: form
});
const uploaded = await expectStatus(uploadResponse, 201, "Upload a valid product image");
assert(/^\/uploads\/[a-f0-9-]+\.png$/.test(uploaded.url), "Upload did not return a safe generated image path");

const catalogueResponse = await request("/api/products");
const catalogue = await expectStatus(catalogueResponse, 200, "Public catalogue");
assert(catalogue.some(item => item.id === product.id && item.price === 119), "Created product is missing from the public catalogue");

const imageResponse = await request(uploaded.url);
assert(imageResponse.status === 200, "Uploaded product image is not publicly retrievable");

const deleteResponse = await request("/api/admin/products/ci-regression-product", {
  method: "DELETE",
  cookie: sessionCookie,
  csrf: loginData.csrfToken
});
await expectStatus(deleteResponse, 200, "Delete product");

const afterDeleteResponse = await request("/api/products");
const afterDelete = await expectStatus(afterDeleteResponse, 200, "Catalogue after product deletion");
assert(!afterDelete.some(item => item.id === product.id), "Deleted product remains in the public catalogue");

const logoutResponse = await request("/api/auth/logout", {
  method: "POST",
  cookie: sessionCookie,
  csrf: loginData.csrfToken
});
await expectStatus(logoutResponse, 200, "Admin logout");

const afterLogout = await request("/api/admin/products", { cookie: sessionCookie });
await expectStatus(afterLogout, 401, "Admin session must be invalid after logout");

console.log("Admin API regression smoke test passed: auth, CSRF, product CRUD, image upload, public catalogue and logout.");
