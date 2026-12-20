// Boshqa restoran uchun exe: package.json'ni "generic" brendga o‘tkazadi (faqat CI'da, yig‘ishdan oldin).
// Ishlatish: node scripts/brand.mjs generic <github-owner>/<repo>
import fs from "node:fs";

const [brand, repo] = process.argv.slice(2);
if (brand !== "generic" || !repo?.includes("/")) {
  console.error("node scripts/brand.mjs generic owner/repo");
  process.exit(1);
}
const [owner, name] = repo.split("/");
const p = JSON.parse(fs.readFileSync("package.json", "utf8"));
p.name = "restoran-kassa";
p.productName = "Restoran Kassa";
p.description = "Restoran Kassa — sensorli kassa dasturi";
p.brand = "generic";
Object.assign(p.build, {
  appId: "uz.v57.restoran-kassa",
  productName: "Restoran Kassa",
  artifactName: "Restoran-Kassa.${ext}",
});
p.build.win.icon = "build/icon-generic.ico";
p.build.nsis.shortcutName = "Restoran Kassa";
p.build.publish = [{ provider: "github", owner, repo: name, releaseType: "release" }];
fs.writeFileSync("package.json", JSON.stringify(p, null, 2) + "\n");
console.log(`brend: generic → ${owner}/${name}`);
