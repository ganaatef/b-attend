#!/usr/bin/env python3
"""Reject a pilot APK that cannot load its required native Flutter plugins."""
import argparse
from pathlib import Path
import re
from zipfile import ZipFile

REQUIRED = (
    "Lcom/it_nomads/fluttersecurestorage/FlutterSecureStoragePlugin;",
    "Lcom/baseflow/geolocator/GeolocatorPlugin;",
    "Lio/flutter/plugins/sharedpreferences/SharedPreferencesPlugin;",
)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("apk", type=Path)
args = parser.parse_args()
with ZipFile(args.apk) as archive:
    dex = b"".join(archive.read(name) for name in archive.namelist()
                    if re.fullmatch(r"classes\d*\.dex", name))
missing = [name for name in REQUIRED if name.encode() not in dex]
if missing:
    parser.exit(1, "APK rejected: missing native plugins: " + ", ".join(missing) + "\n")
print("Required Android plugin descriptors found; still run the physical-device smoke test.")
