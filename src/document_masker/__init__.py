"""document-masker: mask sensitive data in documents, fully offline."""

from .core import Masker, luhn, out_path, process

__version__ = "1.0.0"
__all__ = ["Masker", "luhn", "process", "out_path", "__version__"]
