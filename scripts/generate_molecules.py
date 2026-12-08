"""Generate 2D SVGs from curated PubChem and DrugBank structures.

Install RDKit in a build environment and run this script from the checkout.
The website serves the generated SVGs and has no RDKit runtime dependency.
"""
from pathlib import Path
import json
import urllib.request

from rdkit import Chem
from rdkit.Chem import rdDepictor
from rdkit.Chem.Draw import rdMolDraw2D

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "public/assets/molecules"
IDENTIFIERS = json.loads(Path(__file__).with_name("molecule_ids.json").read_text())


def draw(name, cid):
    if name == "oxaliplatin":
        # DrugBank DB00526 depicts the coordinated complex. The PubChem
        # representation separates platinum and the two ligands.
        molecule = Chem.MolFromSmiles("O=C1O[Pt]2(N[C@@H]3CCCC[C@H]3N2)OC1=O")
        source = "DrugBank DB00526"
    else:
        endpoint = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/record/SDF?record_type=2d"
        with urllib.request.urlopen(endpoint, timeout=20) as response:
            record = response.read().decode()
        molecule = Chem.MolFromMolBlock(record.split("$$", 1)[0])
        source = f"PubChem CID {cid}"
    if molecule is None:
        raise ValueError(f"Could not parse the PubChem structure for {name}")
    rdDepictor.Compute2DCoords(molecule)
    Chem.WedgeMolBonds(molecule, molecule.GetConformer())
    drawing = rdMolDraw2D.MolDraw2DSVG(300, 180)
    options = drawing.drawOptions()
    options.clearBackground = False
    options.padding = 0.09
    options.bondLineWidth = 1.65
    drawing.DrawMolecule(molecule)
    drawing.FinishDrawing()
    svg = drawing.GetDrawingText().replace("svg:", "")
    title = name.replace("-", " ")
    svg = svg.replace("<!-- END OF HEADER -->", f"<title>{title}, {source}</title>")
    (DEST / f"{name}.svg").write_text(svg)


if __name__ == "__main__":
    DEST.mkdir(exist_ok=True, parents=True)
    for name, cid in IDENTIFIERS.items():
        draw(name, cid)
