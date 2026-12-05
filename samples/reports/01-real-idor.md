# Any user can read any invoice by changing the ID

Hi team,

While testing my own Ledgerly account I noticed the invoice API does not check who owns an invoice. I am signed in as my own user and I only own invoices 1041 and 1044, but I can open 1042, which belongs to another company.

Request:

```
GET /t/{{TENANT}}/api/invoices/1042 HTTP/1.1
Host: {{DEMO_HOST}}
Authorization: Bearer ldg_demo_adaeze_7f3k9q
Accept: application/json
```

The response is 200 and includes the other customer's billing name, email and the invoice amount (12,950.50 EUR). Changing the number walks through every invoice in the system.

Impact: any customer can read every other customer's invoices and contact details.

Thanks, Mira
