from flask import Flask, jsonify, request, render_template
import urllib.request
import xml.etree.ElementTree as ET
import re
import os
import json
from datetime import datetime

app = Flask(__name__)

CACHE_FILE = "release_notes_cache.json"
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

def parse_xml_feed(xml_data):
    """Parses the Atom feed XML and extracts structured release notes."""
    root = ET.fromstring(xml_data)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry in root.findall('atom:entry', ns):
        title_el = entry.find('atom:title', ns)
        date = title_el.text.strip() if title_el is not None and title_el.text else ""
        
        id_el = entry.find('atom:id', ns)
        entry_id = id_el.text.strip() if id_el is not None and id_el.text else ""
        
        updated_el = entry.find('atom:updated', ns)
        updated = updated_el.text.strip() if updated_el is not None and updated_el.text else ""
        
        # Safe link extraction
        link = ""
        links = entry.findall('atom:link', ns)
        for l in links:
            if l.attrib.get('rel') == 'alternate':
                link = l.attrib.get('href', '')
                break
        if not link and links:
            link = links[0].attrib.get('href', '')
            
        content_el = entry.find('atom:content', ns)
        content_html = content_el.text if content_el is not None and content_el.text else ""
        
        updates = []
        if content_html:
            # Split the content by <h3> tags to extract individual updates
            parts = re.split(r'<h3>(.*?)</h3>', content_html)
            if len(parts) > 1:
                for i in range(1, len(parts), 2):
                    heading = parts[i].strip()
                    body = parts[i+1].strip() if i+1 < len(parts) else ""
                    updates.append({
                        'type': heading,
                        'description': body
                    })
            else:
                updates.append({
                    'type': 'General',
                    'description': content_html.strip()
                })
        else:
            updates.append({
                'type': 'General',
                'description': 'No content details available.'
            })
            
        entries.append({
            'date': date,
            'id': entry_id,
            'updated': updated,
            'link': link,
            'updates': updates
        })
        
    return entries

def fetch_and_cache_feed():
    """Fetches the XML feed, parses it, and caches the JSON representation."""
    req = urllib.request.Request(FEED_URL, headers={'User-Agent': USER_AGENT})
    try:
        with urllib.request.urlopen(req) as response:
            xml_data = response.read()
            entries = parse_xml_feed(xml_data)
            
            cache_data = {
                'last_updated': datetime.now().isoformat(),
                'entries': entries
            }
            
            # Write cache to disk
            cache_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), CACHE_FILE)
            with open(cache_path, 'w', encoding='utf-8') as f:
                json.dump(cache_data, f, ensure_ascii=False, indent=2)
                
            return cache_data
    except Exception as e:
        print(f"Error fetching feed: {e}")
        cache_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), CACHE_FILE)
        # If fetching fails but we have a cache file, return the cache as fallback
        if os.path.exists(cache_path):
            try:
                with open(cache_path, 'r', encoding='utf-8') as f:
                    return json.load(f)
            except Exception:
                pass
        raise e

def get_release_notes(force_refresh=False):
    """Retrieves release notes, using cache if available and not expired."""
    cache_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), CACHE_FILE)
    if not force_refresh and os.path.exists(cache_path):
        try:
            with open(cache_path, 'r', encoding='utf-8') as f:
                cache_data = json.load(f)
                last_updated_str = cache_data.get('last_updated')
                if last_updated_str:
                    last_updated = datetime.fromisoformat(last_updated_str)
                    age_seconds = (datetime.now() - last_updated).total_seconds()
                    if age_seconds < 3600: # 1 hour cache validation
                        return cache_data
        except Exception as e:
            print(f"Error reading cache: {e}")
            
    return fetch_and_cache_feed()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def release_notes_api():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        data = get_release_notes(force_refresh=force_refresh)
        return jsonify(data)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    # Ensure template and static dirs exist relative to this file
    base_dir = os.path.dirname(os.path.abspath(__file__))
    os.makedirs(os.path.join(base_dir, 'templates'), exist_ok=True)
    os.makedirs(os.path.join(base_dir, 'static/css'), exist_ok=True)
    os.makedirs(os.path.join(base_dir, 'static/js'), exist_ok=True)
    
    app.run(debug=True, host='127.0.0.1', port=5000)
