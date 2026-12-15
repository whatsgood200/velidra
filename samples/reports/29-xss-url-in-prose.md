# Search reflects HTML

If you open https://{{DEMO_HOST}}/t/{{TENANT}}/search?q=<svg onload=alert(1)> the svg tag is inserted into the page as HTML and the alert fires.
