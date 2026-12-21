import { defineConfig } from "vitest/config";

// Unit tests for the browser modules in Scripts/ (npm run test:js). happy-dom has no
// layout engine, so tests stub element geometry (offsetWidth, getBoundingClientRect).
export default defineConfig({
    test: {
        environment: "happy-dom",
        include: ["Scripts/tests/**/*.test.ts"],
        restoreMocks: true,
    },
});
