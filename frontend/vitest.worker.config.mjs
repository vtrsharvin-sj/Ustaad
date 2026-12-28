import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import cfg from './e2e-ustaad/playwright.config.mjs';
export default defineConfig({test:{
  include:['src/__tests__/ngspice-interactive.test.ts'],
  browser:{ enabled:true, headless:true, provider:playwright({launch:cfg.launchOptions}), instances:[{browser:'chromium'}] }
}});
