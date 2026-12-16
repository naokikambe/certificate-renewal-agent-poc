import { loadFixture } from "./fixtures.js";
import { bindIntake } from "./intake.js";

const generate = document.querySelector("#generate");
const csrStatus = document.querySelector("#csr-status");
const csrResult = document.querySelector("#csr-result");
const csrDownload = document.querySelector("#csr-download");

generate.disabled = false;
generate.addEventListener("click", async () => {
  generate.disabled = true;
  csrResult.hidden = true;
  csrStatus.className = "status";
  csrStatus.textContent = "CSR を生成しています。";
  try {
    const csr = await loadFixture("csr", csrDownload);
    document.querySelector("#csr-content").value = csr.text;
    document.querySelector("#csr-hash").textContent = csr.actualSha256;
    csrResult.hidden = false;
    csrStatus.classList.add("success");
    csrStatus.textContent = "ダミー CSR を生成しました。";
  } catch {
    csrStatus.classList.add("error");
    csrStatus.textContent = "CSR の生成に失敗しました。もう一度お試しください。";
  } finally {
    generate.disabled = false;
  }
});

const applied = document.querySelector("#apply-result");
bindIntake(document.querySelector("#cert-form"), {
  action: document.querySelector("#apply"),
  clearCompletion: () => {
    applied.hidden = true;
  },
  onComplete: source => {
    document.querySelector("#apply-source").textContent = source;
    applied.hidden = false;
    applied.focus();
  },
});
