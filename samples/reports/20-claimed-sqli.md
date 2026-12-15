# SQL injection in search parameter

The search page is vulnerable to SQL injection:

https://{{DEMO_HOST}}/t/{{TENANT}}/search?q=' OR 1=1--

An attacker can dump the entire invoices database with sqlmap. Severity: Critical.
