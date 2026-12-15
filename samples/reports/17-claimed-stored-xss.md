# Stored XSS in invoice customer name

I created an invoice with the customer name `<script>alert(1)</script>` and when another user in my company opens the invoice list the script runs. This is stored XSS and can be used to steal sessions of finance staff.
