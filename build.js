const { build } = require("esbuild");
const { dependencies } = require("./package.json");

const externals = Object.keys(dependencies || {});

build({
    entryPoints: ["customserver.js"],
    bundle: true,
    platform: "node",
    external: externals,

    outfile: "dist/server.js",
}).catch(() => process.exit(1));