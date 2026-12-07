// Nén dist/ thành release/swt302-slr-harvester-v<version>.zip, bên trong là thư mục swt302-slr-harvester/ (chọn thư mục này khi Load unpacked).
import AdmZip from "adm-zip";
import { mkdirSync, readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const manifest = JSON.parse(readFileSync("dist/manifest.json", "utf8"));
if (manifest.version !== version) {
  console.error(`Lệch phiên bản: package.json ${version}, manifest ${manifest.version}`);
  process.exit(1);
}
mkdirSync("release", { recursive: true });
const zip = new AdmZip();
zip.addLocalFolder("dist", "swt302-slr-harvester");
const out = `release/swt302-slr-harvester-v${version}.zip`;
zip.writeZip(out);
console.log(out);
