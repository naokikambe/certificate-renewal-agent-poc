const inputLabels = { file: "ファイル入力", text: "テキスト入力" };
import { inspectFixture } from "./fixtures.js";

export function bindIntake(form, { action, onComplete, clearCompletion }) {
  const mode = form.querySelector("select");
  const fields = Array.from(form.querySelectorAll("fieldset"));
  const verify = form.querySelector('[type="submit"]');
  const status = form.querySelector('[role="status"]');
  const results = form.querySelector(".checks");
  let revision = 0;
  let verified;

  function resetVerification() {
    revision += 1;
    verified = undefined;
    action.disabled = true;
    verify.disabled = false;
    status.textContent = "";
    status.className = "status";
    results.replaceChildren();
    clearCompletion();
  }

  function selectMode() {
    for (const field of fields) {
      field.hidden = field.dataset.mode !== mode.value;
      field.disabled = field.hidden;
    }
    resetVerification();
  }

  function addResult(name, message, data) {
    const item = document.createElement("li");
    item.textContent = `${name} — ${message}`;
    if (data) {
      for (const [label, hash] of [
        ["入力の SHA-256", data.actualSha256],
        ["期待する SHA-256", data.sha256],
      ]) {
        const line = document.createElement("div");
        const code = document.createElement("code");
        code.textContent = hash;
        line.append(`${label} `, code);
        item.append(line);
      }
    }
    results.append(item);
  }

  form.reset();
  selectMode();
  mode.addEventListener("change", selectMode);
  for (const field of fields) field.addEventListener("input", resetVerification);

  form.addEventListener("submit", async event => {
    event.preventDefault();
    resetVerification();
    const current = revision;
    const source = inputLabels[mode.value];
    const active = fields.find(field => !field.disabled);
    const inputs = Array.from(active.querySelectorAll("[data-fixture]"));
    verify.disabled = true;

    const checks = await Promise.all(inputs.map(async input => {
      const value = input.type === "file" ? input.files[0] : input.value;
      if (!value) return { name: input.dataset.filename, message: "入力してください。" };
      if (value instanceof File && value.size > 65536) {
        return { name: input.dataset.filename, message: "ファイルは64 KiB以下にしてください。" };
      }
      try {
        const data = await inspectFixture(
          input.dataset.fixture,
          value instanceof File ? await value.arrayBuffer() : value
        );
        return {
          name: data.file,
          message: data.valid ? "照合一致" : "内容または SHA-256 が一致しません。",
          data,
        };
      } catch {
        return { name: input.dataset.filename, message: "読み取りまたは SHA-256 の計算に失敗しました。" };
      }
    }));

    if (current !== revision) return;
    verify.disabled = false;
    for (const check of checks) addResult(check.name, check.message, check.data);
    if (checks.every(check => check.data?.valid)) {
      verified = source;
      action.disabled = false;
      status.classList.add("success");
      status.textContent = `検証成功（${source}）`;
    } else {
      status.classList.add("error");
      status.textContent = `検証エラー（${source}）`;
    }
  });

  action.addEventListener("click", async () => {
    if (!verified) return;
    const current = revision;
    const source = verified;
    action.disabled = true;
    try {
      await onComplete(source, () => current === revision);
    } catch {
      if (current !== revision) return;
      status.className = "status error";
      status.textContent = "処理に失敗しました。もう一度お試しください。";
      action.disabled = false;
    }
  });
}
