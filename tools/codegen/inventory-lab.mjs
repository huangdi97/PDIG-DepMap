import {readFileSync, writeFileSync} from "node:fs";
const src = JSON.parse(readFileSync("spec/ui-vnext/inventory-lab.json","utf8"));
const presets = Object.entries(src.presets).flatMap(([group, list]) => list.map((name, i) => ({
  group, name, glyph: name.slice(0, /^[A-Za-z]/.test(name) ? 2 : 1), tint: i % 6
})));
const forms = src.forms.map(([id,title,scope,fields]) => ({id,title,scope,fields}));
for (const file of ["android/app/src/inventory/assets/inventory.json","ios/Sources/PDIGApp/InventoryLab/inventory.json","harmony/entry/src/main/resources/rawfile/inventory.json"]) {
  const text = JSON.stringify({...src, forms: file.startsWith("android/") ? src.forms : forms, presets}) + "\n";
  if(process.argv.includes("--verify")) {
    if (readFileSync(file,"utf8").replaceAll("\r\n","\n") !== text) throw Error(file);
  } else {
    const {mkdirSync} = await import("node:fs");
    mkdirSync(file.slice(0,file.lastIndexOf("/")),{recursive:true});
    writeFileSync(file,text);
  }
}
