#!/usr/bin/env bash
# Installe (ou met à jour) le service de détourage dans ~/detourage, sans droits administrateur.
# À lancer en tant qu'utilisateur refit, depuis le dossier du site : bash services/detourage/installer.sh
set -euo pipefail

CIBLE="$HOME/detourage"
SOURCE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$CIBLE"

# uv : installe Python et les bibliothèques dans le dossier du service, sans toucher au système
if [ ! -x "$CIBLE/bin/uv" ]; then
  curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$CIBLE/bin" INSTALLER_NO_MODIFY_PATH=1 sh
fi
UV="$CIBLE/bin/uv"
[ -d "$CIBLE/.venv" ] || "$UV" venv -q --python 3.13 "$CIBLE/.venv"
"$UV" pip install -q --python "$CIBLE/.venv" torch torchvision --index-url https://download.pytorch.org/whl/cpu
"$UV" pip install -q --python "$CIBLE/.venv" -r "$SOURCE/requirements.txt"

cp "$SOURCE/detourer.py" "$SOURCE/serveur.py" "$CIBLE/"

# Téléchargement des modèles (une seule fois, ~1,2 Go) pour un démarrage rapide du service
HF_HOME="$CIBLE/hf" HF_HUB_DISABLE_TELEMETRY=1 "$CIBLE/.venv/bin/python" - <<'EOF'
from huggingface_hub import snapshot_download
for m in ("IDEA-Research/grounding-dino-base", "facebook/sam2.1-hiera-base-plus"):
    snapshot_download(m)
    print("modèle prêt :", m)
EOF
echo "Service installé dans $CIBLE. Redémarrage : sudo systemctl restart refit-detourage"
