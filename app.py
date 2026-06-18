import os
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
NAMESPACE = {"atom": "http://www.w3.org/2005/Atom"}

# Cache structure to avoid rate limits and keep it snappy
feed_cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 600 # 10 minutes in seconds

def fetch_and_parse_feed(force=False):
    now = time.time()
    if not force and feed_cache["data"] and (now - feed_cache["last_fetched"] < CACHE_DURATION):
        return feed_cache["data"], "cached"

    try:
        # Fetch the feed
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()

        root = ET.fromstring(xml_data)
        entries = []
        
        for entry in root.findall("atom:entry", NAMESPACE):
            title = entry.find("atom:title", NAMESPACE)
            title_text = title.text if title is not None else "Unknown Date"
            
            updated = entry.find("atom:updated", NAMESPACE)
            updated_text = updated.text if updated is not None else ""
            
            link_elem = entry.find("atom:link[@rel='alternate']", NAMESPACE)
            link = link_elem.attrib.get("href") if link_elem is not None else ""
            
            content_elem = entry.find("atom:content", NAMESPACE)
            content_html = content_elem.text if content_elem is not None else ""
            
            # Split updates within the content html
            parts = re.split(r'<h3>(.*?)</h3>', content_html)
            updates = []
            
            if len(parts) == 1:
                plain_text = re.sub('<[^<]+?>', '', content_html)
                plain_text = re.sub(r'\s+', ' ', plain_text).strip()
                updates.append({
                    "id": f"{title_text.replace(' ', '_')}_0",
                    "type": "General",
                    "html": content_html,
                    "text": plain_text
                })
            else:
                update_idx = 0
                for i in range(1, len(parts), 2):
                    heading = parts[i]
                    body_html = parts[i+1] if i+1 < len(parts) else ""
                    
                    plain_text = re.sub('<[^<]+?>', '', body_html)
                    plain_text = re.sub(r'\s+', ' ', plain_text).strip()
                    
                    updates.append({
                        "id": f"{title_text.replace(' ', '_')}_{update_idx}",
                        "type": heading.strip(),
                        "html": body_html.strip(),
                        "text": plain_text
                    })
                    update_idx += 1
            
            entries.append({
                "date": title_text,
                "updated": updated_text,
                "link": link,
                "updates": updates
            })
            
        feed_cache["data"] = entries
        feed_cache["last_fetched"] = now
        return entries, "fetched"
    except Exception as e:
        print("Error fetching/parsing feed:", e)
        # Fallback to cache if request fails, otherwise raise
        if feed_cache["data"]:
            return feed_cache["data"], "cached_fallback"
        raise e

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/releases")
def get_releases():
    force = request.args.get("refresh", "false").lower() == "true"
    try:
        data, status = fetch_and_parse_feed(force=force)
        return jsonify({
            "success": True,
            "status": status,
            "last_updated": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(feed_cache["last_fetched"])),
            "data": data
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
