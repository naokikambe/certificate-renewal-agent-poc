const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { performance } = require("node:perf_hooks");
const { chromium } = require("playwright");

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const awsCsrHash = "5bbed40218f4ea8c3ac626bc6a01f12e64c2e05955dc8cd14f6db4ae450d0816";
const serverHash = "89a17e635335a7e1526cd7a6f41007986192ac068585b7080ed9ec451711c375";
const legacyCsr = "PoC / Simulation Only\nTYPE=CSR\nDOMAIN=example.test\nID=POC-CSR-001\n";

async function measure(stage, operation) {
  const start = new Date().toISOString();
  const clock = performance.now();
  const result = await operation();
  console.log("POC_STEP " + JSON.stringify({stage, start, end: new Date().toISOString(),
    milliseconds: Math.round(performance.now() - clock), interventions: 0}));
  return result;
}

async function submitCsr(page, csr) {
  await page.locator("#csr-text").fill(csr);
  assert.equal(await page.locator("#csr-text").inputValue(), csr);
  await page.getByRole("button", { name: "CSR を検証する" }).click();
}

async function main() {
  const site = new URL(process.env.POC_SITE_URL);
  const bytes = Buffer.from(process.env.POC_AWS_CSR_BASE64, "base64");
  assert.equal(bytes.toString("base64"), process.env.POC_AWS_CSR_BASE64);
  assert.equal(digest(bytes), awsCsrHash);

  const browser = await chromium.launch(process.env.POC_CHROME ? {executablePath: process.env.POC_CHROME} : {});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15_000);
    const awsUrl = new URL("ca/aws/", site).href;
    await measure("csr_handoff", async () => {
      const response = await page.goto(awsUrl);
      assert.equal(response?.status(), 200);
      assert.equal(page.url(), awsUrl);
      await page.getByText("AWS 互換モード", { exact: false }).first().waitFor();
      await submitCsr(page, bytes.toString("utf8"));
      await page.getByText("検証成功（テキスト入力）", {exact: true}).waitFor();
      assert.deepEqual(await page.locator(".checks code").allTextContents(), [awsCsrHash, awsCsrHash]);
    });

    await measure("ca_issue", async () => {
      await page.getByRole("button", { name: "証明書を発行する" }).click();
      await page.getByRole("heading", { name: "証明書の発行完了" }).waitFor();
      assert.equal(await page.locator("#issue-source").textContent(), "テキスト入力");
      assert.deepEqual(await page.locator("#issue-result a[download]").evaluateAll(links => links.map(link => link.download)), ["dummy.crt"]);
    });

    await measure("certificate_retrieval", async () => {
      await page.getByText("証明書のテキストを表示", {exact: true}).click();
      const text = await page.getByLabel("サーバー証明書の内容").inputValue();
      const certificate = Buffer.from(text, "utf8");
      const hash = await page.locator("#hash-AWS-SERVER").textContent();
      assert.equal(hash, serverHash);
      assert.equal(digest(certificate), hash);
      console.log("POC_CERTIFICATE " + JSON.stringify({
        filename: "dummy.crt", encoding: "base64", data: certificate.toString("base64"), sha256: hash,
      }));
    });

    await measure("ca_regression", async () => {
      await submitCsr(page, bytes.toString("utf8").slice(0, -1));
      await page.getByText("検証エラー（テキスト入力）", {exact: true}).waitFor();
      assert.equal(await page.locator("#issue").isDisabled(), true);
      assert.equal(await page.locator("#issue-result").isHidden(), true);

      const legacyUrl = new URL("ca/", site).href;
      const response = await page.goto(legacyUrl);
      assert.equal(response?.status(), 200);
      assert.equal(page.url(), legacyUrl);
      await submitCsr(page, bytes.toString("utf8"));
      await page.getByText("検証エラー（テキスト入力）", {exact: true}).waitFor();
      await submitCsr(page, legacyCsr);
      await page.getByText("検証成功（テキスト入力）", {exact: true}).waitFor();
      await page.getByRole("button", {name: "証明書を発行する"}).click();
      await page.getByRole("heading", {name: "証明書の発行完了"}).waitFor();
      assert.deepEqual(await page.locator("#issue-result a[download]").evaluateAll(links => links.map(link => link.download)), ["server.crt", "chain.crt"]);
      assert.equal(await page.locator("#certificate-preview").getAttribute("open"), null);
      await page.getByText("証明書のテキストを表示", {exact: true}).click();
      for (const id of ["POC-SERVER-001", "POC-CHAIN-001"]) {
        const legacyData = Buffer.from(await page.locator("#preview-" + id).inputValue(), "utf8");
        assert.equal(await page.locator("#hash-" + id).textContent(), digest(legacyData));
      }
    });
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
