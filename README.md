# TileVista
<<<<<<< HEAD

TileVista is a premium tile catalogue and sample-request web project for the Advanced Application Development and Deployment assignment.

## Connected features

- Responsive single-page frontend
- Collection search and category filtering
- Persistent sample basket and quantity controls
- Room previews and a tile calculator with a 10% waste allowance
- Sample request submission to FastAPI + SQLite
- Contact inquiry submission to FastAPI + SQLite
- Open-Meteo live weather API integration (no API key required)
- Collection counts using native HTML meters
- Frontend password policy/security demonstration
- GitHub Actions validation workflow

## Run locally

From the repository root, use Python 3.10 or later.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
python3 -m uvicorn main:app --reload --port 8000
```

Open http://127.0.0.1:8000 to use the site and API together. The root application stores submissions in tilevista.db. The alternative backend/main.py entry point uses its own database.

The room previews and material textures are AI-generated illustrations. Verify product names, specifications and imagery against supplier records before publishing.

## Room demo

Open [Demo](http://127.0.0.1:8000/#demo), choose a photo up to 20 MB or select an inspiration room. Camera access depends on the device. The browser keeps the photo in memory and downloads roughly 15 MB of model and runtime assets on first use. No photo is included in a sample request.

The demo estimates room type from detected objects and ranks the six finishes by room, surface, brightness and colour temperature. Visitors can correct the surface with Paint and Erase. Changing the surface or room resets brush edits. Scale and perspective are approximate. Facades may include windows and doors.

### Model and deployment

Automatic detection is for research and evaluation in this assignment. The bundled [Xenova ONNX conversion](https://huggingface.co/Xenova/segformer-b0-finetuned-ade-512-512) of NVIDIA SegFormer B0 uses ADE20K labels. See [NVIDIA's licence](assets/vision/SEGFORMER-LICENSE.txt), section 3.3. The browser runtime is [ONNX Runtime Web 1.22.0](assets/vision/ORT-LICENSE.txt).

Before commercial use, replace the model with one licensed for that use or set `data-detection="disabled"` on the Demo section and exclude `assets/vision/` from the deployment. Manual painting and palette matching still work in that mode.

## Assignment mapping

- Module 1: `docs/Module_1_TileVista_SRS.docx`
- Module 2: `docs/Module_2_TileVista_Free_API.docx`
- Module 3: `docs/Module_3_TileVista_Password_Security.docx`
- Module 4: `docs/Module_4_TileVista_GitHub_CICD.docx`
- Module 5: intentionally excluded
- Module 6: `docs/Module_6_TileVista_Project.docx`

## Important security note

The browser password section only demonstrates password-policy evaluation. Do not store real passwords in browser storage. Real authentication should use HTTPS, a server-side password-hashing library such as Argon2id, secure sessions/tokens, rate limiting, and a production database.
=======
A digital platform offering luxury architectural tiles, including premium ceramic, porcelain, marble, and designer surfaces inspired by contemporary international architecture.
>>>>>>> origin/main
