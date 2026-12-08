"""Draw sourced biologic figure assets. Run with RDKit in the build environment."""
from html import escape
from pathlib import Path
from urllib.request import urlopen
import json
import re

import numpy as np
from rdkit import Chem
from rdkit.Chem import rdDepictor, rdMolDescriptors
from rdkit.Chem.Draw import rdMolDraw2D

DEST = Path(__file__).resolve().parents[1] / "public/assets/molecules"
PDB = "https://files.rcsb.org/download/"
PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/"


def fetch(url):
    with urlopen(url, timeout=20) as response:
        return response.read().decode()


def svg(name, title, description, content, width=560, height=340):
    source = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" role="img" aria-labelledby="title desc">'
        f'<title id="title">{escape(title)}</title><desc id="desc">{escape(description)}</desc>'
        f'{content}</svg>\n'
    )
    (DEST / f"{name}.svg").write_text(source, encoding="utf-8")


def alpha_carbons(code, chain_ids):
    coords = {c: [] for c in chain_ids}
    for line in fetch(f"{PDB}{code}.pdb").splitlines():
        if line.startswith("ENDMDL"):
            break
        if not (line.startswith("ATOM  ") and line[12:16].strip() == "CA" and line[16] in " A"):
            continue
        chain = line[21]
        if chain in coords:
            coords[chain].append([float(line[i:i + 8]) for i in (30, 38, 46)])
    assert all(len(points) > 50 for points in coords.values())
    return [np.array(coords[chain]) for chain in chain_ids]


def protein_projection(code, chain_ids, width, height, angle=0):
    """Project deposited C-alpha coordinates and omit edges across sequence gaps."""
    chains = alpha_carbons(code, chain_ids)
    all_points = np.concatenate(chains)
    center = all_points.mean(axis=0)
    axes = np.linalg.svd(all_points - center, full_matrices=False)[2].T
    rotation = np.array([[np.cos(angle), -np.sin(angle)], [np.sin(angle), np.cos(angle)]])
    locations = (all_points - center) @ axes[:, :2] @ rotation
    scale = min((width - 24) / np.ptp(locations[:, 0]), (height - 24) / np.ptp(locations[:, 1]))
    offset = np.array([width / 2, height / 2]) - scale * (locations.max(axis=0) + locations.min(axis=0)) / 2
    strokes = []
    for chain, color in zip(chains, ("#202923", "#505d94")):
        xy = ((chain - center) @ axes[:, :2] @ rotation) * scale + offset
        depth = (chain - center) @ axes[:, 2]
        for i, (start, end) in enumerate(zip(xy, xy[1:])):
            if np.linalg.norm(chain[i + 1] - chain[i]) > 5.2:
                continue
            path = f"M{start[0]:.1f} {start[1]:.1f}L{end[0]:.1f} {end[1]:.1f}"
            strokes.append((depth[i], path, color))
    segments = "".join(
        f'<path d="{path}" stroke="{color}"/>' for _, path, color in sorted(strokes)
    )
    return f'<g fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">{segments}</g>'


def draw_pertuzumab():
    trace = protein_projection("1S78", ("D", "C"), 510, 302, -.1)
    svg("pertuzumab", "Pertuzumab Fab from PDB 1S78",
        "Two chains of the experimentally determined antigen-binding fragment in a 2D projection.",
        f'<g transform="translate(25 19)">{trace}</g>')


def draw_hlx22():
    # A generic IgG1 chain topology is shown for HLX22. The published docking
    # study does not provide experimental coordinates for this antibody.
    content = """
    <g transform="translate(76.5 -2) scale(1 1.05)" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g stroke="#202923" stroke-width="3.5">
        <path d="M111 52c-16-3-22 7-17 20l38 48 31 31c7 8 11 17 11 27v97q0 15 13 15t13-15v-99c0-20-7-35-20-48l-48-58q-9-13-21-18Z"/>
        <path d="M111 52c-16-3-22 7-17 20l38 48 31 31c7 8 11 17 11 27v97q0 15 13 15t13-15v-99c0-20-7-35-20-48l-48-58q-9-13-21-18Z" transform="translate(407 0) scale(-1 1)"/>
        <path d="M172 140q12-8 23-4m17 0q11-4 23 4M175 222h24m8 0h24"/>
      </g>
      <g stroke="#505d94" stroke-width="3.1">
        <path d="M92 97q-13-10-18-2t2 19l42 48q9 11 19 5t3-17L99 105Z"/>
        <path d="M92 97q-13-10-18-2t2 19l42 48q9 11 19 5t3-17L99 105Z" transform="translate(407 0) scale(-1 1)"/>
      </g>
      <g stroke="#9b7908" stroke-width="2.6">
        <path d="M134 140l17-12m122 12-17-12m-44 52h11m-11 13h11"/>
      </g>
    </g>"""
    svg("hlx22", "HLX22 IgG1 architecture",
        "Schematic of IgG1 heavy and light chains. The geometry is illustrative.",
        content)


def atom_drawing(molecule):
    rdDepictor.Compute2DCoords(molecule)
    Chem.WedgeMolBonds(molecule, molecule.GetConformer())
    drawer = rdMolDraw2D.MolDraw2DSVG(560, 340)
    options = drawer.drawOptions()
    options.clearBackground = False
    options.padding = .06
    options.bondLineWidth = 1.75
    drawer.DrawMolecule(molecule)
    drawer.FinishDrawing()
    return re.sub(r"<!--.*?-->", "", drawer.GetDrawingText().split("<!-- END OF HEADER -->", 1)[1],
                  flags=re.S).split("</svg>", 1)[0]


def draw_adcs():
    # CID 118305111 is the maleimide linker–payload, not the released drug.
    record = json.loads(fetch(f"{PUBCHEM}118305111/property/SMILES/JSON"))
    dxd = record["PropertyTable"]["Properties"][0]["SMILES"]
    assert dxd.count("NC(=O)COC") == 1
    # WHO INN describes rezetecan as the corresponding (2R) cyclopropyl
    # analogue at the alpha carbon of the exatecan-side amide.
    candidate = dxd.replace("NC(=O)COC", "NC(=O)[C@H](C%10CC%10)OC")
    molecule = Chem.MolFromSmiles(candidate)
    cyclopropyl_center = molecule.GetSubstructMatch(Chem.MolFromSmarts("[CX3](=O)[C;X4]([C;r3])O"))[2]
    if molecule.GetAtomWithIdx(cyclopropyl_center).GetProp("_CIPCode") != "R":
        molecule.GetAtomWithIdx(cyclopropyl_center).InvertChirality()
        Chem.AssignStereochemistry(molecule, cleanIt=True, force=True)
    assert molecule.GetAtomWithIdx(cyclopropyl_center).GetProp("_CIPCode") == "R"
    assert rdMolDescriptors.CalcMolFormula(molecule) == "C55H60FN9O13"
    for name, precursor in (("deruxtecan", Chem.MolFromSmiles(dxd)), ("rezetecan", molecule)):
        svg(f"trastuzumab-{name}", f"Trastuzumab {name} linker–payload precursor",
            "Two-dimensional chemical structure of the linker–payload before attachment to trastuzumab.",
            atom_drawing(precursor))


if __name__ == "__main__":
    draw_pertuzumab()
    draw_hlx22()
    draw_adcs()
