#!/usr/bin/env python3
"""Regression-test Entry password injection against JavaScript and HTML edge cases."""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cosmic_deploy_utils import inject_entry_password  # noqa: E402

cases = [
    "ordinary-password",
    "it's Cosmic",
    'double "quotes" and backslash \\',
    "line one\nline two",
    "Unicode 🚀 café",
    "</script><script>throw new Error('injected')</script>",
    "separator\u2028and\u2029characters & symbols",
]
template = (
    "<script>\n"
    "const cosmicEntryPassword = PASSWORD_PLACEHOLDER;\n"
    "if (cosmicEntryPassword !== process.env.COSMIC_PASSWORD_TEST_VALUE) {\n"
    "  throw new Error('Entry password literal did not round-trip');\n"
    "}\n"
    "</script>"
)

with tempfile.TemporaryDirectory(prefix="cosmic-entry-password-test-") as temp_dir:
    js_path = Path(temp_dir) / "entry-password-fixture.js"
    for password in cases:
        rendered = inject_entry_password(template, password)
        assert "PASSWORD_PLACEHOLDER" not in rendered
        assert rendered.count("</script>") == 1, "password must not terminate the inline script"
        script = rendered[len("<script>"):rendered.rfind("</script>")]
        js_path.write_text(script, encoding="utf-8")
        env = os.environ.copy()
        env["COSMIC_PASSWORD_TEST_VALUE"] = password
        subprocess.run(["node", "--check", str(js_path)], check=True, capture_output=True, text=True)
        subprocess.run(["node", str(js_path)], check=True, capture_output=True, text=True, env=env)

assert inject_entry_password(template, "x").count("const cosmicEntryPassword =") == 1
print(f"Entry password escaping passed: {len(cases)} special-character cases.")
