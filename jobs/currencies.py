import json
from pathlib import Path

# Snapshot of current tender currencies from Babel 2.19 CLDR territory data.
CURRENCIES = json.loads((Path(__file__).resolve().parents[1] / "frontend" / "currencies.json").read_text(encoding="utf-8"))
CURRENCY_CHOICES = tuple((entry["code"], f'{entry["name"]} ({entry["symbol"]})') for entry in CURRENCIES)
