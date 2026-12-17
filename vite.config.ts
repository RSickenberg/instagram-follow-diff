import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

// Relative base so the build works under https://<user>.github.io/<repo>/
export default defineConfig({ base: './', plugins: [tailwindcss()] });
