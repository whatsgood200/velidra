# Invoice PDFs downloadable without login

Invoice PDFs can be downloaded without authentication by anyone who knows the URL.

curl https://{{DEMO_HOST}}/t/{{TENANT}}/api/invoices/1042/pdf

Severity: High (sensitive financial documents exposed to the internet without any authentication)
