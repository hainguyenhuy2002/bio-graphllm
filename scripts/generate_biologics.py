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


def label(x, y, text, size=15, color="#365a4c"):
    return (f'<text x="{x}" y="{y}" text-anchor="middle" fill="{color}" '
            f'font-family="system-ui,sans-serif" font-size="{size}">{escape(text)}</text>')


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
    for chain, color in zip(chains, ("#125747", "#729c83")):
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
    return f'<g fill="none" stroke-width="1.7" stroke-linecap="round" opacity=".91">{segments}</g>'


def draw_pertuzumab():
    trace = protein_projection("1S78", ("D", "C"), 500, 264, -.1)
    content = (
        f'<g transform="translate(30 22)">{trace}</g>'
        '<path d="M105 299h26" stroke="#125747" stroke-width="3"/>'
        '<path d="M292 299h26" stroke="#729c83" stroke-width="3"/>'
        + label(194, 304, "Fab heavy chain") + label(378, 304, "Fab light chain")
        + label(280, 328, "PDB 1S78 · Cα backbone projection", 12)
    )
    svg("pertuzumab", "Pertuzumab Fab from PDB 1S78",
        "Two chains of the experimentally determined antigen-binding fragment projected in two dimensions. The HER2 receptor and antibody Fc region are omitted.", content)


def draw_hlx22():
    # Draw domain topology, not coordinates. Published evidence consists of
    # epitope binning and modeled docking on HER2 domain IV.
    content = (
        '<g fill="#e5f0e7" stroke="#46725d" stroke-width="2.8">'
        '<path d="M175 53q-25 13-15 35 9 20 37 10 26-10 18-32-6-20-40-13Z"/>'
        '<path d="M180 105q-17 16-7 33 10 15 25 7 22-12 16-37-11-10-34-3Z"/>'
        '<path d="M179 154q-25 9-21 30 4 23 34 24 28-1 31-22 5-28-44-32Z"/>'
        '<path d="M181 215q-16 12-13 30 4 20 24 20 25-4 23-29-3-20-34-21Z" '
        'fill="#b6d6ba" stroke="#346b53"/></g>'
        '<path d="M188 99v7m0 42v7m0 53v8m2 50v25" stroke="#46725d" stroke-width="2.5"/>'
        '<path d="M102 290h344m-344 8h344" stroke="#a0bca9" stroke-width="2"/>'
        '<g fill="none" stroke-linecap="round" stroke-linejoin="round">'
        '<path d="M302 238l39-41 40 39m-41-39v-58" stroke="#195b4c" stroke-width="8"/>'
        '<path d="M292 231l29-29m29 2 29 26" stroke="#78a38d" stroke-width="4"/>'
        '<path d="M213 237h75" stroke="#396e58" stroke-width="2" stroke-dasharray="5 5"/></g>'
        + label(123, 82, "I") + label(123, 126, "II") + label(123, 185, "III")
        + label(123, 243, "IV") + label(344, 114, "HLX22") + label(187, 34, "HER2")
        + label(280, 325, "Domain-level binding schematic · not to scale", 12)
    )
    svg("hlx22", "HLX22 binding to HER2 domain IV",
        "Schematic of the four extracellular HER2 domains and an HLX22 antibody. The dotted line denotes reported domain IV binding, not an atomic binding pose.", content)


def atom_drawing(molecule, highlighted_atom=None):
    rdDepictor.Compute2DCoords(molecule)
    Chem.WedgeMolBonds(molecule, molecule.GetConformer())
    drawer = rdMolDraw2D.MolDraw2DSVG(536, 209)
    options = drawer.drawOptions()
    options.clearBackground = False
    options.padding = .06
    options.bondLineWidth = 1.75
    atom_ids = [] if highlighted_atom is None else [highlighted_atom]
    colors = {} if highlighted_atom is None else {highlighted_atom: (.64, .83, .68)}
    drawer.DrawMolecule(molecule, highlightAtoms=atom_ids, highlightAtomColors=colors)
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
    backbone = protein_projection("1N8Z", ("B", "A"), 117, 85, -.14)
    variants = (
        ("deruxtecan", "DXd", Chem.MolFromSmiles(dxd), None,
         "PubChem CID 118305111 · FDA review"),
        ("rezetecan", "Rezetecan", molecule, cyclopropyl_center,
         "WHO INN · highlighted cyclopropyl-bearing center"),
    )
    for name, payload, structure, focus, reference in variants:
        content = (
            f'<g transform="translate(35 4)">{backbone}</g>'
            '<path d="M163 44h237" stroke="#96b3a2" stroke-width="1.4"/>'
            + label(281, 33, "Trastuzumab Fab reference · PDB 1N8Z", 14)
            + label(281, 66, f"{payload} linker–payload precursor", 17, "#153f33")
            + '<path d="M21 88h518" stroke="#c3d5c8"/>'
            + f'<g transform="translate(12 91)">{atom_drawing(structure, focus)}</g>'
            + label(280, 325, reference, 12)
        )
        svg(f"trastuzumab-{name}", f"Trastuzumab {name} linker–payload",
            "The top shows the shared trastuzumab Fab reference. The lower drawing shows the chemical linker–payload precursor before attachment to the antibody, not the entire conjugate.", content)


if __name__ == "__main__":
    draw_pertuzumab()
    draw_hlx22()
    draw_adcs()
