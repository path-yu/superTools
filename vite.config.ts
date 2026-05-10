import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
	plugins: [react()],
	root: "src/mainview",
	build: {
		outDir: "../../dist",
		emptyOutDir: true,
		rollupOptions:{
			input: {
				main: "src/mainview/index.html",
				screenshot: "src/mainview/screenshot.html",
			},
		}
	},
	server: {
		port: 5173,
		strictPort: true,
	},
});
