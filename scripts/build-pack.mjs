import { saveMap, presets } from '../src/node.js';
for (const [name, p] of Object.entries(presets)) {
  await saveMap({ region: name, width: 1920, height: 1080 }, `${new URL("../pack/", import.meta.url).pathname}${name}.jpg`);
  process.stdout.write(name + ' ');
}
