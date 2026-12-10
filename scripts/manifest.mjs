// Write src/manifest.json from the frames and loop videos that exist.
import { readdirSync, writeFileSync, existsSync } from "node:fs";
const order = ["c1", "c2", "c3", "c4"];
const clips = order.filter((id) => existsSync(`public/frames/${id}`)).map((id) => ({ id, n: readdirSync(`public/frames/${id}`).filter((f) => f.endsWith(".webp")).length }));
const loops = [1, 2, 3, 4, 5].filter((n) => existsSync(`public/loops/l${n}.mp4`));
writeFileSync("src/manifest.json", JSON.stringify({ clips, loops }, null, 2));
console.log(JSON.stringify({ clips, loops }));
