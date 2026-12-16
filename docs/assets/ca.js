import { loadFixture } from "./fixtures.js";
import { bindIntake } from "./intake.js";

const issued = document.querySelector("#issue-result");
const preview = document.querySelector("#certificate-preview");
bindIntake(document.querySelector("#csr-form"), {
  action: document.querySelector("#issue"),
  clearCompletion: () => {
    issued.hidden = true;
    preview.open = false;
  },
  onComplete: async (source, isCurrent) => {
    const links = Array.from(issued.querySelectorAll("a[download]"));
    const certificates = await Promise.all(links.map(link => loadFixture(link.dataset.fixture, link)));
    if (!isCurrent()) return;

    for (const certificate of certificates) {
      document.getElementById(`preview-${certificate.id}`).value = certificate.text;
      document.getElementById(`hash-${certificate.id}`).textContent = certificate.actualSha256;
    }
    document.querySelector("#issue-source").textContent = source;
    issued.hidden = false;
    issued.focus();
  },
});
