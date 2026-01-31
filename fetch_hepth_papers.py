#!/usr/bin/env python3
"""
Fetch hep-th papers from arXiv for December 2025 and January 2026.
Uses the arXiv API to get paper metadata including titles and abstracts.
"""

import requests
import xml.etree.ElementTree as ET
import json
import time
from datetime import datetime
from urllib.parse import urlencode

# arXiv API endpoint (use HTTPS)
ARXIV_API_URL = "https://export.arxiv.org/api/query"

# Namespaces for parsing Atom feed
NAMESPACES = {
    'atom': 'http://www.w3.org/2005/Atom',
    'arxiv': 'http://arxiv.org/schemas/atom'
}

def fetch_papers(category: str, start: int = 0, max_results: int = 100) -> list:
    """Fetch papers from arXiv API for a given category."""
    params = {
        'search_query': f'cat:{category}',
        'start': start,
        'max_results': max_results,
        'sortBy': 'submittedDate',
        'sortOrder': 'descending'
    }

    url = f"{ARXIV_API_URL}?{urlencode(params)}"
    print(f"Fetching from: {url}")

    headers = {
        'User-Agent': 'Mozilla/5.0 (compatible; AcademicResearch/1.0; +mailto:research@example.edu)'
    }
    response = requests.get(url, headers=headers)
    response.raise_for_status()

    return parse_arxiv_response(response.text)

def parse_arxiv_response(xml_text: str) -> list:
    """Parse arXiv API XML response into list of paper dicts."""
    root = ET.fromstring(xml_text)
    papers = []

    for entry in root.findall('atom:entry', NAMESPACES):
        # Get arxiv ID
        arxiv_id = entry.find('atom:id', NAMESPACES).text
        arxiv_id = arxiv_id.split('/abs/')[-1] if '/abs/' in arxiv_id else arxiv_id

        # Get title (remove newlines and extra spaces)
        title = entry.find('atom:title', NAMESPACES).text
        title = ' '.join(title.split())

        # Get abstract
        abstract = entry.find('atom:summary', NAMESPACES).text
        abstract = ' '.join(abstract.split())

        # Get published date
        published = entry.find('atom:published', NAMESPACES).text

        # Get updated date
        updated = entry.find('atom:updated', NAMESPACES).text

        # Get authors
        authors = []
        for author in entry.findall('atom:author', NAMESPACES):
            name = author.find('atom:name', NAMESPACES).text
            authors.append(name)

        # Get categories
        categories = []
        for cat in entry.findall('atom:category', NAMESPACES):
            categories.append(cat.get('term'))

        # Get primary category
        primary_cat = entry.find('arxiv:primary_category', NAMESPACES)
        primary_category = primary_cat.get('term') if primary_cat is not None else None

        papers.append({
            'arxiv_id': arxiv_id,
            'title': title,
            'abstract': abstract,
            'authors': authors,
            'published': published,
            'updated': updated,
            'categories': categories,
            'primary_category': primary_category
        })

    return papers

def filter_by_date_range(papers: list, start_date: str, end_date: str) -> list:
    """Filter papers by date range (inclusive)."""
    start = datetime.fromisoformat(start_date.replace('Z', '+00:00'))
    end = datetime.fromisoformat(end_date.replace('Z', '+00:00'))

    filtered = []
    for paper in papers:
        pub_date = datetime.fromisoformat(paper['published'].replace('Z', '+00:00'))
        if start <= pub_date <= end:
            filtered.append(paper)

    return filtered

def fetch_all_papers_for_period(category: str, start_date: str, end_date: str, batch_size: int = 200) -> list:
    """
    Fetch all papers for a category within a date range.
    Uses pagination to get all results.
    """
    all_papers = []
    start = 0

    # Keep fetching until we get papers older than our start date
    while True:
        print(f"Fetching batch starting at {start}...")
        papers = fetch_papers(category, start=start, max_results=batch_size)

        if not papers:
            print("No more papers found.")
            break

        # Check dates of papers
        oldest_in_batch = min(p['published'] for p in papers)
        newest_in_batch = max(p['published'] for p in papers)
        print(f"  Batch date range: {oldest_in_batch[:10]} to {newest_in_batch[:10]}")

        # Filter papers in this batch
        filtered = filter_by_date_range(papers, start_date, end_date)
        all_papers.extend(filtered)
        print(f"  Found {len(filtered)} papers in date range (total so far: {len(all_papers)})")

        # If oldest paper in batch is before our start date, we're done
        if oldest_in_batch < start_date:
            print("Reached papers before start date, stopping.")
            break

        start += batch_size
        time.sleep(3)  # Be nice to the API

    # Remove duplicates based on arxiv_id
    seen = set()
    unique_papers = []
    for paper in all_papers:
        if paper['arxiv_id'] not in seen:
            seen.add(paper['arxiv_id'])
            unique_papers.append(paper)

    return unique_papers

def main():
    # Date range: December 2025 and January 2026
    # Note: arXiv API uses UTC and ISO format
    start_date = "2025-12-01T00:00:00Z"
    end_date = "2026-01-31T23:59:59Z"

    print(f"Fetching hep-th papers from {start_date[:10]} to {end_date[:10]}")
    print("=" * 60)

    papers = fetch_all_papers_for_period("hep-th", start_date, end_date, batch_size=100)

    print("=" * 60)
    print(f"Total unique papers found: {len(papers)}")

    # Save to JSON
    output_file = "hepth_papers_dec2025_jan2026.json"
    with open(output_file, 'w') as f:
        json.dump(papers, f, indent=2)
    print(f"Saved to {output_file}")

    # Print summary by month
    dec_papers = [p for p in papers if p['published'].startswith('2025-12')]
    jan_papers = [p for p in papers if p['published'].startswith('2026-01')]
    print(f"\nDecember 2025: {len(dec_papers)} papers")
    print(f"January 2026: {len(jan_papers)} papers")

if __name__ == "__main__":
    main()
