import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// Automatically clean up DOM after each test. This is needed because the project
// uses Vitest with globals: false, which prevents @testing-library/react from
// automatically registering its own afterEach hook. Without this, DOM from one
// test can bleed into the next test. Note: cleanup() is a no-op when there's no
// DOM/render tree present, so it's safe to call from test files that don't render.
afterEach(() => {
  cleanup();
});
