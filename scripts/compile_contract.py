"""Compile the exact Vyper version declared by the project."""
import json
from pathlib import Path

import vyper

root = Path(__file__).resolve().parents[1]
if vyper.__version__ != "0.4.3":
    raise RuntimeError(f"Expected Vyper 0.4.3, got {vyper.__version__}")

source = root / "contracts" / "CreatorProof.vy"
artifact = vyper.compile_code(
    source.read_text(encoding="utf-8"),
    contract_path=Path("contracts/CreatorProof.vy"),
    output_formats=["abi", "bytecode", "bytecode_runtime"],
)
artifact["compiler"] = vyper.__version__
target = root / "artifacts" / "CreatorProof.json"
target.parent.mkdir(exist_ok=True)
target.write_text(json.dumps(artifact, indent=2) + "\n", encoding="utf-8")
print(f"Vyper {vyper.__version__} -> {target.relative_to(root)}")
