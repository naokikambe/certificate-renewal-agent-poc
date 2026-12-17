const fixtures = {
  awsCsr: {
    file: "dummy.csr",
    expectedText: "POC-ONLY: NOT A REAL CSR\nexample.invalid\n",
    sha256: "5bbed40218f4ea8c3ac626bc6a01f12e64c2e05955dc8cd14f6db4ae450d0816",
  },
  awsServer: {
    file: "dummy.crt",
    id: "AWS-SERVER",
    expectedText: "POC-ONLY: NOT A REAL CERTIFICATE\nexample.invalid\n",
    sha256: "89a17e635335a7e1526cd7a6f41007986192ac068585b7080ed9ec451711c375",
  },
  csr: {
    file: "server.csr",
    type: "CSR",
    id: "POC-CSR-001",
    sha256: "d0cc46b3c51f36f681a82c9aa1213163d4f24b2f15667a0920ef3c63264d8e3f",
  },
  server: {
    file: "server.crt",
    type: "SERVER-CERTIFICATE",
    id: "POC-SERVER-001",
    sha256: "8682e2857cb2b320a2c981632ae4fcb876c9082da239d06b5fd2a8d4feaa8207",
  },
  chain: {
    file: "chain.crt",
    type: "INTERMEDIATE-CA-CERTIFICATE",
    id: "POC-CHAIN-001",
    sha256: "a8b4a29bf483a2233224d6b426f72dddf57dcb8f5bdfb498b59f3f32b60a7226",
  },
};

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const encoder = new TextEncoder();

export async function inspectFixture(key, source) {
  const expected = fixtures[key];
  const bytes = typeof source === "string" ? encoder.encode(source) : source;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");

  let text;
  try {
    text = decoder.decode(bytes);
  } catch {
    return { ...expected, actualSha256: sha256, valid: false };
  }

  const expectedText = expected.expectedText ?? [
    "PoC / Simulation Only",
    `TYPE=${expected.type}`,
    "DOMAIN=example.test",
    `ID=${expected.id}`,
    "",
  ].join("\n");

  return {
    ...expected,
    actualSha256: sha256,
    text,
    valid: text === expectedText && sha256 === expected.sha256,
  };
}

export async function loadFixture(key, link) {
  const response = await fetch(link.href, { credentials: "omit", redirect: "error" });
  if (!response.ok) throw new Error("Fixture unavailable");
  const result = await inspectFixture(key, await response.arrayBuffer());
  if (!result.valid) throw new Error("Fixture verification failed");
  return result;
}
