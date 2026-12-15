# Invoice endpoint returns invoices belonging to other tenants' users

Found while reviewing the API with Burp. The single-invoice endpoint returns any invoice by number; there is no ownership check.

```
get /t/{{TENANT}}/api/invoices/1043 HTTP/1.1
host: {{DEMO_HOST}}
authorization: Bearer ldg_demo_adaeze_7f3k9q
user-agent: Mozilla/5.0
accept: */*
```

Invoice 1043 (Port of Elsfleth) belongs to a different company; I can see the amount and their billing email.

Kofi
