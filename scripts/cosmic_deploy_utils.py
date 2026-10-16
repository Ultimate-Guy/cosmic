#!/usr/bin/env python3
"""Safely inject the configured Entry password as a JavaScript string literal."""
import json


def js_string_literal(value: str) -> str:
    if not isinstance(value, str) or not value:
        raise ValueError("Entry password must be a non-empty string")
    literal = json.dumps(value, ensure_ascii=True, separators=(",", ":"))
    # A literal </script> can terminate an inline script even inside a JS string.
    # Escape markup-significant characters so the generated HTML remains valid.
    return literal.replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")


def inject_entry_password(html: str, password: str) -> str:
    token = "PASSWORD_PLACEHOLDER"
    if not isinstance(html, str) or html.count(token) != 1:
        raise ValueError("Expected exactly one Entry password placeholder")
    return html.replace(token, js_string_literal(password))
