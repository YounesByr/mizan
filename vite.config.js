import { defineConfig } from 'vite';

// Adapted from NovaWork's vite.config.js. The source lives in assets/src and
// builds to assets/dist with a manifest that PHP reads to enqueue the hashed
// files. assets/dist is committed, so `git pull` alone updates the plugin.
// The dev server runs on :5176, beside NovaWork's :5175.
export default defineConfig( {
	root: 'assets/src',
	base: './',
	publicDir: false,
	build: {
		outDir: '../dist',
		emptyOutDir: true,
		manifest: 'manifest.json',
		sourcemap: false,
		rolldownOptions: {
			input: {
				app: 'assets/src/js/app.js',
			},
		},
	},
	server: {
		port: 5176,
		strictPort: true,
		cors: true,
		origin: 'http://localhost:5176',
	},
} );
