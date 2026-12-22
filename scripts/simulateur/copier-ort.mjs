// Copie le moteur de calcul du détourage (onnxruntime-web, fichier WebAssembly) dans public/, pour qu'il soit servi
// par le site lui-même (aucun service tiers). Lancé automatiquement avant « npm run dev » et « npm run build ».
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const fichier = "ort-wasm-simd-threaded.wasm";
const dossier = join(racine, "public", "modeles", "ort");
mkdirSync(dossier, { recursive: true });
copyFileSync(join(racine, "node_modules", "onnxruntime-web", "dist", fichier), join(dossier, fichier));
