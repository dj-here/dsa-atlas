import sys
from pathlib import Path

PIPELINE_DIR = Path(__file__).resolve().parents[2] / "scripts" / "pipeline"
if str(PIPELINE_DIR) not in sys.path:
    sys.path.insert(0, str(PIPELINE_DIR))
