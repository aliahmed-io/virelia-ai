import { createScannerServer } from "../../scanner/server.mjs";

if (process.env.FH_SYNTHETIC_E2E !== "1") throw new Error("The simulated scanner is only for test fixtures.");
createScannerServer({
  token: process.env.DOCUMENT_SCANNER_TOKEN,
  scan: async (bytes) => {
    if (bytes.includes("FH-SCANNER-TEST-UNAVAILABLE")) return "unavailable";
    if (bytes.includes("FH-SCANNER-TEST-INFECTED")) return "infected";
    return "clean";
  },
}).listen(Number(process.env.FH_TEST_SCANNER_PORT ?? 33091), "127.0.0.1");
