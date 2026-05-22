// ABOUT: jsdom setup for client hook tests.
// ABOUT: Extends Vitest with @testing-library/jest-dom DOM matchers and wires up cleanup.

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  cleanup();
});
