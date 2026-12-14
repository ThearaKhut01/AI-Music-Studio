import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const destDir = path.join(root, 'public', 'mediapipe', 'wasm');

if (!fs.existsSync(srcDir)) {
  console.warn('[sync:wasm] MediaPipe WASM directory not found:', srcDir);
  process.exit(0);
}

fs.mkdirSync(destDir, { recursive: true });
for (const entry of fs.readdirSync(srcDir)) {
  const srcFile = path.join(srcDir, entry);
  const destFile = path.join(destDir, entry);
  if (fs.statSync(srcFile).isFile()) {
    fs.copyFileSync(srcFile, destFile);
  }
}
console.log('[sync:wasm] Synced MediaPipe WASM assets to public/mediapipe/wasm');
