const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

// Expand source paths consistently on Windows and in the Linux container.
function sources(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) return sources(file);
        return file.endsWith(".js") ? [file] : [];
    });
}

fs.rmSync(path.join(__dirname, "..", "build"), { recursive: true, force: true });
esbuild.buildSync({
    entryPoints: sources("src"),
    platform: "node",
    format: "cjs",
    outdir: "build",
    outbase: "src"
});
