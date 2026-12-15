# Invoice list API has no authentication

The invoice list is returned to anyone, no token needed:

```
GET /t/{{TENANT}}/api/invoices HTTP/1.1
Host: {{DEMO_HOST}}
Accept: application/json
```

All invoices of all customers are exposed to the internet.
