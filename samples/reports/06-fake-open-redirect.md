# Open redirect on logout

The logout endpoint takes a `next` parameter and redirects to it, so it can be used for phishing.

GET /t/{{TENANT}}/logout?next=https://ledgerly-login.example/phish HTTP/1.1
Host: {{DEMO_HOST}}

Severity: Medium
