/**
 * Chromium as the e2e suite and the store images (`brand/play`) launch it: the build at CHROMIUM_PATH where one is given, else
 * Playwright's own, and the map drawn in software (SwiftShader), as a machine without a GPU must.
 */
const path = process.env['CHROMIUM_PATH'];
export const CHROMIUM_LAUNCH = {
  ...(path ? { executablePath: path } : {}),
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
};
