"""Generate 2D SVGs from compounds identified in PubChem.

Install RDKit in a build environment and run this script from the checkout.
The website serves the generated SVGs and has no RDKit runtime dependency.
"""
import argparse
import json
from pathlib import Path
from urllib.request import urlopen
from xml.sax.saxutils import escape

from rdkit import Chem
from rdkit.Chem import rdDepictor
from rdkit.Chem.Draw import rdMolDraw2D
from rdkit.Chem.rdMolDescriptors import CalcMolFormula

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "public/assets/molecules"
IDENTIFIERS = json.loads(Path(__file__).with_name("molecule_ids.json").read_text())


def records(identifiers):
    ids = ",".join(str(cid) for cid in sorted(set(identifiers.values())))
    endpoint = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{ids}/property/Title,MolecularFormula,SMILES/JSON"
    with urlopen(endpoint, timeout=30) as response:
        return json.load(response)


def draw(name, record, destination=DEST):
    cid = record["CID"]
    smiles = record["SMILES"]
    formula = record["MolecularFormula"]
    note = "2D chemical structure"
    source = f"https://pubchem.ncbi.nlm.nih.gov/compound/{cid}"
    if name == "oxaliplatin":
        # Join the PubChem ligands to platinum with coordination bonds.
        smiles = "O=C1[O-]->[Pt+2]2(<-N[C@@H]3CCCC[C@H]3N->2)<-[O-]C1=O"
        note = "2D coordination structure"
        source = "https://go.drugbank.com/drugs/DB00526"
    elif name == "emcyt":
        # The FDA-labeled dosage form is disodium estramustine phosphate monohydrate.
        smiles += ".O"
        formula = "C23H32Cl2NNa2O7P"
        note = "Disodium estramustine phosphate monohydrate"
        source = "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=a9b01bc6-95ac-46f9-befa-d845a74d53c1"
    molecule = Chem.MolFromSmiles(smiles)
    if molecule is None:
        raise ValueError(f"Could not parse the structure for {name}")
    if CalcMolFormula(molecule) != formula:
        raise ValueError(f"Formula mismatch for {name}: obtained {CalcMolFormula(molecule)}, expected {formula}")
    rdDepictor.Compute2DCoords(molecule)
    Chem.WedgeMolBonds(molecule, molecule.GetConformer())
    drawing = rdMolDraw2D.MolDraw2DSVG(560, 340)
    options = drawing.drawOptions()
    options.clearBackground = False
    options.padding = 0.10
    options.bondLineWidth = 1.85
    options.maxFontSize = 24
    drawing.DrawMolecule(molecule)
    drawing.FinishDrawing()
    svg = drawing.GetDrawingText().replace("svg:", "").split("<!-- END OF HEADER -->", 1)[1]
    title = escape(record["Title"])
    description = f"{note}. Formula {formula}. Source: {source}"
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="560" height="340" '
           'viewBox="0 0 560 340" role="img" aria-labelledby="title desc">\n'
           f'<title id="title">{title}</title><desc id="desc">{escape(description)}</desc>' + svg)
    (destination / f"{name}.svg").write_text(svg, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--pubchem-json", type=Path, help="Use saved PubChem PUG REST property records.")
    parser.add_argument("--destination", type=Path, default=DEST)
    args = parser.parse_args()
    payload = json.loads(args.pubchem_json.read_text()) if args.pubchem_json else records(IDENTIFIERS)
    properties = {record["CID"]: record for record in payload["PropertyTable"]["Properties"]}
    args.destination.mkdir(exist_ok=True, parents=True)
    for name, cid in IDENTIFIERS.items():
        draw(name, properties[cid], args.destination)
