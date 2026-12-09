import { chromium } from "playwright";
const baseUrl = process.env.NEXIO_TEST_URL || "http://127.0.0.1:4174";
const browser = await chromium.launch({headless:true});
const page = await browser.newPage();
try {
  await page.goto(baseUrl, {waitUntil:"domcontentloaded"});
  await page.locator(".product-card a.product-title-link").first().waitFor({state:"visible",timeout:20000});
  console.log("Storefront browser smoke test passed.");
} finally { await browser.close(); }
