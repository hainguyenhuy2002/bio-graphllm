# Synergy Atlas

Bio-GraphLLM demo for exploring DSPI-predicted drug combinations across the five hospital PDO cancer contexts. Each context has an original SVG anatomy schematic and ranked combinations from the live DSPI checkpoint.

Run from the checkout:

```sh
python -m pip install -r requirements.txt
DSPI_UPSTREAM=http://127.0.0.1:8080 python -m uvicorn app:app --host 127.0.0.1 --port 4173
```

Open `http://127.0.0.1:4173/synergy-atlas/`. The browser's `/api/rankings` requests go to the local DSPI server, so no upstream settings or credentials need to be exposed to the browser. Restart the website when deploying source changes.

The app can also front the existing DSPI API when the website and API share an ngrok development domain. It serves the web interface, assets, and ranking query while streaming the existing public API routes through to DSPI on port 8080. Keep DSPI and the website as separate loopback upstreams.

PDO badges identify pairs in the supplied hospital slide or expansions of a listed four-drug colon regimen. Badges never affect sort order. Scores come directly from the XGBoost API and are based on synthetic assay labels. Gastric and biliary cohorts use proxies. The diagrams are anatomy schematics for research navigation.

## Deployment

On cluster43, `synergy-atlas` is a byobu window in the `dspi-api` session.
The public ngrok domain points to the web process on port 4173, which forwards the
established DSPI routes to port 8080. The demo is at
[Synergy Atlas](https://catalog-broiler-lunchbox.ngrok-free.dev/synergy-atlas/).

### Structure assets

The explorer requests up to 15 results for each cancer. Model results are ordered by score. Drug profiles link to PubChem or the NCI Drug Dictionary. The 2D chemical drawings are generated from PubChem SDF records and a connected DrugBank representation for oxaliplatin with `scripts/generate_molecules.py` (RDKit is needed only to regenerate those files). Antibody and antibody–drug conjugate figures are architecture schematics.
