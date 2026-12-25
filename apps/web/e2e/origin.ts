/** Where the suite's server listens: 5184, or E2E_PORT, so that a second run on the machine serves on its own. */
export const E2E_PORT = Number(process.env['E2E_PORT'] ?? 5184);
export const E2E_ORIGIN = `http://localhost:${E2E_PORT}`;
