const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "www");
const rootVendorDir = path.join(root, "vendor");
const wwwVendorDir = path.join(outDir, "vendor");
const files = ["index.html", "styles.css", "app.js"];

fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(rootVendorDir, { recursive: true });
fs.mkdirSync(wwwVendorDir, { recursive: true });

for (const file of files) {
  fs.copyFileSync(path.join(root, file), path.join(outDir, file));
}

const jspdfSrc = path.join(root, "node_modules", "jspdf", "dist", "jspdf.umd.min.js");
if (fs.existsSync(jspdfSrc)) {
  fs.copyFileSync(jspdfSrc, path.join(rootVendorDir, "jspdf.umd.min.js"));
  fs.copyFileSync(jspdfSrc, path.join(wwwVendorDir, "jspdf.umd.min.js"));
}

console.log("Prepared web assets and vendor/jspdf.umd.min.js");
