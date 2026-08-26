import os
import pymupdf
from uuid import uuid4
from docx import Document
from .md_util import (
    build_docx_report,
    build_pdf_report,
    create_empty_temp_named_file
)

from common.logger import logger


async def markdown_to_pdf(content: str) -> str:
    """
    Convert a markdown file to a PDF document using project report styles.

    Args:
        content (str): Markdown report content.

    Returns:
        str: Path to the generated PDF file.
    """
    temp_path = await create_empty_temp_named_file("pdf")
    title = build_pdf_report(temp_path, content)
    renamed_path = os.path.join(os.path.dirname(temp_path), f"{title}_{uuid4().hex[:8]}.pdf")
    os.replace(temp_path, renamed_path)
    logger.info(f"Temp file created at {renamed_path}")
    return renamed_path


async def markdown_to_docx(content: str) -> str:
    """
    Convert a markdown file to a DOCX document using project report styles.

    Args:
        content (str): Markdown report content.

    Returns:
        str: Path to the generated DOCX file.
    """
    temp_path = await create_empty_temp_named_file("docx")
    doc = Document()
    title = build_docx_report(doc, content)
    doc.save(temp_path)

    renamed_path = os.path.join(os.path.dirname(temp_path), f"{title}_{uuid4().hex[:8]}.docx")
    os.replace(temp_path, renamed_path)
    logger.info(f"Temp file created at {renamed_path}")
    return renamed_path

mapper: dict = {
    "pdf": markdown_to_pdf,
    "docx": markdown_to_docx,
}

async def markdown_to_file(content: str, file_format: str) -> str:
    """
    Convert a markdown file to a file using project report styles.

    Args:
        content (str): Markdown report content.
        file_format (str): Format of the file to be generated.

    Returns:
        str: Path to the generated file.
    """
    return await mapper[file_format](content)