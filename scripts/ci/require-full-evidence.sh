#!/usr/bin/env bash
set -eu
if [[ "${EVENT:-}" != pull_request || "${DRAFT:-}" != false ||
      "${MODE:-}" != full || "${CLASSIFY:-}" != success ||
      "${QUALITY:-}" != success || "${NATIVE:-}" != success ||
      "${CONTAINMENT:-}" != success ]]; then
  echo "::error::Merge requires a non-draft PR and all full checks to succeed."
  exit 1
fi
