import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const destDir = path.join(rootDir, 'public', 'mediapipe', 'wasm');

const REQUIRED_FILES = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_module_internal.js',
  'vision_wasm_module_internal.wasm',
];

fs.mkdirSync(destDir, { recursive: true });

// Remove unused files such as mask_tracker_wasm_* to keep build output lean
for (const entry of fs.readdirSync(destDir)) {
  if (!REQUIRED_FILES.includes(entry)) {
    fs.rmSync(path.join(destDir, entry), { force: true, recursive: true });
  }
}

for (const filename of REQUIRED_FILES) {
  const from = path.join(srcDir, filename);
  const to = path.join(destDir, filename);
  if (!fs.existsSync(from)) {
    throw new Error(`Missing MediaPipe WASM file: ${from}`);
  }
  fs.copyFileSync(from, to);
}

console.log(`[stage-mediapipe] Staged ${REQUIRED_FILES.length} vision WASM files into public/mediapipe/wasm`);
