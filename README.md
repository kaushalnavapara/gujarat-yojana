# જન યોજના સહાયક

Gujarati government scheme finder and live Gujarat job search.

## Frontend

- HTML, CSS and Vanilla JavaScript
- Static scheme data in `data/schemes.json`
- No LocalStorage
- No user accounts
- No application tracker
- No user database

## Live job search

The frontend calls a Cloudflare Worker. The Worker calls Gemini Interactions API with Google Search grounding.

The search request contains only:
- District
- Qualification
- Job sector
- Optional job keyword

No user profile or personal identity information is requested or stored by this website.

## Local frontend

```bash
python3 -m http.server 8000
